'use client';
import ConsentCheckbox from '@/components/public/ConsentCheckbox';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Car, ArrowRight, ArrowLeft, CheckCircle2, User, Phone, Mail, Send, Camera, AlertCircle, X } from 'lucide-react';
import { decodeSingleVin } from '@/lib/vpic';
import { MAKES } from '@/lib/constants';
import VinScannerButton from '@/components/admin/VinScannerButton';
import { createClient } from '@/lib/supabase/client';
import { COMPRESSION, MAX_TRADE_IN_PHOTOS, SUGGESTED_SHOTS, TRADE_IN_PHOTO_BUCKET } from '@/lib/trade-in-photos';

const EXTERIOR_LOOK = ['Excellent — like new', 'Good — minor wear', 'Fair — noticeable wear', 'Needs work'];
const DENTS = ['None', 'Minor (1-2 small)', 'Moderate (several)', 'Significant'];
const WINDSHIELD = ['Perfect', 'Small chip(s)', 'Crack(s)'];
const TIRES = ['Great shape', 'Getting worn', 'Need replacing soon'];
const RUST = ['None', 'Surface rust only', 'Structural rust'];
const INTERIOR = ['Like new', 'Normal wear', 'Some stains or tears', 'Needs attention'];
const ODORS = ['None', 'Mild', 'Noticeable (smoke, pets, etc.)'];
const WARNINGS = ['None — all clear', 'Check Engine light', 'Multiple lights on', 'Not sure'];
const FEATURES = ['All working perfectly', '1-2 things need fixing', 'Several issues'];
const OIL_CHANGE = ['Within 3 months', '3-6 months ago', 'Over 6 months ago', 'Not sure'];
const ACCIDENTS = ['Never — clean history', 'Minor fender bender', 'Moderate accident', 'Major accident'];

