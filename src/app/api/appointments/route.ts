import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { isRateLimited, getClientIp, isBotHoneypot, cap } from '@/lib/rate-limiter';
import { Resend } from 'resend';
import { buildAppointmentConfirmationEmail } from '@/lib/emails/appointment-confirmation';
import { createHash } from 'crypto';

// ============================================================
// Helpers
// ============================================================

/** Generates a simple one-way token for cancel link validation */
function generateCancelToken(id: string, createdAt: string): string {
  return createHash('sha256')
    .update(`${id}:${createdAt}:tyfix-cancel-secret`)
    .digest('hex')
    .slice(0, 32);
}

/** Format a YYYY-MM-DD date string as "Wednesday, May 28, 2026" */
function formatDateLabel(dateStr: string): string {
  // Parse as local date to avoid timezone shifts
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// ============================================================
// POST /api/appointments
// Creates appointment + lead, sends customer confirmation email.
// ============================================================

export async function POST(request: Request) {
  try {
    // — Rate limit —
    const ip = await getClientIp();
    if (isRateLimited(ip, 'appointments', 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many submissions. Please try again later.' },
        { status: 429 }
      );
    }

    const body = await request.json();

    // — Honeypot —
    if (isBotHoneypot(body)) {
      return NextResponse.json({ success: true }); // Silent accept
    }

    // — Input sanitisation & validation —
    const name = cap(body.name, 100).trim();
    const phone = cap(body.phone, 20).trim();
    const email = cap(body.email, 150).trim();
    const instagram = cap(body.instagram || '', 50).trim().replace(/^@/, '');
    const preferred_date = cap(body.preferred_date, 10).trim(); // YYYY-MM-DD
    const preferred_time = cap(body.preferred_time, 20).trim(); // e.g. "10:00 AM"
    const vehicle_interest = cap(body.vehicle_interest, 300).trim();
    const notes = cap(body.notes || '', 1000).trim();

    if (!name || !phone || !email || !preferred_date || !preferred_time || !vehicle_interest) {
      return NextResponse.json({ error: 'All required fields must be filled in.' }, { status: 400 });
    }

    // — Basic date validation: up to 7 days out —
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + 7);

    const [y, m, d] = preferred_date.split('-').map(Number);
    const appointmentDay = new Date(y, m - 1, d);
    appointmentDay.setHours(0, 0, 0, 0);

    if (appointmentDay < today || appointmentDay > maxDate) {
      return NextResponse.json(
        { error: 'Appointments can only be booked up to 7 days in advance.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const adminClient = createAdminClient();

    // — Double-book check before inserting —
    function slotToMinutes(slot: string): number {
      const [timePart, ampm] = slot.split(' ');
      let [hour, minute] = timePart.split(':').map(Number);
      if (ampm === 'PM' && hour !== 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return (hour * 60) + minute;
    }

    const { data: existingSlots } = await supabase
      .from('appointments')
      .select('preferred_time')
      .eq('preferred_date', preferred_date)
      .neq('status', 'cancelled');

    const newMins = slotToMinutes(preferred_time);
    const hasOverlap = (existingSlots || []).some(
      (appt) => Math.abs(slotToMinutes(appt.preferred_time) - newMins) < 60
    );

    if (hasOverlap) {
      return NextResponse.json(
        { error: 'That time slot was just booked by someone else. Please choose another time.' },
        { status: 409 }
      );
    }

    // — Insert appointment —
    const { data: appt, error: apptError } = await adminClient
      .from('appointments')
      .insert({
        name,
        phone,
        email,
        instagram: instagram || null,
        preferred_date,
        preferred_time,
        vehicle_interest,
        notes: notes || null,
        status: 'pending',
      })
      .select('id, created_at')
      .single();

    if (apptError || !appt) {
      // Unique constraint violation = slot taken (race condition)
      if (apptError?.code === '23505') {
        return NextResponse.json(
          { error: 'That time slot was just booked. Please choose another time.' },
          { status: 409 }
        );
      }
      console.error('Appointment insert error:', apptError);
      return NextResponse.json({ error: 'Failed to save appointment.' }, { status: 500 });
    }

    // — Insert lead record (mirrors AI bot pattern) —
    await adminClient.from('leads').insert({
      name,
      phone,
      email,
      instagram: instagram || null,
      message: `Appointment booked: ${preferred_date} at ${preferred_time}${notes ? `\nNotes: ${notes}` : ''}`,
      vehicle_of_interest: vehicle_interest,
      status: 'new',
      lead_type: 'inquiry',
      contact_consent: true,
    });

    // — Send customer confirmation email via Resend —
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      try {
        const resend = new Resend(apiKey);
        const cancelToken = generateCancelToken(appt.id, appt.created_at);
        const { subject, html } = buildAppointmentConfirmationEmail({
          name,
          email,
          preferredDate: formatDateLabel(preferred_date),
          preferredTime: preferred_time,
          vehicleInterest: vehicle_interest,
          appointmentId: appt.id,
          cancelToken,
        });

        await resend.emails.send({
          from: 'TyFix Auto Sales <sales@tyfixautosales.com>',
          to: email,
          subject,
          html,
        });
      } catch (emailErr) {
        // Non-fatal: appointment is already saved
        console.error('Failed to send confirmation email:', emailErr);
      }
    }

    return NextResponse.json({ success: true, appointment_id: appt.id });
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}
