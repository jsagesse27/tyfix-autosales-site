'use client';
import ConsentCheckbox from '@/components/public/ConsentCheckbox';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Car, ArrowRight, ArrowLeft, CheckCircle2, User, Phone, Mail, Send, Camera, AlertCircle, X, RotateCcw } from 'lucide-react';
import { decodeSingleVin } from '@/lib/vpic';
import { MAKES } from '@/lib/constants';
import VinScannerButton from '@/components/admin/VinScannerButton';
import { createClient } from '@/lib/supabase/client';
import { COMPRESSION, EXTERIOR_SHOTS, INTERIOR_SHOTS, MAX_TRADE_IN_PHOTOS, TRADE_IN_PHOTO_BUCKET } from '@/lib/trade-in-photos';
import {
  KEYS_OPTIONS, MAX_PRICE, MOD_OPTIONS, MOD_STOCK, OFFERS_OPTIONS, PROBLEM_NONE, PROBLEM_OPTIONS, REASON_OPTIONS, REASON_OTHER,
  RUNS_OPTIONS, TIMELINE_OPTIONS, TITLE_LOAN, TITLE_OPTIONS, TITLE_STATUS_OPTIONS, VIN_CHECK, VIN_RE,
  WARNING_NONE, WARNING_OPTIONS, WARNING_OTHER, cleanVin, parseDollars,
} from '@/lib/trade-in';

const optionClass = (on: boolean) => `text-left px-4 py-3 rounded-xl border text-sm transition-all cursor-pointer ${on ? 'border-primary bg-primary/5 text-primary font-bold' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`;

function OptionGrid({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {options.map(opt => (
        <button key={opt} type="button" onClick={() => onChange(opt)} className={optionClass(value === opt)}>
          {opt}
        </button>
      ))}
    </div>
  );
}

function MultiOptionGrid({ options, value, onChange }: { options: readonly string[]; value: string[]; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {options.map(opt => (
        <button key={opt} type="button" aria-pressed={value.includes(opt)} onClick={() => onChange(opt)} className={optionClass(value.includes(opt))}>
          {opt}
        </button>
      ))}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">{children}</label>;
}

function Money({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
      <input inputMode="numeric" placeholder={placeholder} className="input-field pl-9 h-14" value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

/** Keeps a decoded value selectable when it isn't in the list (an older year, a model vPIC lists differently). */
const withCurrent = (list: string[], value: string) => (value && !list.includes(value) ? [value, ...list] : list);

const YEARS = Array.from({ length: 30 }, (_, i) => String(2026 - i));

const EMPTY_FORM = {
  vin: '', year: '', make: '', model: '', trim: '', engine: '', mileage: '',
  body_type: '', transmission: '', fuel_type: '', drivetrain: '', cylinders: '', doors: '',
  title: '', loanPayoff: '', titleStatus: '', keys: '', runs: '', warningLights: [] as string[], warningLightsOther: '',
  majorProblems: [] as string[], modifications: '', modificationDetails: '', carNotes: '',
  reasonForSelling: [] as string[], reasonDetail: '', sellTimeline: '', otherOffers: '', otherOfferFrom: '', otherOfferAmount: '',
  askingPrice: '',
  name: '', phone: '', email: '', company_url: '', consent: false,
};
type TradeInForm = typeof EMPTY_FORM;
type Decoded = { year: string; make: string; model: string; trim: string };

// A seller who leaves to take photos comes back to their answers. The draft
// lives only in this browser (nothing reaches the database), never holds
// contact details or consent (a phone can be shared), and is dropped on
// submit, on "Start over", or after DRAFT_DAYS. Photos can't be kept, so a
// returning seller resumes no later than the photo step.
const DRAFT_KEY = 'tyfix-trade-in-draft';
const DRAFT_DAYS = 14;
const NOT_SAVED = new Set(['name', 'phone', 'email', 'consent', 'company_url']);

type Draft = { savedAt: number; step: number; form: Partial<TradeInForm>; vinInput: string; detailsOpen: boolean; decoded: Decoded | null };

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!d || typeof d.savedAt !== 'number' || Date.now() - d.savedAt > DRAFT_DAYS * 86_400_000) { clearDraft(); return null; }
    return d;
  } catch { return null; }
}
function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* storage blocked */ } }

