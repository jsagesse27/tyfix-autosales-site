'use client';
import ConsentCheckbox from '@/components/public/ConsentCheckbox';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ChevronLeft,
  Calendar,
  Clock,
  User,
  CheckCircle,
  AlertCircle,
  Car,
  Shield,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────
interface BookTestDriveProps {
  isOpen: boolean;
  onClose: () => void;
}

interface VehicleOption {
  id: string;
  label: string;
}

interface FormData {
  agreed: boolean;
  date: string;        // YYYY-MM-DD
  dateLabel: string;   // "Today" | "Tomorrow"
  time: string;        // "10:00 AM"
  name: string;
  phone: string;
  email: string;
  instagram: string;
  vehicleInterest: string;
  notes: string;
  honeypot: string;    // must be empty
  consent: boolean;
}

// ── Constants ─────────────────────────────────────────────────
const BUSINESS_START = 9;   // 9:00 AM
const BUSINESS_END = 18;    // last slot 6:00 PM (done by 6:30, buffer before 7 PM close)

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

/** Parse "10:00 AM" or "10:30 AM" → minutes from midnight for comparison */
function slotToMinutes(slot: string): number {
  const [timePart, ampm] = slot.split(' ');
  let [hour, minute] = timePart.split(':').map(Number);
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  return (hour * 60) + minute;
}

function getAvailableDates(): Array<{ value: string; label: string; day: string; num: string; month: string }> {
  const now = new Date();
  const dates = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    // If today, check if any slots remain
    if (i === 0) {
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const hasSlots = ALL_SLOTS.some((s) => slotToMinutes(s) > currentMinutes);
      if (!hasSlots) continue; // No slots left today — skip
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

// ── Slide animation variants ─────────────────────────────────
const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 40 : -40, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -40 : 40, opacity: 0 }),
};

