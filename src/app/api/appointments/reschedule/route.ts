import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { buildAppointmentConfirmationEmail } from '@/lib/emails/appointment-confirmation';
import { verifyAppointmentToken } from '@/lib/appointment-token';
import { Resend } from 'resend';
import { nyLocalToUtc } from '@/lib/ny-time';

/** Columns the reschedule page actually renders. Deliberately not `*`. */
const APPT_FIELDS = 'id, created_at, name, email, status, preferred_date, preferred_time, vehicle_interest, rescheduled_count';

function slotToMinutes(slot: string): number {
  const [timePart, ampm] = slot.split(' ');
  let [hour, minute] = timePart.split(':').map(Number);
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  return (hour * 60) + minute;
}

// Format a YYYY-MM-DD date string as "Wednesday, May 28, 2026"
function formatDateLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const token = searchParams.get('token');

  if (!id || !token) return NextResponse.json({ error: 'Invalid link.' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: appt, error } = await supabase.from('appointments').select(APPT_FIELDS).eq('id', id).single();

  if (error || !appt) return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });

  // Validate the token before leaking anything about the appointment.
  if (!verifyAppointmentToken(appt.id, appt.created_at, token)) {
    return NextResponse.json({ error: 'Invalid or expired link.' }, { status: 403 });
  }

  if (appt.status === 'cancelled') return NextResponse.json({ error: 'This appointment is already cancelled.' }, { status: 400 });
  if (appt.status === 'completed') return NextResponse.json({ error: 'This appointment is already completed.' }, { status: 400 });

  if (appt.rescheduled_count > 0) return NextResponse.json({ error: 'This appointment has already been rescheduled once. Please cancel and book a new one.' }, { status: 400 });
  
  const [y, m, d] = appt.preferred_date.split('-').map(Number);
  const [timePart, ampm] = appt.preferred_time.split(' ');
  let [hour, minute] = timePart.split(':').map(Number);
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  
  const apptTime = new Date(y, m - 1, d, hour, minute);
  const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
  
  if (apptTime < oneHourFromNow) {
    return NextResponse.json({ error: 'Appointments cannot be rescheduled within 1 hour of the original time. Please cancel your appointment instead.' }, { status: 400 });
  }

  return NextResponse.json({ appt });
}

export async function POST(request: Request) {
  try {
    const { id, token, newDate, newTime } = await request.json();
    if (!id || !token || !newDate || !newTime) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });

    const supabase = createAdminClient();
    const { data: appt, error } = await supabase.from('appointments').select(APPT_FIELDS).eq('id', id).single();
    if (error || !appt) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (!verifyAppointmentToken(appt.id, appt.created_at, token)) return NextResponse.json({ error: 'Invalid token' }, { status: 403 });
    if (appt.status !== 'pending' && appt.status !== 'confirmed') return NextResponse.json({ error: 'Cannot reschedule this appointment' }, { status: 400 });
    if (appt.rescheduled_count > 0) return NextResponse.json({ error: 'Already rescheduled once' }, { status: 400 });

    // Stored times are New York wall clock; the server runs in UTC.
    let start: Date;
    try {
      start = nyLocalToUtc(appt.preferred_date, appt.preferred_time);
    } catch {
      return NextResponse.json({ error: 'Cannot reschedule this appointment' }, { status: 400 });
    }
    if (start.getTime() - Date.now() < 3600000) return NextResponse.json({ error: 'Cannot reschedule within 1 hour' }, { status: 400 });

    const { data: existingSlots } = await supabase.from('appointments').select('preferred_time').eq('preferred_date', newDate).neq('status', 'cancelled').neq('id', id);
    const newMins = slotToMinutes(newTime);
    if ((existingSlots || []).some(a => Math.abs(slotToMinutes(a.preferred_time) - newMins) < 60)) {
      return NextResponse.json({ error: 'That time slot was just booked by someone else. Please choose another time.' }, { status: 409 });
    }

    await supabase.from('appointments').update({ preferred_date: newDate, preferred_time: newTime, rescheduled_count: 1 }).eq('id', id);

    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const emailHtml = buildAppointmentConfirmationEmail({
        name: appt.name, email: appt.email, preferredDate: formatDateLabel(newDate), preferredTime: newTime, vehicleInterest: appt.vehicle_interest, appointmentId: appt.id, cancelToken: token
      });
      await resend.emails.send({
        from: 'TyFix Auto Sales <sales@tyfixautosales.com>',
        to: appt.email,
        subject: `Updated: TyFix Appointment — ${formatDateLabel(newDate)} at ${newTime} ✅`,
        html: emailHtml.html,
      });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
