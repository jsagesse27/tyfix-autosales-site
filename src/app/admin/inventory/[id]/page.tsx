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
  DOORS, FEATURED_LABELS, LISTING_STATUSES,
} from '@/lib/constants';
import { emptyVehicleForm, vehicleFormFrom, legacyLine, toVehiclePayload } from '@/lib/vehicle-payload';
import VinScannerButton from '@/components/admin/VinScannerButton';
import VinOverrideModal from '@/components/admin/VinOverrideModal';
import SheetLink from './SheetLink';
import PurchaseFields from '@/components/admin/PurchaseFields';
import SaleFields from '@/components/admin/SaleFields';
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
      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{label}{required && ' *'}</label>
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
    const sheet = await writeToIntakeSheet([String(params.id)]);
    setStatus(sheet.lines);
    setSaving(false);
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
    await loadVehicle();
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
        <button onClick={() => router.push('/admin/inventory')} className="flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm font-medium">
          <ArrowLeft size={16} /> Back to Inventory
        </button>
        <button onClick={() => handleSave()} disabled={saving} className="btn-admin">
          <Save size={16} /> {saving ? 'Saving...' : 'Save Vehicle'}
        </button>
      </div>

      {/* Basic Info */}
      <div className="admin-card">
        <h2 className="text-lg font-bold mb-4">Vehicle Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SelectField label="Year" value={form.year} onChange={(v) => u('year', v)} options={YEARS} required />
          <SelectField label="Make" value={form.make} onChange={(v) => u('make', v)} options={MAKES} required />
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Model *</label>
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
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Trim</label>
            <input className="input-field" value={form.trim} onChange={(e) => u('trim', e.target.value)} placeholder="LX" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Mileage *</label>
            <input className="input-field" type="number" value={form.mileage} onChange={(e) => u('mileage', parseInt(e.target.value) || 0)} />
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
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Engine</label>
            <input className="input-field" value={form.engine} onChange={(e) => u('engine', e.target.value)} placeholder="2.0L 4-Cyl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <SelectField label="Exterior Color" value={form.exterior_color} onChange={(v) => u('exterior_color', v)} options={['', ...EXTERIOR_COLORS].map(c => ({ value: c, label: c || '—' }))} />
          <SelectField label="Interior Color" value={form.interior_color} onChange={(v) => u('interior_color', v)} options={['', ...INTERIOR_COLORS].map(c => ({ value: c, label: c || '—' }))} />
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Stock #</label>
            <div className="input-field bg-gray-50 font-mono font-bold text-gray-700 select-all">
              {form.stock_number || '—'}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">VIN</label>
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
                className="bg-primary text-white px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-1 hover:bg-primary/90 disabled:opacity-50"
              >
                <Search size={14} /> {vinLoading ? '...' : 'Lookup'}
              </button>
            </div>
            {vinError && <p className="text-red-500 text-xs mt-1">{vinError}</p>}
            {vinSuccess && <p className="text-green-600 text-xs mt-1 font-bold">{vinSuccess}</p>}
          </div>
        </div>
      </div>

      {/* Pricing */}
      <div className="admin-card">
        <h2 className="text-lg font-bold mb-4">Pricing</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Price *</label>
            <input className="input-field" type="number" value={form.price} onChange={(e) => u('price', parseInt(e.target.value) || 0)} />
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
          <p className="mt-4 text-xs text-gray-400">Recorded earlier, kept as is: {legacy}</p>
        )}
      </PurchaseFields>

      {form.listing_status === 'sold' && <SaleFields form={form} onChange={u} />}

      {/* Status & Labels */}
      <div className="admin-card">
        <h2 className="text-lg font-bold mb-4">Status & Labels</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SelectField
            label="Listing Status"
            value={form.listing_status}
            onChange={(v) => u('listing_status', v)}
            options={LISTING_STATUSES.map(s => ({ value: s.value, label: s.label }))}
          />
          <SelectField
            label="Featured Label"
            value={form.featured_label}
            onChange={(v) => u('featured_label', v)}
            options={FEATURED_LABELS.map(l => ({ value: l, label: l || 'None' }))}
          />
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Inspection</label>
            <select className="input-field" value={form.inspection_status || ''} onChange={(e) => u('inspection_status', e.target.value || null)}>
              <option value="">Not Set</option>
              <option value="pass">Pass ✅</option>
              <option value="fail">Fail ❌</option>
            </select>
          </div>
        </div>
        <div className="mt-4">
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Vehicle History Report URL</label>
          <input className="input-field" value={form.history_report_url} onChange={(e) => u('history_report_url', e.target.value)} placeholder="https://..." />
        </div>
        <div className="mt-4">
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Condition Notes</label>
          <textarea className="input-field resize-none" rows={3} value={form.condition_notes} onChange={(e) => u('condition_notes', e.target.value)} placeholder="Describe the vehicle condition..." />
        </div>
      </div>

      {/* Photos */}
      <div className="admin-card">
        <h2 className="text-lg font-bold mb-4">Photos ({photos.length})</h2>
        <p className="text-xs text-gray-400 mb-4">First photo is the hero/thumbnail image. Drag and drop to reorder.</p>
        <label 
          onDragOver={handleDragOver}
          onDrop={handleDropFiles}
          className={`flex items-center justify-center gap-2 p-6 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors mb-4 ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <Upload size={20} className="text-gray-400" />
          <span className="text-sm text-gray-500 font-medium">{uploading ? 'Uploading...' : 'Click or drop photos here to upload'}</span>
          <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} />
        </label>

        {/* What the intake sheet did on the last save. Never silent: a sheet
            write that reports nothing looks exactly like one that worked. */}
        <Notices lines={status} className="rounded border border-gray-200 p-3" />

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
                className={`relative group rounded-lg overflow-hidden border cursor-move transition-transform ${
                  touchDragIndex === i ? 'border-primary scale-105 shadow-lg z-10' : 'border-gray-200'
                }`}
              >
                <img src={getOptimizedImageUrl(photo.public_url)} alt={`Photo ${i + 1}`} className="w-full h-28 object-cover pointer-events-none" />
                {i === 0 && <span className="absolute top-1 left-1 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full">HERO</span>}
                <button type="button" onClick={(e) => { e.preventDefault(); deletePhoto(photo); }} className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                  <X size={12} />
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
