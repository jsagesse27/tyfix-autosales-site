'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Save, ArrowLeft, Upload, X, Search } from 'lucide-react';
import type { Vehicle, VehiclePhoto } from '@/lib/types';
import { clearCacheByKey } from '../../actions';
import { getOptimizedImageUrl } from '@/lib/utils';
import {
  YEARS, MAKES, BODY_TYPES, TRANSMISSIONS, FUEL_TYPES,
  DRIVETRAINS, CYLINDERS, EXTERIOR_COLORS, INTERIOR_COLORS,
  DOORS, LISTING_STATUSES,
} from '@/lib/constants';
import { nyDateKey } from '@/lib/ny-time';
import { emptyVehicleForm, vehicleFormFrom, legacyLine, toVehiclePayload } from '@/lib/vehicle-payload';
import VinScannerButton from '@/components/admin/VinScannerButton';
import VinOverrideModal from '@/components/admin/VinOverrideModal';
import SheetLink from './SheetLink';
import PurchaseFields from '@/components/admin/PurchaseFields';
import SaleFields from '@/components/admin/SaleFields';
import PriceHistoryCard from '@/components/admin/PriceHistoryCard';
import { uploadVehiclePhoto, writeToIntakeSheet } from '../vehicle-io';
import { useVinLookup } from '../useVinLookup';
import Notices, { type Notice } from '@/components/admin/Notices';