function OptionGrid({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {options.map(opt => (
        <button key={opt} type="button" onClick={() => onChange(opt)} className={`text-left px-4 py-3 rounded-xl border text-sm transition-all cursor-pointer ${value === opt ? 'border-primary bg-primary/5 text-primary font-bold' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}>
          {opt}
        </button>
      ))}
    </div>
  );
}

export default function TradeInCalculator() {
  const [step, setStep] = useState(1);
  const [vinMode, setVinMode] = useState(true);
  const [vinInput, setVinInput] = useState('');
  const [vinLoading, setVinLoading] = useState(false);
  const [vinError, setVinError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    vin: '', year: '', make: '', model: '', trim: '', engine: '', mileage: '', exteriorColor: '',
    body_type: '', transmission: '', fuel_type: '', drivetrain: '', cylinders: '', doors: '',
    isOriginalOwner: '', ownershipDuration: '',
    exteriorLook: '', dentsScratches: '', windshield: '', tireCondition: '', rust: '',
    interiorCondition: '', odors: '', warningLights: '', workingFeatures: '', lastOilChange: '', accidentHistory: '',
    name: '', phone: '', email: '', notes: '', company_url: '', consent: false,
  });

  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const [failedUploads, setFailedUploads] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  // Free the preview images when the form goes away.
  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.preview)), []);

  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  const u = useCallback((k: string, v: string | boolean) => setForm(p => ({ ...p, [k]: v })), []);
  const totalSteps = 6;
  const next = () => setStep(s => Math.min(s + 1, totalSteps));
  const prev = () => setStep(s => Math.max(s - 1, 1));

  useEffect(() => {
    if (!vinMode && form.year && form.make) {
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
  }, [vinMode, form.year, form.make]);

  const decodeVin = async () => {
    if (vinInput.length < 11) { setVinError('Please enter a valid VIN (at least 11 characters)'); return; }
    setVinLoading(true); setVinError('');
    try {
      const result = await decodeSingleVin(vinInput);
      if (!result.error) {
        setForm(p => ({ 
          ...p, vin: vinInput, year: result.year, make: result.make, model: result.model, 
          trim: result.trim, engine: result.engine, body_type: result.body_type, 
          transmission: result.transmission, fuel_type: result.fuel_type, 
          drivetrain: result.drivetrain, cylinders: result.cylinders, doors: result.doors 
        }));
        next();
      } else { setVinError('Could not decode this VIN. Please check and try again, or enter info manually.'); }
    } catch { setVinError('Network error. Please try again or enter info manually.'); }
    finally { setVinLoading(false); }
  };

  // Takes a copied array: the input's FileList is live and empties when the
  // input is reset for the next pick.
  // Each photo is shrunk to a JPEG as it's picked, one at a time, so the
  // upload at submit is small and the bucket's JPEG-only rule always holds.
  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setPreparing(true); setPhotoNote('');
    const imageCompression = (await import('browser-image-compression')).default;
    const added: { file: File; preview: string }[] = [];
    let unreadable = 0;
    let overLimit = false;
    for (const file of files) {
      if (photos.length + added.length >= MAX_TRADE_IN_PHOTOS) { overLimit = true; break; }
      try {
        const compressed = await imageCompression(file, COMPRESSION);
        added.push({ file: compressed, preview: URL.createObjectURL(compressed) });
      } catch { unreadable++; }
    }
    setPhotos(p => [...p, ...added]);
    if (overLimit) setPhotoNote(`You can add up to ${MAX_TRADE_IN_PHOTOS} photos.`);
    else if (unreadable) setPhotoNote(`${unreadable} photo${unreadable > 1 ? 's' : ''} couldn't be read. Try a JPEG or a screenshot.`);
    setPreparing(false);
  };

  const removePhoto = (i: number) => {
    setPhotos(p => { URL.revokeObjectURL(p[i].preview); return p.filter((_, j) => j !== i); });
    setPhotoNote('');
  };

  // Uploads straight to storage with server-issued tokens. A photo that
  // fails never blocks the quote; the success screen says how many.
  const uploadPhotos = async (): Promise<string | undefined> => {
    if (!photos.length) return undefined;
    setUploadProgress('Uploading photos…');
    let failed = photos.length;
    let submissionId: string | undefined;
    try {
      const res = await fetch('/api/trade-in/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: photos.length }) });
      if (res.ok) {
        const issued: { submissionId: string; uploads: { path: string; token: string }[] } = await res.json();
        const storage = createClient().storage.from(TRADE_IN_PHOTO_BUCKET);
        let done = 0;
        failed = 0;
        for (let i = 0; i < photos.length; i += 2) {
          await Promise.all(photos.slice(i, i + 2).map(async (p, k) => {
            const { path, token } = issued.uploads[i + k];
            const { error } = await storage.uploadToSignedUrl(path, token, p.file, { contentType: 'image/jpeg' });
            if (error) failed++;
            setUploadProgress(`Uploading photo ${++done} of ${photos.length}…`);
          }));
        }
        if (failed < photos.length) submissionId = issued.submissionId;
      }
    } catch { /* counted as failed below */ }
    setFailedUploads(failed);
    setUploadProgress('');
    return submissionId;
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const photoSubmissionId = await uploadPhotos();
      const res = await fetch('/api/trade-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, photoSubmissionId }) });
      if (!res.ok) throw new Error();
      setSubmitted(true);
    } catch { alert('Failed to submit. Please call us directly.'); }
    finally { setSubmitting(false); setUploadProgress(''); }
  };

  const Label = ({ children }: { children: React.ReactNode }) => <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">{children}</label>;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-8 py-6 text-white">
          <h2 className="text-2xl font-black">Get Your Instant Quote</h2>
          <p className="text-slate-400 text-sm mt-1">Step {step} of {totalSteps}</p>
          <div className="mt-4 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div className="h-full bg-primary rounded-full" animate={{ width: `${(step / totalSteps) * 100}%` }} transition={{ duration: 0.5 }} />
          </div>
        </div>

        <div className="p-8">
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
                  <p className="text-slate-500 text-sm">VIN gives us the most accurate information for the best quote.</p>
                </div>
                <div className="flex gap-2 mb-4">
                  <button onClick={() => setVinMode(true)} className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${vinMode ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600'}`}>Enter VIN (Recommended)</button>
                  <button onClick={() => setVinMode(false)} className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${!vinMode ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600'}`}>Enter Manually</button>
                </div>

                {vinMode ? (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                      <input
                        placeholder="Enter your 17-character VIN"
                        className="input-field pl-12 h-14 font-mono uppercase tracking-wider"
                        maxLength={17}
                        value={vinInput}
                        onChange={e => { setVinInput(e.target.value.toUpperCase()); setVinError(''); }}
                      />
                    </div>
                    {vinError && <p className="text-red-500 text-xs flex items-center gap-1"><AlertCircle size={14} /> {vinError}</p>}
                    <p className="text-[11px] text-slate-400 italic">Find your VIN on the driver's side dashboard (visible through windshield) or inside the driver's door jamb.</p>
                    <button onClick={decodeVin} disabled={vinLoading || vinInput.length < 11} className="btn-primary w-full h-14 disabled:opacity-50">
                      {vinLoading ? 'Decoding...' : 'Decode VIN'} <ArrowRight size={18} />
                    </button>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 border-t border-slate-200" />
                      <span className="text-xs text-slate-400 font-bold uppercase">or scan it</span>
                      <div className="flex-1 border-t border-slate-200" />
                    </div>
                    <VinScannerButton
                      onScan={(vin) => {
                        setVinInput(vin);
                        // Auto-decode after scan
                        setTimeout(async () => {
                          setVinLoading(true); setVinError('');
                          try {
                            const result = await decodeSingleVin(vin);
                            if (!result.error) {
                              setForm(p => ({ 
                                ...p, vin, year: result.year, make: result.make, model: result.model, 
                                trim: result.trim, engine: result.engine, body_type: result.body_type, 
                                transmission: result.transmission, fuel_type: result.fuel_type, 
                                drivetrain: result.drivetrain, cylinders: result.cylinders, doors: result.doors 
                              }));
                              next();
                            } else { setVinError('Could not decode scanned VIN. Try again or enter manually.'); }
                          } catch { setVinError('Network error. Please try again.'); }
                          finally { setVinLoading(false); }
                        }, 100);
                      }}
                      variant="public"
                      className="w-full justify-center"
                    />
                    <p className="text-[10px] text-slate-400 text-center">📱 Point your camera at the VIN plate for instant accuracy</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Year *</Label>
                        <select className="input-field h-12" value={form.year} onChange={e => { u('year', e.target.value); u('model', ''); }}>
                          <option value="">Select Year</option>
                          {Array.from({ length: 30 }, (_, i) => String(2026 - i)).map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label>Make *</Label>
                        <select className="input-field h-12" value={form.make} onChange={e => { u('make', e.target.value); u('model', ''); }}>
                          <option value="">Select Make</option>
                          {MAKES.map(m => <option key={m} value={m}>{m}</option>)}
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
                            {fetchedModels.map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                        ) : (
                          <input placeholder="e.g. Civic" className="input-field h-12" value={form.model} onChange={e => u('model', e.target.value)} />
                        )}
                      </div>
                      <div><Label>Trim</Label><input placeholder="e.g. EX" className="input-field h-12" value={form.trim} onChange={e => u('trim', e.target.value)} /></div>
                    </div>
                    <button onClick={next} disabled={!form.year || !form.make || !form.model} className="btn-primary w-full h-14 disabled:opacity-50">
                      Continue <ArrowRight size={18} />
                    </button>
                  </div>
                )}
              </motion.div>
            ) : step === 2 ? (
              <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                {form.vin && (
                  <div className="p-4 rounded-xl bg-green-50 border border-green-200 flex items-start gap-3">
                    <Car className="text-green-600 flex-shrink-0 mt-0.5" size={20} />
                    <div>
                      <p className="font-bold text-green-800">{form.year} {form.make} {form.model} {form.trim}</p>
                      {form.engine && <p className="text-green-600 text-sm">{form.engine}</p>}
                      <p className="text-green-500 text-xs mt-1">VIN: {form.vin}</p>
                    </div>
                  </div>
                )}
                <div><Label>Current Mileage *</Label><input type="number" placeholder="e.g. 85,000" className="input-field h-14" value={form.mileage} onChange={e => u('mileage', e.target.value)} /></div>
                <div><Label>Exterior Color</Label><input placeholder="e.g. Silver" className="input-field h-14" value={form.exteriorColor} onChange={e => u('exteriorColor', e.target.value)} /></div>
                <div><Label>Are you the original owner?</Label>
                  <div className="flex gap-3">
                    {['Yes', 'No'].map(v => <button key={v} onClick={() => u('isOriginalOwner', v)} className={`flex-1 py-3 rounded-xl border text-sm font-bold cursor-pointer transition-all ${form.isOriginalOwner === v ? 'border-primary bg-primary/5 text-primary' : 'border-slate-200 text-slate-600'}`}>{v}</button>)}
                  </div>
                </div>
                <div><Label>How long have you owned it?</Label>
                  <OptionGrid options={['Less than 1 year', '1-3 years', '3-5 years', '5+ years']} value={form.ownershipDuration} onChange={v => u('ownershipDuration', v)} />
                </div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={!form.mileage} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 3 ? (
              <motion.div key="s3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Exterior Condition</h3>
                <div><Label>How does your car look from 10 feet away?</Label><OptionGrid options={EXTERIOR_LOOK} value={form.exteriorLook} onChange={v => u('exteriorLook', v)} /></div>
                <div><Label>Any dents, scratches, or paint issues?</Label><OptionGrid options={DENTS} value={form.dentsScratches} onChange={v => u('dentsScratches', v)} /></div>
                <div><Label>Windshield condition?</Label><OptionGrid options={WINDSHIELD} value={form.windshield} onChange={v => u('windshield', v)} /></div>
                <div><Label>Tire condition?</Label><OptionGrid options={TIRES} value={form.tireCondition} onChange={v => u('tireCondition', v)} /></div>
                <div><Label>Any rust?</Label><OptionGrid options={RUST} value={form.rust} onChange={v => u('rust', v)} /></div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} className="btn-primary flex-[2] h-14">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 4 ? (
              <motion.div key="s4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Interior & Mechanical</h3>
                <div><Label>How's the interior?</Label><OptionGrid options={INTERIOR} value={form.interiorCondition} onChange={v => u('interiorCondition', v)} /></div>
                <div><Label>Any odors? (Be honest — it won't hurt your quote)</Label><OptionGrid options={ODORS} value={form.odors} onChange={v => u('odors', v)} /></div>
                <div><Label>Dashboard warning lights on?</Label><OptionGrid options={WARNINGS} value={form.warningLights} onChange={v => u('warningLights', v)} /></div>
                <div><Label>All features working? (AC, windows, locks, radio)</Label><OptionGrid options={FEATURES} value={form.workingFeatures} onChange={v => u('workingFeatures', v)} /></div>
                <div><Label>When was the last oil change?</Label><OptionGrid options={OIL_CHANGE} value={form.lastOilChange} onChange={v => u('lastOilChange', v)} /></div>
                <div><Label>Has this vehicle been in any accidents?</Label><OptionGrid options={ACCIDENTS} value={form.accidentHistory} onChange={v => u('accidentHistory', v)} /></div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} className="btn-primary flex-[2] h-14">Continue <ArrowRight size={18} /></button>
                </div>
              </motion.div>
            ) : step === 5 ? (
              <motion.div key="s5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <h3 className="text-lg font-black text-slate-900">Photos</h3>
                <p className="text-slate-500 text-sm">Clear photos help us give you a more accurate quote. This step is optional but highly recommended.</p>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Good shots to include</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_SHOTS.map(label => (
                      <span key={label} className="px-3 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{label}</span>
                    ))}
                  </div>
                </div>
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
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={next} disabled={preparing} className="btn-primary flex-[2] h-14 disabled:opacity-50">Continue <ArrowRight size={18} /></button>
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
                <div><Label>Anything else we should know?</Label><textarea rows={2} placeholder="Additional notes about your vehicle..." className="input-field resize-none p-4" value={form.notes} onChange={e => u('notes', e.target.value)} /></div>
                <div className="flex gap-4 pt-2">
                  <button onClick={prev} className="btn-outline flex-1 h-14"><ArrowLeft size={18} /> Back</button>
                  <button onClick={handleSubmit} disabled={submitting || !form.name || !form.phone || !form.consent} className="btn-primary flex-[2] h-14 disabled:opacity-50">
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
