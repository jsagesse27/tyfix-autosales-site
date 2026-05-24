'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Calendar, Clock, CheckCircle, AlertCircle } from 'lucide-react';
import Link from 'next/link';

// ── Constants & Helpers ──
const BUSINESS_START = 9;
const BUSINESS_END = 18;

function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let hour = BUSINESS_START; hour <= BUSINESS_END; hour++) {
    const suffix = hour < 12 ? 'AM' : 'PM';
    const displayHour = hour <= 12 ? hour : hour - 12;
    slots.push(`${displayHour}:00 ${suffix}`);
    if (hour !== BUSINESS_END) {
      slots.push(`${displayHour}:30 ${suffix}`);
    }
  }
  return slots;
}

const ALL_SLOTS = generateTimeSlots();

function slotToMinutes(slot: string): number {
  const [timePart, ampm] = slot.split(' ');
  let [hour, minute] = timePart.split(':').map(Number);
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  return (hour * 60) + minute;
}

function getAvailableDates() {
  const now = new Date();
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    if (i === 0) {
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const hasSlots = ALL_SLOTS.some((s) => slotToMinutes(s) > currentMinutes);
      if (!hasSlots) continue;
    }

    dates.push({
      value: `${yyyy}-${mm}-${dd}`,
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' }),
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      num: dd,
      month: d.toLocaleDateString('en-US', { month: 'short' }),
    });
  }
  return dates;
}

// ── Component ──
function RescheduleForm() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const token = searchParams.get('token');

  const [appt, setAppt] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState(false);

  // Validate token & fetch appt on mount
  useEffect(() => {
    if (!id || !token) {
      setPageError('Invalid link.');
      setLoading(false);
      return;
    }

    fetch(`/api/appointments/reschedule?id=${id}&token=${token}`)
      .then(res => res.json().then(data => ({ status: res.status, data })))
      .then(({ status, data }) => {
        if (status !== 200) {
          setPageError(data.error || 'Failed to load appointment.');
        } else {
          setAppt(data.appt);
        }
      })
      .catch(() => setPageError('Network error.'))
      .finally(() => setLoading(false));
  }, [id, token]);

  // Fetch booked slots when date changes
  useEffect(() => {
    if (!date) return;
    setLoadingSlots(true);
    fetch(`/api/appointments/slots?date=${date}`)
      .then((r) => r.json())
      .then((d) => setBookedSlots(d.booked_times || []))
      .catch(() => {})
      .finally(() => setLoadingSlots(false));
  }, [date]);

  const availableSlots = (() => {
    const now = new Date();
    const isToday = date === (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    return ALL_SLOTS.filter((slot) => {
      if (isToday && slotToMinutes(slot) <= (now.getHours() * 60 + now.getMinutes())) return false;
      return true;
    });
  })();

  function isSlotOverlapping(slot: string) {
    const slotMins = slotToMinutes(slot);
    return bookedSlots.some((booked) => {
      if (date === appt?.preferred_date && booked === appt?.preferred_time) return false;
      return Math.abs(slotToMinutes(booked) - slotMins) < 60;
    });
  }

  async function handleSubmit() {
    if (!date || !time) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/appointments/reschedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, token, newDate: date, newTime: time }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Failed to reschedule.');
        if (res.status === 409) {
          // Re-fetch slots if overlap occurred
          setBookedSlots(prev => [...prev, time]);
          setTime('');
        }
        return;
      }
      setSuccess(true);
    } catch (e: any) {
      setSubmitError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center"><p className="text-slate-400">Loading...</p></div>;
  }

  if (pageError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-xl">
          <div className="text-4xl mb-4">❌</div>
          <h1 className="text-xl font-black text-slate-900 mb-2">Cannot Reschedule</h1>
          <p className="text-slate-500 mb-6">{pageError}</p>
          <Link href="/" className="btn-primary inline-block">Back to Home</Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-xl">
          <div className="text-4xl mb-4 text-green-500"><CheckCircle size={48} className="mx-auto" /></div>
          <h1 className="text-xl font-black text-slate-900 mb-2">Rescheduled Successfully!</h1>
          <p className="text-slate-500 mb-6">
            Your appointment is now confirmed for <strong className="text-slate-700">{date}</strong> at <strong className="text-slate-700">{time}</strong>. 
            We've sent you an updated confirmation email.
          </p>
          <Link href="/" className="btn-primary inline-block">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 py-12">
      <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-xl">
        <h1 className="text-2xl font-black text-slate-900 mb-2">Reschedule Appointment</h1>
        <p className="text-slate-500 text-sm mb-6">
          Current: <span className="font-bold text-slate-700">{appt.preferred_date}</span> at <span className="font-bold text-slate-700">{appt.preferred_time}</span>
        </p>

        <div className="mb-6">
          <h4 className="font-bold text-slate-900 mb-3 flex items-center gap-2"><Calendar size={16} className="text-primary" /> 1. Select New Date</h4>
          <div className="grid grid-cols-2 gap-2">
            {getAvailableDates().map((d) => (
              <button
                key={d.value}
                onClick={() => { setDate(d.value); setTime(''); }}
                className={`p-3 rounded-xl border-2 text-center transition-all ${
                  date === d.value ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/50'
                }`}
              >
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{d.day}</p>
                <p className="text-2xl font-black text-slate-900 my-0.5">{d.num}</p>
                <p className="text-xs font-bold text-slate-500">{d.label}</p>
              </button>
            ))}
          </div>
        </div>

        {date && (
          <div className="mb-6 animate-in fade-in slide-in-from-top-4">
            <h4 className="font-bold text-slate-900 mb-3 flex items-center gap-2"><Clock size={16} className="text-primary" /> 2. Select New Time</h4>
            {loadingSlots ? (
              <div className="text-sm text-slate-400 text-center py-4">Loading…</div>
            ) : availableSlots.length === 0 ? (
              <div className="text-sm text-slate-400 text-center py-4">No slots left for this date.</div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {availableSlots.map((slot) => {
                  const isBooked = isSlotOverlapping(slot);
                  return (
                    <button
                      key={slot}
                      disabled={isBooked}
                      onClick={() => setTime(slot)}
                      className={`py-2 px-1 rounded-lg text-sm font-bold border-2 transition-all ${
                        isBooked ? 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed' :
                        time === slot ? 'border-primary bg-primary/5 text-primary' : 'border-slate-200 hover:border-primary/50'
                      }`}
                    >
                      {isBooked ? <span className="text-xs">Booked</span> : slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {submitError && (
          <div className="mb-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3">
            <AlertCircle size={14} className="text-red-500 mt-0.5" />
            <p className="text-sm text-red-700">{submitError}</p>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={!date || !time || submitting}
          className="w-full btn-primary disabled:opacity-50 mt-2"
        >
          {submitting ? 'Confirming…' : 'Confirm New Time'}
        </button>
      </div>
    </div>
  );
}

export default function ReschedulePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center"><p className="text-slate-400">Loading...</p></div>}>
      <RescheduleForm />
    </Suspense>
  );
}