// Reusable dropdown component
function SelectField({ label, value, onChange, options, required }: {
  label: string; value: string; onChange: (v: string) => void;
  options: string[] | { value: string; label: string }[]; required?: boolean;
}) {
  const opts = typeof options[0] === 'string'
    ? (options as string[]).map((o) => ({ value: o, label: o }))
    : (options as { value: string; label: string }[]);
  return (
    <div>
      <label className="lot-label mb-1 block">{label}{required && ' *'}</label>
      <select className="input-field" value={value} onChange={(e) => onChange(e.target.value)}>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** The edit page: one car's full listing. Buy is `inventory/new`, Batch Add is `inventory/batch`. */
export default function EditVehiclePage() {
  const router = useRouter();
  const params = useParams();
  const supabase = createClient();

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState<VehiclePhoto[]>([]);

  const [form, setForm] = useState(emptyVehicleForm);
  /** Old purchase-card values on this car, shown read-only. Kept out of `form` so `...form` cannot carry them. */
  const [legacy, setLegacy] = useState('');
  /** What the last save or upload did. Stays until the next one. */
  const [status, setStatus] = useState<Notice[]>([]);
  const [historyKey, setHistoryKey] = useState(0); // a save can add a price change

  const { vinLoading, vinError, vinSuccess, lookup, overrideData, applyOverride, cancelOverride } =
    useVinLookup(form, setForm, { askBeforeReplacing: true });

  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  
  useEffect(() => {
    if (form.year && form.make) {
      const fetchModels = async () => {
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
        }
      };
      const debounce = setTimeout(fetchModels, 300);
      return () => clearTimeout(debounce);
    } else {
      setFetchedModels([]);
    }
  }, [form.year, form.make]);

  useEffect(() => {
    loadVehicle();
  }, [params.id]);

  const loadVehicle = async () => {
    const { data } = await supabase.from('vehicles').select('*, photos:vehicle_photos(*)').eq('id', params.id).single();
    if (data) {
      const v = data as Vehicle;
      setForm(vehicleFormFrom(v));
      setLegacy(legacyLine(v));
      setPhotos(v.photos?.sort((a, b) => a.sort_order - b.sort_order) || []);
    }
  };

  /** Save the car, then update its row on the intake sheet. The sheet never blocks the vehicle record; the status line is the report. */
  const handleSave = async () => {
    setSaving(true);
    setStatus([]);
    const { error } = await supabase.from('vehicles').update(toVehiclePayload(form, new Date())).eq('id', params.id);
    if (error) {
      setStatus([{ tone: 'fail', text: `Not saved: ${error.message}` }]);
      setSaving(false);
      return;
    }
    await clearCacheByKey('vehicles');
    setHistoryKey((k) => k + 1);
    const sheet = await writeToIntakeSheet([String(params.id)]);
    setStatus(sheet.lines);
    setSaving(false);
    // Stay put when the sheet write failed: leaving would hide the only message saying Ty's sheet is behind.
    if (sheet.ok) {
      router.push('/admin/inventory');
      router.refresh();
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    setUploading(true);
    setStatus([]);
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      if (!(await uploadVehiclePhoto(supabase, String(params.id), files[i], photos.length + i))) failed++;
    }
    if (failed) setStatus([{ tone: 'warn', text: `${failed} of ${files.length} photos did not upload. The car is saved; try adding them again.` }]);
    // Refresh the photos only. Reloading the whole car reset the form to what was last saved,
    // so details typed before adding photos were gone by the time Save was pressed.
    const { data } = await supabase.from('vehicle_photos').select('*').eq('vehicle_id', params.id).order('sort_order');
    if (data) setPhotos(data as VehiclePhoto[]);
    setUploading(false);
  };

  const deletePhoto = async (photo: VehiclePhoto) => {
    await supabase.storage.from('vehicle-photos').remove([photo.storage_path]);
    await supabase.from('vehicle_photos').delete().eq('id', photo.id);
    setPhotos(photos.filter((p) => p.id !== photo.id));
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDropReorder = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
    if (isNaN(sourceIndex) || sourceIndex === targetIndex) return;

    const newPhotos = [...photos];
    const [moved] = newPhotos.splice(sourceIndex, 1);
    newPhotos.splice(targetIndex, 0, moved);

    setPhotos(newPhotos);
    
    // update sort_order in background
    for (let i = 0; i < newPhotos.length; i++) {
       await supabase.from('vehicle_photos').update({ sort_order: i }).eq('id', newPhotos[i].id);
    }
  };

  // Touch drag-and-drop state
  const [touchDragIndex, setTouchDragIndex] = useState<number | null>(null);
  const touchDragTimeout = React.useRef<NodeJS.Timeout | null>(null);

  const handleTouchStart = (index: number) => (e: React.TouchEvent) => {
    touchDragTimeout.current = setTimeout(() => {
      setTouchDragIndex(index);
    }, 300);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchDragIndex === null) return;
    e.preventDefault();
  };

  const handleTouchEnd = (targetIndex: number) => (e: React.TouchEvent) => {
    if (touchDragTimeout.current) clearTimeout(touchDragTimeout.current);
    if (touchDragIndex === null || touchDragIndex === targetIndex) {
      setTouchDragIndex(null);
      return;
    }
    // Perform same reorder as mouse drag
    const sourceIndex = touchDragIndex;
    setTouchDragIndex(null);
    const newPhotos = [...photos];
    const [moved] = newPhotos.splice(sourceIndex, 1);
    newPhotos.splice(targetIndex, 0, moved);
    setPhotos(newPhotos);
    // Persist sort order
    Promise.all(newPhotos.map((p, i) => supabase.from('vehicle_photos').update({ sort_order: i }).eq('id', p.id)));
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const fakeEvent = { target: { files: e.dataTransfer.files } } as any;
      handlePhotoUpload(fakeEvent);
    }
  };

  const u = (field: string, value: string | number | boolean | null) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button onClick={() => router.push('/admin/inventory')} className="flex min-h-11 items-center gap-2 text-sm font-bold text-lot-muted hover:text-lot-ink">
          <ArrowLeft size={16} /> Back to Cars
        </button>
        <button onClick={() => handleSave()} disabled={saving} className="btn-admin">
          <Save size={16} /> {saving ? 'Saving...' : 'Save Vehicle'}
        </button>
      </div>

      {/* Basic Info */}
      <div className="admin-card">
        <h2 className="mb-4 text-[15px] font-bold">Vehicle Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SelectField label="Year" value={form.year} onChange={(v) => u('year', v)} options={YEARS} required />
          <SelectField label="Make" value={form.make} onChange={(v) => u('make', v)} options={MAKES} required />
          <div>
            <label className="lot-label mb-1 block">Model *</label>
            <input 
              list="admin-model-list"
              className="input-field" 
              value={form.model} 
              onChange={(e) => u('model', e.target.value)} 
              placeholder="Civic" 
              required 
            />
            {fetchedModels.length > 0 && (
              <datalist id="admin-model-list">
                {fetchedModels.map(m => <option key={m} value={m} />)}
              </datalist>
            )}
          </div>
          <div>
            <label className="lot-label mb-1 block">Trim</label>
            <input className="input-field" value={form.trim} onChange={(e) => u('trim', e.target.value)} placeholder="LX" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <div>
            <label className="lot-label mb-1 block">Mileage *</label>
            <input className="input-field tabular" type="number" value={form.mileage} onChange={(e) => u('mileage', parseInt(e.target.value) || 0)} />
          </div>
          <SelectField label="Body Type" value={form.body_type} onChange={(v) => u('body_type', v)} options={BODY_TYPES} />
          <SelectField label="Transmission" value={form.transmission} onChange={(v) => u('transmission', v)} options={TRANSMISSIONS} />
          <SelectField label="Fuel Type" value={form.fuel_type} onChange={(v) => u('fuel_type', v)} options={FUEL_TYPES} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <SelectField label="Drivetrain" value={form.drivetrain} onChange={(v) => u('drivetrain', v)} options={DRIVETRAINS} />
          <SelectField label="Cylinders" value={form.cylinders} onChange={(v) => u('cylinders', v)} options={['', ...CYLINDERS].map(c => ({ value: c, label: c || 'Not Set' }))} />
          <SelectField label="Doors" value={String(form.doors)} onChange={(v) => u('doors', parseInt(v))} options={DOORS.map(d => ({ value: String(d), label: String(d) }))} />
          <div>
            <label className="lot-label mb-1 block">Engine</label>
            <input className="input-field" value={form.engine} onChange={(e) => u('engine', e.target.value)} placeholder="2.0L 4-Cyl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <SelectField label="Exterior Color" value={form.exterior_color} onChange={(v) => u('exterior_color', v)} options={['', ...EXTERIOR_COLORS].map(c => ({ value: c, label: c || '—' }))} />
          <SelectField label="Interior Color" value={form.interior_color} onChange={(v) => u('interior_color', v)} options={['', ...INTERIOR_COLORS].map(c => ({ value: c, label: c || '—' }))} />
          <div>
            <label className="lot-label mb-1 block">Stock #</label>
            <div className="input-field select-all bg-lot-ground font-bold tabular text-lot-ink">
              {form.stock_number || '—'}
            </div>
          </div>
          <div>
            <label className="lot-label mb-1 block">VIN</label>
            <div className="flex gap-2">
              <input className="input-field flex-1 uppercase" value={form.vin} onChange={(e) => u('vin', e.target.value.toUpperCase())} placeholder="1HGBH41JXMN109186" maxLength={17} />
              <VinScannerButton
                onScan={(vin) => { u('vin', vin); lookup(vin); }}
                variant="admin"
                compact
              />
              <button 
                type="button" 
                onClick={() => lookup(form.vin)} 
                disabled={vinLoading || !form.vin} 
                className="btn-admin !px-3 disabled:opacity-50"
              >
                <Search size={14} /> {vinLoading ? 'Looking up…' : 'Lookup'}
              </button>
            </div>
            {vinError && <p role="alert" className="mt-1 text-xs font-bold text-light-red">{vinError}</p>}
            {vinSuccess && <Notices lines={[{ tone: 'ok', text: vinSuccess }]} className="mt-1 [&_ul]:!text-xs" />}
          </div>
        </div>
      </div>

      {/* Pricing */}
      <div className="admin-card">
        <h2 className="mb-4 text-[15px] font-bold">Pricing</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="lot-label mb-1 block">Price *</label>
            <input className="input-field tabular" type="number" value={form.price} onChange={(e) => u('price', parseInt(e.target.value) || 0)} />
          </div>
        </div>
      </div>

      <PurchaseFields
        form={form}
        onChange={u}
        title="Acquisition"
        hint="Fill in what you know. Saving writes these to the intake sheet."
      >
        {legacy && (
          <p className="mt-4 text-xs text-lot-muted">Recorded earlier, kept as is: {legacy}</p>
        )}
      </PurchaseFields>

      {form.listing_status === 'sold' && <SaleFields form={form} onChange={u} />}

      <PriceHistoryCard key={historyKey} vehicleId={String(params.id)} />

      {/* Status */}
      <div className="admin-card">
        <h2 className="mb-1 text-[15px] font-bold">Status</h2>
        <p className="mb-4 text-xs text-lot-muted">Labels like Just Arrived, Price Reduced, Best Deal, Low Miles and Featured are set automatically on the site.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SelectField
            label="Listing Status"
            value={form.listing_status}
            onChange={(v) => {
              u('listing_status', v);
              // Entering repair starts today unless changed below; leaving it clears the start.
              u('repair_since', v === 'in_repair' ? form.repair_since || nyDateKey(new Date()) : '');
            }}
            options={LISTING_STATUSES.map(s => ({ value: s.value, label: s.label }))}
          />
          {form.listing_status === 'in_repair' && (
            <div>
              <label className="lot-label mb-1 block">In repair since</label>
              <input
                type="date"
                className="input-field"
                value={form.repair_since}
                max={nyDateKey(new Date())}
                onChange={(e) => u('repair_since', e.target.value)}
              />
              <p className="mt-1 text-xs text-lot-muted">These days don&apos;t count toward days on the lot.</p>
            </div>
          )}
        </div>
        <div className="mt-4">
          <label className="lot-label mb-1 block">Condition Notes</label>
          <textarea className="input-field resize-none" rows={3} value={form.condition_notes} onChange={(e) => u('condition_notes', e.target.value)} placeholder="Describe the vehicle condition..." />
        </div>
      </div>

      {/* Photos */}
      <div className="admin-card">
        <h2 className="mb-4 text-[15px] font-bold">Photos ({photos.length})</h2>
        <p className="mb-4 text-xs text-lot-muted">First photo is the hero/thumbnail image. Drag and drop to reorder.</p>
        <label 
          onDragOver={handleDragOver}
          onDrop={handleDropFiles}
          className={`mb-4 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-dashed border-lot-hair p-6 transition-colors hover:border-lot-ink hover:bg-lot-ground ${uploading ? 'pointer-events-none opacity-50' : ''}`}
        >
          <Upload size={20} className="text-lot-muted" />
          <span className="text-sm font-medium text-lot-muted">{uploading ? 'Uploading...' : 'Click or drop photos here to upload'}</span>
          <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} />
        </label>

        {/* What the intake sheet did on the last save. Never silent: a sheet
            write that reports nothing looks exactly like one that worked. */}
        <Notices lines={status} className="mb-4 rounded-[6px] border border-lot-hair p-3" />

        {/* Intake-sheet link. The fallback for a car that entered outside this
            flow — anything added here writes its own row. */}
        <SheetLink stockNumber={form.stock_number} />

        {photos.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {photos.map((photo, i) => (
              <div 
                key={photo.id} 
                draggable 
                onDragStart={(e) => handleDragStart(e, i)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDropReorder(e, i)}
                onTouchStart={handleTouchStart(i)}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd(i)}
                className={`relative cursor-move overflow-hidden rounded-[6px] border transition-transform ${
                  touchDragIndex === i ? 'z-10 scale-105 border-lot-ink shadow-[0_6px_16px_rgba(0,0,0,0.25)]' : 'border-lot-hair'
                }`}
              >
                <img src={getOptimizedImageUrl(photo.public_url)} alt={`Photo ${i + 1}`} className="w-full h-28 object-cover pointer-events-none" />
                {i === 0 && <span className="absolute left-1 top-1 rounded-full bg-lot-band px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] text-white">HERO</span>}
                <button type="button" aria-label={`Delete photo ${i + 1}`} onClick={(e) => { e.preventDefault(); deletePhoto(photo); }} className="absolute right-0 top-0 z-10 flex h-11 w-11 items-center justify-center">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-lot-band text-white"><X size={14} /></span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex justify-end gap-3">
        <button onClick={() => router.push('/admin/inventory')} className="btn-admin-outline">Cancel</button>
        <button onClick={() => handleSave()} disabled={saving} className="btn-admin">
          <Save size={16} /> {saving ? 'Saving...' : 'Save Vehicle'}
        </button>
      </div>

      {/* VIN Override Modal */}
      {overrideData && (
        <VinOverrideModal
          decoded={overrideData}
          currentValues={form}
          onApply={applyOverride}
          onCancel={cancelOverride}
        />
      )}
    </div>
  );
}