/** Saved values are only trusted where their type matches the empty form. */
function mergeDraft(saved: Partial<TradeInForm> | undefined): TradeInForm {
  const out: Record<string, unknown> = { ...EMPTY_FORM };
  for (const [k, empty] of Object.entries(EMPTY_FORM)) {
    const v = (saved as Record<string, unknown> | undefined)?.[k];
    if (NOT_SAVED.has(k) || v === undefined) continue;
    if (Array.isArray(empty) ? Array.isArray(v) && v.every(x => typeof x === 'string') : typeof v === typeof empty) out[k] = v;
  }
  return out as TradeInForm;
}

type PhotoStatus = 'waiting' | 'uploaded' | 'failed';
type Issued = { submissionId: string; uploads: { path: string; token: string }[] };

export default function TradeInCalculator() {
  const [step, setStep] = useState(1);
  const [vinInput, setVinInput] = useState('');
  const [vinLoading, setVinLoading] = useState(false);
  const [vinError, setVinError] = useState('');
  const [vinFailed, setVinFailed] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const [photos, setPhotos] = useState<{ file: File; preview: string; status: PhotoStatus }[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const [failedUploads, setFailedUploads] = useState(0);
  const [retryNeeded, setRetryNeeded] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const formTop = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  // Upload tokens for the current photo set, and how many retries it has had.
  const issuedRef = useRef<Issued | null>(null);
  const retriesRef = useRef(0);

  // Steps differ in height, so a new step would otherwise open wherever the
  // last one left the page, often below the form. Bring the form's top back
  // into view on every step change (not on first load).
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    formTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step, submitted]);

  // Free the preview images when the form goes away.
  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.preview)), []);

  // Restore after mount, not during render, so the server HTML and the
  // first client render match.
  useEffect(() => {
    const d = readDraft();
    if (d) {
      setForm(mergeDraft(d.form));
      setVinInput(typeof d.vinInput === 'string' ? d.vinInput : '');
      setDetailsOpen(d.detailsOpen === true);
      setDecoded(d.decoded && typeof d.decoded === 'object' ? d.decoded : null);
      const at = Number.isInteger(d.step) ? Math.min(Math.max(d.step, 1), 5) : 1;
      setStep(at);
      setResumed(at > 1 || d.detailsOpen === true);
    }
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (!draftReady || submitted) return;
    const saved = Object.fromEntries(Object.entries(form).filter(([k]) => !NOT_SAVED.has(k)));
    const draft: Draft = { savedAt: Date.now(), step, form: saved, vinInput, detailsOpen, decoded };
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage full or blocked: the form still works */ }
  }, [draftReady, submitted, form, step, vinInput, detailsOpen, decoded]);

  const startOver = () => {
    clearDraft();
    setForm(EMPTY_FORM); setStep(1); setVinInput(''); setVinError(''); setVinFailed(false);
    setDetailsOpen(false); setDecoded(null); setResumed(false);
  };

  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  const u = useCallback((k: string, v: string | boolean | string[]) => setForm(p => ({ ...p, [k]: v })), []);
  const totalSteps = 6;
  const next = () => setStep(s => Math.min(s + 1, totalSteps));
  const prev = () => setStep(s => Math.max(s - 1, 1));

  useEffect(() => {
    if (detailsOpen && form.year && form.make) {
      const fetchModels = async () => {
        setModelsLoading(true);
        try {
          const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/${form.make}/modelyear/${form.year}?format=json`);
          if (res.ok) {
            const data = await res.json();
            if (data.Results) {
              const modelNames = data.Results.map((r: any) => r.Model_Name);
              setFetchedModels(Array.from(new Set(modelNames)).sort() as string[]);
            }
          }
        } catch {
          setFetchedModels([]);
        } finally {
          setModelsLoading(false);
        }
      };

      const debounce = setTimeout(fetchModels, 300);
      return () => clearTimeout(debounce);
    }
  }, [detailsOpen, form.year, form.make]);

  // Button and scanner both land here. A failed lookup never blocks the
  // lead: the seller can type the details, and the VIN stays required.
  const lookupVin = async (raw: string) => {
    const vin = cleanVin(raw);
    setVinInput(vin);
    if (!VIN_RE.test(vin)) { setVinError('VINs are 17 letters and numbers (no I, O or Q).'); return; }
    setVinLoading(true); setVinError(''); setVinFailed(false);
    try {
      const r = await decodeSingleVin(vin);
      if (r.error) throw new Error(r.error);
      setForm(p => ({
        ...p, vin, year: r.year, make: r.make, model: r.model, trim: r.trim, engine: r.engine,
        body_type: r.body_type, transmission: r.transmission, fuel_type: r.fuel_type,
        drivetrain: r.drivetrain, cylinders: r.cylinders, doors: r.doors,
      }));
      setDecoded({ year: r.year, make: r.make, model: r.model, trim: r.trim });
      setDetailsOpen(true);
    } catch {
      setVinError("We couldn't look up this VIN. Check it, or enter your car's details below.");
      setVinFailed(true);
    } finally { setVinLoading(false); }
  };

  // keepVin: the lookup failed but the VIN stands. Otherwise the seller has
  // no VIN and goes on without one.
  const typeDetails = (keepVin: boolean) => {
    setDecoded(null);
    if (!keepVin) setVinInput('');
    setForm(p => ({
      ...p, vin: keepVin ? cleanVin(vinInput) : '', year: '', make: '', model: '', trim: '', engine: '',
      body_type: '', transmission: '', fuel_type: '', drivetrain: '', cylinders: '', doors: '',
    }));
    setVinError('');
    setDetailsOpen(true);
  };

  const changeVin = () => { setDetailsOpen(false); setDecoded(null); setVinFailed(false); setVinError(''); };

  const vinCheck = () => {
    if (!form.vin) return VIN_CHECK.none;
    if (!decoded) return VIN_CHECK.typed;
    return (['year', 'make', 'model', 'trim'] as const).some(k => form[k] !== decoded[k]) ? VIN_CHECK.edited : VIN_CHECK.confirmed;
  };

  // Multi-select toggle. "None" stands alone: picking it clears the rest,
  // picking anything else clears it.
  const toggle = (key: 'majorProblems' | 'warningLights' | 'reasonForSelling', none?: string) => (opt: string) => {
    const cur = form[key];
    if (opt === none) u(key, [opt]);
    else u(key, cur.includes(opt) ? cur.filter(p => p !== opt) : [...cur.filter(p => p !== none), opt]);
  };

  // Changing the photo set throws away the tokens issued for the old one.
  const resetUploads = () => { issuedRef.current = null; retriesRef.current = 0; setRetryNeeded(false); };

  // Takes a copied array: the input's FileList is live and empties when the
  // input is reset for the next pick.
  // Each photo is shrunk to a JPEG as it's picked, one at a time, so the
  // upload at submit is small and the bucket's JPEG-only rule always holds.
  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setPreparing(true); setPhotoNote(''); resetUploads();
    const imageCompression = (await import('browser-image-compression')).default;
    const added: { file: File; preview: string; status: PhotoStatus }[] = [];
    let unreadable = 0;
    let overLimit = false;
    for (const file of files) {
      if (photos.length + added.length >= MAX_TRADE_IN_PHOTOS) { overLimit = true; break; }
      try {
        const compressed = await imageCompression(file, COMPRESSION);
        added.push({ file: compressed, preview: URL.createObjectURL(compressed), status: 'waiting' });
      } catch { unreadable++; }
    }
    setPhotos(p => [...p.map(x => ({ ...x, status: 'waiting' as const })), ...added]);
    if (overLimit) setPhotoNote(`You can add up to ${MAX_TRADE_IN_PHOTOS} photos.`);
    else if (unreadable) setPhotoNote(`${unreadable} photo${unreadable > 1 ? 's' : ''} couldn't be read. Try a JPEG or a screenshot.`);
    setPreparing(false);
  };

  const removePhoto = (i: number) => {
    resetUploads();
    setPhotos(p => { URL.revokeObjectURL(p[i].preview); return p.filter((_, j) => j !== i).map(x => ({ ...x, status: 'waiting' as const })); });
    setPhotoNote('');
  };

  // Uploads every photo not yet uploaded, straight to storage with
  // server-issued tokens. A token stays valid for two hours and a failed
  // upload never created its file, so a retry reuses the same paths and
  // the photos stay in one folder on one lead. With fresh tokens the whole
  // set goes again, into the new folder. Returns how many still failed.
  // The ref is updated at once because postLead reads it in the same tick,
  // before React has re-rendered with the new statuses.
  const setStatuses = (status: PhotoStatus[]) => {
    photosRef.current = photosRef.current.map((x, i) => ({ ...x, status: status[i] }));
    setPhotos(photosRef.current);
  };

  const uploadPending = async (): Promise<number> => {
    const list = photosRef.current;
    if (!list.length) return 0;
    const fresh = !issuedRef.current;
    if (fresh) {
      try {
        const res = await fetch('/api/trade-in/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: list.length }) });
        if (!res.ok) throw new Error();
        issuedRef.current = await res.json();
      } catch {
        setStatuses(list.map(() => 'failed'));
        return list.length;
      }
    }
    const { uploads } = issuedRef.current!;
    const storage = createClient().storage.from(TRADE_IN_PHOTO_BUCKET);
    const status = list.map(p => (fresh ? 'waiting' : p.status));
    const todo = list.map((_, i) => i).filter(i => status[i] !== 'uploaded');
    let done = 0;
    setUploadProgress('Uploading photos…');
    for (let k = 0; k < todo.length; k += 2) {
      await Promise.all(todo.slice(k, k + 2).map(async i => {
        try {
          const { error } = await storage.uploadToSignedUrl(uploads[i].path, uploads[i].token, list[i].file, { contentType: 'image/jpeg' });
          // An upload that timed out can still have landed; its retry then meets the file.
          status[i] = !error || /exist|duplicate/i.test(error.message) ? 'uploaded' : 'failed';
        } catch { status[i] = 'failed'; }
        setUploadProgress(`Uploading photo ${++done} of ${todo.length}…`);
      }));
    }
    setStatuses(status as PhotoStatus[]);
    setUploadProgress('');
    return status.filter(s => s !== 'uploaded').length;
  };

  // Posts the lead with whatever photos made it. A 400 carries the
  // validator's message, written for the seller, so it's shown as is.
  const postLead = async () => {
    const uploaded = photosRef.current.filter(p => p.status === 'uploaded').length;
    const photoSubmissionId = uploaded ? issuedRef.current?.submissionId : undefined;
    const res = await fetch('/api/trade-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, vinCheck: vinCheck(), photoSubmissionId }) });
    if (res.status === 400) {
      const body = await res.json().catch(() => ({}));
      setSubmitError(body.error || 'Please check your answers and try again.');
      return;
    }
    if (!res.ok) throw new Error();
    setFailedUploads(photosRef.current.length - uploaded);
    setRetryNeeded(false);
    clearDraft();
    setSubmitted(true);
  };

  const run = async (work: () => Promise<void>) => {
    setSubmitting(true); setSubmitError('');
    try { await work(); }
    catch { alert('Failed to submit. Please call us directly.'); }
    finally { setSubmitting(false); setUploadProgress(''); }
  };

  const handleSubmit = () => run(async () => {
    if (await uploadPending() > 0) { setRetryNeeded(true); return; }
    await postLead();
  });

  // The first retry reuses the tokens; if that fails too, the next one
  // starts over with fresh tokens in case the old ones were refused.
  const retryPhotos = () => run(async () => {
    if (retriesRef.current++ > 0) issuedRef.current = null;
    if (await uploadPending() > 0) return;
    setRetryNeeded(false);
    await postLead();
  });

  const sendWithout = () => run(postLead);

  const failedPhotos = photos.filter(p => p.status === 'failed');
  const asking = parseDollars(form.askingPrice);
  const step2Done = form.title && form.titleStatus && form.keys && form.runs && form.majorProblems.length > 0
    && form.modifications && (form.modifications === MOD_STOCK || form.modificationDetails.trim())
    && form.warningLights.length > 0 && (!form.warningLights.includes(WARNING_OTHER) || form.warningLightsOther.trim());
  const step3Done = form.reasonForSelling.length > 0 && form.sellTimeline && form.otherOffers && (!form.reasonForSelling.includes(REASON_OTHER) || form.reasonDetail.trim());

  return (
    <div ref={formTop} className="max-w-2xl mx-auto scroll-mt-24">
      <div className="bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-8 py-6 text-white">
          <h2 className="text-2xl font-black">Get Your Cash Offer</h2>
          <p className="text-slate-400 text-sm mt-1">Step {step} of {totalSteps}</p>
          <div className="mt-4 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div className="h-full bg-primary rounded-full" animate={{ width: `${(step / totalSteps) * 100}%` }} transition={{ duration: 0.5 }} />
          </div>
        </div>

        <div className="p-8">
          {resumed && !submitted && (
            <div className="mb-6 flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
              <span>We kept your answers from last time on this device.</span>
              <button onClick={startOver} className="font-bold text-primary cursor-pointer flex-shrink-0">Start over</button>
            </div>
          )}
          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-10">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6"><CheckCircle2 size={40} /></div>
                <h3 className="text-2xl font-black text-slate-900 mb-2">Submission Received!</h3>
                <p className="text-slate-500">We'll review your vehicle info and get back to you within <strong>24 hours</strong> with a cash offer.</p>
                {failedUploads > 0 && (
                  <p className="text-slate-500 text-sm mt-3">{failedUploads} photo{failedUploads > 1 ? 's' : ''} didn&apos;t upload. You can text {failedUploads > 1 ? 'them' : 'it'} to us and we&apos;ll add {failedUploads > 1 ? 'them' : 'it'} to your quote.</p>
                )}
              </motion.div>
            ) : step === 1 ? (
              <motion.div key="s1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div>
                  <h3 className="text-xl font-black text-slate-900 mb-1">Let's Identify Your Vehicle</h3>
                  <p className="text-slate-500 text-sm">Your VIN lets us make an accurate offer, and it fills in the details for you.</p>
                </div>

                {!detailsOpen ? (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                      <input
                        placeholder="Enter your 17-character VIN"
                        className="input-field pl-12 h-14 font-mono uppercase tracking-wider"
                        maxLength={17}
                        value={vinInput}
                        onChange={e => {
                          const v = cleanVin(e.target.value);
                          setVinInput(v); setVinFailed(false);
                          setVinError(v.length === 17 && !VIN_RE.test(v) ? 'VINs are 17 letters and numbers (no I, O or Q).' : '');
                        }}
                      />
                    </div>
                    {vinError && <p className="text-red-500 text-xs flex items-center gap-1"><AlertCircle size={14} /> {vinError}</p>}
                    <p className="text-[11px] text-slate-400 italic">Find it on the driver&apos;s side dashboard (through the windshield) or the driver&apos;s door jamb.</p>
                    <button onClick={() => lookupVin(vinInput)} disabled={vinLoading || !VIN_RE.test(vinInput)} className="btn-primary w-full h-14 disabled:opacity-50">
                      {vinLoading ? 'Looking up…' : 'Look up my VIN'} <ArrowRight size={18} />
                    </button>
                    {vinFailed && (
                      <button onClick={() => typeDetails(true)} className="btn-outline w-full h-14">Enter details myself</button>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 border-t border-slate-200" />
                      <span className="text-xs text-slate-400 font-bold uppercase">or scan it</span>
                      <div className="flex-1 border-t border-slate-200" />
                    </div>
                    <VinScannerButton onScan={(vin) => lookupVin(vin)} variant="public" className="w-full justify-center" />
                    <p className="text-[10px] text-slate-400 text-center">📱 Point your camera at the VIN plate for instant accuracy</p>
                    <button onClick={() => typeDetails(false)} className="w-full text-center text-xs text-slate-500 underline underline-offset-2 py-2 cursor-pointer">
                      Don&apos;t have your VIN handy? Enter your car&apos;s details instead
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex items-center gap-3 min-w-0">
                        <Car className="text-slate-400 flex-shrink-0" size={20} />
                        {form.vin
                          ? <span className="font-mono text-sm tracking-wider text-slate-700 truncate">{form.vin}</span>
                          : <span className="text-sm text-slate-500">No VIN</span>}
                      </div>
                      <button onClick={changeVin} className="text-primary text-sm font-bold cursor-pointer flex-shrink-0">{form.vin ? 'Change' : 'Add VIN'}</button>
                    </div>
                    {form.vin ? (
                      <p className="text-slate-500 text-sm">{decoded ? "We looked up your VIN. Check these and fix anything that's wrong." : "Enter your car's details."}</p>
                    ) : (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                        A VIN gets you a more accurate offer. If you can find it, <button onClick={changeVin} className="font-bold underline underline-offset-2 cursor-pointer">add it here</button>. Otherwise, enter your car&apos;s details below.
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Year *</Label>
                        <select className="input-field h-12" value={form.year} onChange={e => { u('year', e.target.value); u('model', ''); }}>
                          <option value="">Select Year</option>
                          {withCurrent(YEARS, form.year).map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label>Make *</Label>
                        <select className="input-field h-12" value={form.make} onChange={e => { u('make', e.target.value); u('model', ''); }}>
                          <option value="">Select Make</option>
                          {withCurrent(MAKES, form.make).map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Model *</Label>
                        {modelsLoading ? (
                          <div className="input-field h-12 flex items-center text-slate-400 text-sm">Loading...</div>
                        ) : fetchedModels.length > 0 ? (
                          <select className="input-field h-12" value={form.model} onChange={e => u('model', e.target.value)}>
                            <option value="">Select Model</option>
                            {withCurrent(fetchedModels, form.model).map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                        ) : (
                          <input placeholder="e.g. Civic" className="input-field h-12" value={form.model} onChange={e => u('model', e.target.value)} />
                        )}
                      </div>
                      <div><Label>Trim</Label><input placeholder="e.g. EX" className="input-field h-12" value={form.trim} onChange={e => u('trim', e.target.value)} /></div>
                    </div>
                    <div><Label>Current Mileage *</Label><input inputMode="numeric" placeholder="e.g. 85,000" className="input-field h-14" value={form.mileage} onChange={e => u('mileage', e.target.value)} /></div>
                    <button onClick={next} disabled={!form.year || !form.make || !form.model || !parseDollars(form.mileage)} className="btn-primary w-full h-14 disabled:opacity-50">
                      Continue <ArrowRight size={18} />
                    </button>
                  </div>
                )}
              </motion.div>
            ) : step === 2 ? (
              <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <div>
                  <h3 className="text-lg font-black text-slate-900">Can we buy it?</h3>
                  <p className="text-slate-500 text-sm">These decide whether we can buy it and what it&apos;s worth to us.</p>
                </div>
                <div><Label>Do you have the title?</Label><OptionGrid options={TITLE_OPTIONS} value={form.title} onChange={v => u('title', v)} /></div>
                {form.title === TITLE_LOAN && (
                  <div><Label>About how much do you still owe? (optional)</Label><Money value={form.loanPayoff} onChange={v => u('loanPayoff', v)} placeholder="e.g. 4,000" /></div>
                )}
                <div><Label>Title status</Label><OptionGrid options={TITLE_STATUS_OPTIONS} value={form.titleStatus} onChange={v => u('titleStatus', v)} /></div>
                <div><Label>Do you have the keys?</Label><OptionGrid options={KEYS_OPTIONS} value={form.keys} onChange={v => u('keys', v)} /></div>
                <div><Label>Does it run and drive?</Label><OptionGrid options={RUNS_OPTIONS} value={form.runs} onChange={v => u('runs', v)} /></div>
                <div><Label>Any dashboard warning lights on? Pick all that apply.</Label><MultiOptionGrid options={WARNING_OPTIONS} value={form.warningLights} onChange={toggle('warningLights', WARNING_NONE)} /></div>
                {form.warningLights.includes(WARNING_OTHER) && (
                  <div><Label>Which other light?</Label><input placeholder="e.g. Transmission light" maxLength={100} className="input-field h-14" value={form.warningLightsOther} onChange={e => u('warningLightsOther', e.target.value)} /></div>
                )}
                <div><Label>Any major problems? Pick all that apply.</Label><MultiOptionGrid options={PROBLEM_OPTIONS} value={form.majorProblems} onChange={toggle('majorProblems', PROBLEM_NONE)} /></div>
                <div><Label>Is the car stock, or has it been modified?</Label><OptionGrid options={MOD_OPTIONS} value={form.modifications} onChange={v => u('modifications', v)} /></div>
                {form.modifications && form.modifications !== MOD_STOCK && (
                  <div><Label>What&apos;s been modified?</Label><textarea rows={2} maxLength={500} placeholder="e.g. aftermarket wheels, lowered, exhaust, tune" className="input-field resize-none p-4" value={form.modificationDetails} onChange={e => u('modificationDetails', e.target.value)} /></div>
                )}
                <div><Label>Anything else we should know about the car? (optional)</Label><textarea rows={3} maxLength={2000} className="input-field resize-none p-4" value={form.carNotes} onChange={e => u('carNotes', e.target.value)} /></div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={!step2Done} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 3 ? (
              <motion.div key="s3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Your situation</h3>
                <div><Label>Why are you selling? Pick all that apply.</Label><MultiOptionGrid options={REASON_OPTIONS} value={form.reasonForSelling} onChange={toggle('reasonForSelling')} /></div>
                <div>
                  <Label>{form.reasonForSelling.includes(REASON_OTHER) ? "What's the reason?" : 'Want to tell us more? (optional)'}</Label>
                  <textarea rows={2} maxLength={1000} className="input-field resize-none p-4" value={form.reasonDetail} onChange={e => u('reasonDetail', e.target.value)} />
                </div>
                <div><Label>How soon do you want to sell?</Label><OptionGrid options={TIMELINE_OPTIONS} value={form.sellTimeline} onChange={v => u('sellTimeline', v)} /></div>
                <div><Label>Have you had other offers?</Label><OptionGrid options={OFFERS_OPTIONS} value={form.otherOffers} onChange={v => u('otherOffers', v)} /></div>
                {form.otherOffers === 'Yes' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>From who?</Label><input placeholder="e.g. CarMax" maxLength={100} className="input-field h-14" value={form.otherOfferFrom} onChange={e => u('otherOfferFrom', e.target.value)} /></div>
                    <div><Label>How much?</Label><Money value={form.otherOfferAmount} onChange={v => u('otherOfferAmount', v)} /></div>
                  </div>
                )}
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={!step3Done} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 4 ? (
              <motion.div key="s4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Your price</h3>
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5">
                  <p className="font-black text-slate-900 mb-1">How we price</p>
                  <p className="text-slate-600 text-sm">We buy at wholesale, the price dealers pay, not the sticker price you see on a lot. If getting top dollar matters most, a private sale will get you more. If you want cash fast with no hassle, that&apos;s what we do.</p>
                </div>
                <div><Label>How much do you want for it?</Label><Money value={form.askingPrice} onChange={v => u('askingPrice', v)} placeholder="e.g. 3,000" /></div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={!asking || asking > MAX_PRICE} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 5 ? (
              <motion.div key="s5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Photos</h3>
                <p className="text-slate-500 text-sm">We need photos to make an offer. Include <strong>both the outside and the inside</strong>; if either is missing, expect a lower offer.</p>
                {[['Outside', EXTERIOR_SHOTS], ['Inside', INTERIOR_SHOTS]].map(([title, shots]) => (
                  <div key={title as string}>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">{title as string}</p>
                    <div className="flex flex-wrap gap-2">
                      {(shots as string[]).map(label => (
                        <span key={label} className="px-3 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{label}</span>
                      ))}
                    </div>
                  </div>
                ))}
                {photos.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {photos.map((p, i) => (
                      <div key={p.preview} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                        <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                        <button type="button" onClick={() => removePhoto(i)} aria-label={`Remove photo ${i + 1}`} className="absolute top-1 right-1 w-7 h-7 rounded-full bg-slate-900/70 text-white flex items-center justify-center cursor-pointer">
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={e => { addPhotos(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
                <button type="button" onClick={() => fileInput.current?.click()} disabled={preparing || photos.length >= MAX_TRADE_IN_PHOTOS} className="btn-outline w-full h-14 disabled:opacity-50">
                  <Camera size={18} /> {preparing ? 'Preparing photos…' : photos.length ? `Add more photos (${photos.length} of ${MAX_TRADE_IN_PHOTOS})` : 'Add photos'}
                </button>
                {photoNote && <p className="text-[11px] text-slate-400 italic">{photoNote}</p>}
                {!photos.length && (
                  <p className="text-sm text-slate-500 rounded-xl bg-slate-50 border border-slate-200 p-4">At the car now? Tap <strong>Add photos</strong> and use your camera. If not, go take them and come back. <strong>Your answers are saved on this device</strong>, so you&apos;ll pick up right here.</p>
                )}
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={preparing || !photos.length} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="s6" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Your Contact Info</h3>
                <div className="space-y-3">
                  <div className="relative"><User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} /><input required placeholder="Full Name" className="input-field pl-12 h-14" value={form.name} onChange={e => u('name', e.target.value)} /></div>
                  <div className="relative"><Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} /><input required type="tel" placeholder="Phone Number" className="input-field pl-12 h-14" value={form.phone} onChange={e => u('phone', e.target.value)} /></div>
                  <div className="relative"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} /><input type="email" placeholder="Email (Optional)" className="input-field pl-12 h-14" value={form.email} onChange={e => u('email', e.target.value)} /></div>
                  <ConsentCheckbox checked={form.consent} onChange={v => u('consent', v)} />
                  {/* Honeypot */}
                  <input name="company_url" value={form.company_url} onChange={e => u('company_url', e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', opacity: 0, pointerEvents: 'none' }} />
                </div>
                {retryNeeded && !submitting && failedPhotos.length > 0 && (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-5 space-y-3" role="alert">
                    <p className="font-bold text-red-800">{failedPhotos.length} photo{failedPhotos.length > 1 ? 's' : ''} didn&apos;t upload.</p>
                    <div className="flex flex-wrap gap-2">
                      {failedPhotos.map(p => (
                        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                        <img key={p.preview} src={p.preview} alt="Photo that didn't upload" className="w-14 h-14 rounded-lg object-cover ring-2 ring-red-500" />
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button onClick={retryPhotos} className="btn-primary flex-1 h-12"><RotateCcw size={16} /> Retry failed photos</button>
                      {failedPhotos.length < photos.length && (
                        <button onClick={sendWithout} className="btn-outline flex-1 h-12">Send with the ones that uploaded</button>
                      )}
                    </div>
                  </div>
                )}
                {submitError && <p className="text-red-500 text-sm flex items-center gap-1" role="alert"><AlertCircle size={16} /> {submitError}</p>}
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={handleSubmit} disabled={submitting || retryNeeded || !form.name || !form.phone || !form.consent} className="btn-primary flex-[2] h-14 disabled:opacity-50">
                    {uploadProgress || (submitting ? 'Submitting...' : 'Get My Quote')} <Send size={18} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