// ── Main Component ────────────────────────────────────────────
export default function BookTestDrive({ isOpen, onClose }: BookTestDriveProps) {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [appointmentId, setAppointmentId] = useState('');

  const [form, setForm] = useState<FormData>({
    agreed: false,
    date: '',
    dateLabel: '',
    time: '',
    name: '',
    phone: '',
    email: '',
    instagram: '',
    vehicleInterest: '',
    notes: '',
    honeypot: '',
    consent: false,
  });

  const TOTAL_STEPS = 5;

  // Reset when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setDirection(1);
      setForm({
        agreed: false, date: '', dateLabel: '', time: '',
        name: '', phone: '', email: '', instagram: '',
        vehicleInterest: '', notes: '', honeypot: '', consent: false,
      });
      setSubmitError('');
      setAppointmentId('');
    }
  }, [isOpen]);

  // Fetch vehicles once on open
  useEffect(() => {
    if (!isOpen || vehicles.length > 0) return;
    fetch('/api/appointments/vehicles')
      .then((r) => r.json())
      .then((d) => setVehicles(d.vehicles || []))
      .catch(() => {});
  }, [isOpen]);

  // Fetch booked slots when date is chosen
  useEffect(() => {
    if (!form.date) return;
    setLoadingSlots(true);
    setBookedSlots([]);
    fetch(`/api/appointments/slots?date=${form.date}`)
      .then((r) => r.json())
      .then((d) => setBookedSlots(d.booked_times || []))
      .catch(() => {})
      .finally(() => setLoadingSlots(false));
  }, [form.date]);

  function goTo(next: number) {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  }

  function upd(key: keyof FormData, value: string | boolean) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Filter available slots for chosen date
  const availableSlots = (() => {
    const now = new Date();
    const isToday = form.date === (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    return ALL_SLOTS.filter((slot) => {
      if (isToday && slotToMinutes(slot) <= (now.getHours() * 60 + now.getMinutes())) return false;
      return true;
    });
  })();

  // A slot is disabled if it overlaps with any booked slot (within 60 mins)
  function isSlotOverlapping(slot: string) {
    const slotMins = slotToMinutes(slot);
    return bookedSlots.some((booked) => Math.abs(slotToMinutes(booked) - slotMins) < 60);
  }

  async function handleSubmit() {
    if (!form.name || !form.phone || !form.email || !form.vehicleInterest) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          email: form.email,
          instagram: form.instagram,
          consent: form.consent,
          preferred_date: form.date,
          preferred_time: form.time,
          vehicle_interest: form.vehicleInterest,
          notes: form.notes,
          company_url: form.honeypot, // honeypot
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Something went wrong. Please try again.');
        if (res.status === 409) {
          // Slot taken — send back to time selection
          setDirection(-1);
          setStep(3);
          setForm((prev) => ({ ...prev, time: '' }));
          setBookedSlots((prev) => [...prev, form.time]);
        }
        return;
      }
      setAppointmentId(data.appointment_id);
      goTo(5);
    } catch {
      setSubmitError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  const progressPercent = ((step - 1) / (TOTAL_STEPS - 1)) * 100;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
        />

        {/* Modal */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="relative w-full max-w-lg bg-white rounded-[1.75rem] shadow-2xl overflow-hidden flex flex-col"
          style={{ maxHeight: '92vh' }}
        >
          {/* Header */}
          <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              {step > 1 && step < 5 && (
                <button
                  onClick={() => goTo(step - 1)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              <div>
                <h3 className="text-lg font-black text-slate-900 leading-none">
                  Book an Appointment
                </h3>
                <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mt-0.5">
                  {step === 1 && 'Appointment Policy'}
                  {step === 2 && 'Select a Date'}
                  {step === 3 && 'Select a Time'}
                  {step === 4 && 'Your Details'}
                  {step === 5 && 'Confirmed!'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-full transition-colors"
            >
              <X size={18} className="text-slate-400" />
            </button>
          </div>

          {/* Progress bar */}
          {step < 5 && (
            <div className="h-1 bg-slate-100 flex-shrink-0">
              <motion.div
                className="h-full bg-primary"
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.35 }}
              />
            </div>
          )}

          {/* Step Content */}
          <div className="overflow-y-auto flex-1">
            <AnimatePresence mode="wait" custom={direction}>
              {/* ── STEP 1: Policy ─────────────────────────────── */}
              {step === 1 && (
                <motion.div
                  key="step1"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22 }}
                  className="p-6"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center flex-shrink-0">
                      <Shield size={18} className="text-white" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-base leading-tight">How Appointments Work at TyFix</h4>
                      <p className="text-slate-500 text-xs mt-0.5">Please read before proceeding</p>
                    </div>
                  </div>

                  <div className="space-y-3 mb-5">
                    <PolicyItem
                      emoji="🚗"
                      title="A team member comes specifically for you"
                      body="Our lot is an outdoor facility. When you book, a TyFix representative travels to the lot to meet you personally."
                    />
                    <PolicyItem
                      emoji="🔒"
                      title="Your time slot is exclusively yours"
                      body="No waiting around, no crowds, no pressure. You'll have our undivided attention for the entire visit."
                    />
                    <PolicyItem
                      emoji="📱"
                      title="Cancel at least 2 hours in advance"
                      body="Since a real person is being dispatched for your appointment, we require at least 2 hours notice. If you're unsure you can make it, please cancel to be safe — your confirmation email has a cancellation link."
                    />
                    <PolicyItem
                      emoji="🚫"
                      title="No-Show Policy"
                      body="Out of respect for our team's time, anyone who no-shows or breaks this policy will be banned from booking future appointments."
                    />
                    <PolicyItem
                      emoji="✅"
                      title="Come ready to move forward"
                      body={null}
                    >
                      <p className="text-slate-600 text-sm leading-relaxed mt-1">
                        Our appointments are strictly for customers who are fully ready to purchase or test-drive a specific vehicle <em>today</em>. Please <strong>do not book</strong> if you are:
                      </p>
                      <ul className="text-slate-600 text-sm mt-2 space-y-1 pl-4 list-disc">
                        <li>Still researching — <a href="/inventory" className="text-primary font-bold hover:underline" target="_blank" rel="noopener">browse our inventory online first</a></li>
                        <li>Waiting for a paycheck, tax refund, or insurance payout to clear</li>
                        <li>Still deciding between us or another dealership</li>
                      </ul>
                      <p className="text-slate-500 text-xs mt-2 italic">If any of these apply, please wait until you're fully ready and funded.</p>
                    </PolicyItem>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex gap-2.5">
                      <span className="text-xl flex-shrink-0">🤝</span>
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Zero Pressure Environment</p>
                        <p className="text-slate-600 text-sm mt-0.5 leading-relaxed">
                          We provide all of this information upfront so you have everything you need to decide at your own pace. Book only when you feel completely ready and comfortable!
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Agreement checkbox */}
                  <label className="flex gap-3 items-start cursor-pointer group mb-5 bg-slate-50 rounded-xl p-3 border border-slate-200 hover:border-primary/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={form.agreed}
                      onChange={(e) => upd('agreed', e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-primary rounded flex-shrink-0 cursor-pointer"
                    />
                    <span className="text-sm text-slate-700 font-semibold leading-snug">
                      I've read and agree to the TyFix appointment policy
                    </span>
                  </label>

                  <button
                    onClick={() => goTo(2)}
                    disabled={!form.agreed}
                    className="w-full btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Continue — Select a Date
                  </button>
                </motion.div>
              )}

              {/* ── STEP 2: Date ────────────────────────────────── */}
              {step === 2 && (
                <motion.div
                  key="step2"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22 }}
                  className="p-6"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar size={18} className="text-primary" />
                    <h4 className="font-black text-slate-900">Choose a Date</h4>
                  </div>
                  <p className="text-slate-500 text-sm mb-5">Appointments available today and tomorrow, 9 AM – 6 PM.</p>

                  {(() => {
                    const dates = getAvailableDates();
                    if (dates.length === 0) {
                      return (
                        <div className="text-center py-8">
                          <p className="text-slate-500 font-bold">No available slots today.</p>
                          <p className="text-slate-400 text-sm mt-1">Check back tomorrow morning!</p>
                        </div>
                      );
                    }
                    return (
                      <div className="grid grid-cols-2 gap-3">
                        {dates.map((d) => (
                          <button
                            key={d.value}
                            onClick={() => {
                              upd('date', d.value);
                              upd('dateLabel', d.label);
                              upd('time', '');
                              goTo(3);
                            }}
                            className={`p-5 rounded-2xl border-2 text-center transition-all hover:border-primary hover:bg-primary/5 active:scale-95 ${
                              form.date === d.value
                                ? 'border-primary bg-primary/5'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{d.day}</p>
                            <p className="text-4xl font-black text-slate-900 my-1">{d.num}</p>
                            <p className="text-sm font-bold text-slate-500">{d.month}</p>
                            <p className={`text-xs font-black mt-2 uppercase tracking-wide ${
                              d.label === 'Today' ? 'text-primary' : 'text-slate-400'
                            }`}>{d.label}</p>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </motion.div>
              )}

              {/* ── STEP 3: Time ────────────────────────────────── */}
              {step === 3 && (
                <motion.div
                  key="step3"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22 }}
                  className="p-6"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Clock size={18} className="text-primary" />
                    <h4 className="font-black text-slate-900">Choose a Time</h4>
                  </div>
                  <p className="text-slate-500 text-sm mb-1">{form.dateLabel} — select an open slot.</p>
                  <div className="flex items-center gap-1.5 mb-5 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                    <Shield size={13} className="text-primary flex-shrink-0" />
                    <p className="text-xs text-slate-500 font-medium">Your rep will arrive at the lot for this exact time.</p>
                  </div>

                  {loadingSlots ? (
                    <div className="py-10 text-center text-slate-400 text-sm">Loading availability…</div>
                  ) : availableSlots.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-slate-500 font-bold">No slots left for this date.</p>
                      <button onClick={() => goTo(2)} className="text-primary text-sm font-bold mt-2">Pick another date</button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {availableSlots.map((slot) => {
                        const isBooked = isSlotOverlapping(slot);
                        const isSelected = form.time === slot;
                        return (
                          <button
                            key={slot}
                            disabled={isBooked}
                            onClick={() => {
                              upd('time', slot);
                              goTo(4);
                            }}
                            className={`py-3 px-2 rounded-xl text-sm font-bold border-2 transition-all active:scale-95 ${
                              isBooked
                                ? 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
                                : isSelected
                                ? 'border-primary bg-primary/5 text-primary'
                                : 'border-slate-200 hover:border-primary hover:bg-primary/5 text-slate-700'
                            }`}
                          >
                            {isBooked ? (
                              <span className="text-xs">Booked</span>
                            ) : slot}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}

              {/* ── STEP 4: Details ──────────────────────────────── */}
              {step === 4 && (
                <motion.div
                  key="step4"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22 }}
                  className="p-6"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <User size={18} className="text-primary" />
                    <h4 className="font-black text-slate-900">Your Details</h4>
                  </div>

                  {/* Booking summary pill */}
                  <div className="flex items-center gap-2 mb-5 bg-primary/5 border border-primary/15 rounded-xl px-3 py-2">
                    <Calendar size={13} className="text-primary flex-shrink-0" />
                    <span className="text-xs font-bold text-primary">{form.dateLabel} · {form.time}</span>
                  </div>

                  <div className="space-y-3">
                    {/* Honeypot — hidden from humans */}
                    <input
                      type="text"
                      name="company_url"
                      value={form.honeypot}
                      onChange={(e) => upd('honeypot', e.target.value)}
                      className="hidden"
                      tabIndex={-1}
                      autoComplete="off"
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Name <span className="text-red-400">*</span></label>
                        <input
                          type="text"
                          placeholder="Your full name"
                          value={form.name}
                          onChange={(e) => upd('name', e.target.value)}
                          className="input-field text-sm"
                          autoComplete="name"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Phone <span className="text-red-400">*</span></label>
                        <input
                          type="tel"
                          placeholder="(718) 000-0000"
                          value={form.phone}
                          onChange={(e) => upd('phone', e.target.value)}
                          className="input-field text-sm"
                          autoComplete="tel"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Email <span className="text-red-400">*</span></label>
                      <input
                        type="email"
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={(e) => upd('email', e.target.value)}
                        className="input-field text-sm"
                        autoComplete="email"
                      />
                      <p className="text-xs text-slate-400 mt-1">We'll send your confirmation & cancellation link here.</p>
                    </div>

                    <ConsentCheckbox checked={form.consent} onChange={(v) => upd('consent', v)} />

                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Instagram <span className="text-slate-300 font-medium normal-case tracking-normal">(optional)</span></label>
                      <input
                        type="text"
                        placeholder="@yourhandle"
                        value={form.instagram}
                        onChange={(e) => upd('instagram', e.target.value)}
                        className="input-field text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Vehicle of Interest <span className="text-red-400">*</span></label>
                      <select
                        value={form.vehicleInterest}
                        onChange={(e) => upd('vehicleInterest', e.target.value)}
                        className="input-field text-sm"
                      >
                        <option value="">Select a vehicle…</option>
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.label}>{v.label}</option>
                        ))}
                        <option value="Multiple vehicles / Not sure yet">Multiple vehicles / Not sure yet</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-1">Anything else we should know? <span className="text-slate-300 font-medium normal-case tracking-normal">(optional)</span></label>
                      <textarea
                        placeholder="Any questions or details about your visit…"
                        value={form.notes}
                        onChange={(e) => upd('notes', e.target.value)}
                        rows={2}
                        className="input-field text-sm resize-none"
                      />
                    </div>
                  </div>

                  {/* Cancellation reminder */}
                  <div className="flex items-start gap-2 mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    <AlertCircle size={14} className="text-amber-600 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-amber-800 leading-relaxed">
                      <strong>Remember:</strong> Cancel at least 2 hours in advance if plans change. Your confirmation email will include a cancellation link.
                    </p>
                  </div>

                  {submitError && (
                    <div className="mt-3 flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3">
                      <AlertCircle size={14} className="text-red-500 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-red-700">{submitError}</p>
                    </div>
                  )}

                  <button
                    onClick={handleSubmit}
                    disabled={submitting || !form.name || !form.phone || !form.email || !form.vehicleInterest || !form.consent}
                    className="w-full btn-primary mt-5 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Booking…
                      </span>
                    ) : 'Confirm Appointment'}
                  </button>
                </motion.div>
              )}

              {/* ── STEP 5: Confirmation ─────────────────────────── */}
              {step === 5 && (
                <motion.div
                  key="step5"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22 }}
                  className="p-6 text-center"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
                    className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5"
                  >
                    <CheckCircle size={40} className="text-green-600" />
                  </motion.div>

                  <h4 className="text-2xl font-black text-slate-900 mb-2">You're All Set!</h4>
                  <p className="text-slate-500 text-sm mb-6 leading-relaxed">
                    A confirmation email has been sent to <strong className="text-slate-700">{form.email}</strong>.
                  </p>

                  {/* Summary card */}
                  <div className="bg-slate-50 rounded-2xl border border-slate-100 p-4 text-left mb-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Calendar size={15} className="text-primary flex-shrink-0" />
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Date & Time</p>
                        <p className="text-slate-900 font-black text-sm">{form.dateLabel} · {form.time}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Car size={15} className="text-primary flex-shrink-0" />
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Vehicle</p>
                        <p className="text-slate-900 font-black text-sm">{form.vehicleInterest}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Shield size={15} className="text-primary flex-shrink-0" />
                      <div>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Location</p>
                        <p className="text-slate-900 font-black text-sm">183 Bay 53rd St, Brooklyn, NY 11214</p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 mb-1 font-bold">🚗 A TyFix team member will be waiting for you!</p>
                  <p className="text-xs text-slate-400 mb-6">Need to cancel? Check your email for the cancellation link. Cancel at least 2 hours in advance.</p>

                  <button onClick={onClose} className="w-full btn-primary">
                    Done
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// ── Policy Item Sub-component ────────────────────────────────
function PolicyItem({
  emoji,
  title,
  body,
  children,
}: {
  emoji: string;
  title: string;
  body: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
      <span className="text-xl flex-shrink-0 mt-0.5">{emoji}</span>
      <div>
        <p className="font-bold text-slate-900 text-sm">{title}</p>
        {body && <p className="text-slate-600 text-sm mt-0.5 leading-relaxed">{body}</p>}
        {children}
      </div>
    </div>
  );
}
