'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Save, ArrowLeft, Upload, X, Plus, Trash2, ImagePlus, Search, Camera } from 'lucide-react';
import type { Vehicle, VehiclePhoto } from '@/lib/types';
import { clearCacheByKey } from '../../actions';
import { getOptimizedImageUrl } from '@/lib/utils';
import {
  YEARS, MAKES, BODY_TYPES, TRANSMISSIONS, FUEL_TYPES,
  DRIVETRAINS, CYLINDERS, EXTERIOR_COLORS, INTERIOR_COLORS,
  DOORS, FEATURED_LABELS, LISTING_STATUSES,
  DEFAULT_LISTING_STATUS, ACQUISITION_SOURCES, TITLE_STATUSES,
  VEHICLE_OWNERS, DEFAULT_VEHICLE_OWNER
} from '@/lib/constants';
import { generateVehicleSlug } from '@/lib/slug';
import imageCompression from 'browser-image-compression';
import { decodeSingleVin, decodeBatchVins, VinDecodeResult } from '@/lib/vpic';
import VinScannerButton from '@/components/admin/VinScannerButton';
import VinOverrideModal from '@/components/admin/VinOverrideModal';
import SheetLink from './SheetLink';
import AcquisitionStep from '@/components/admin/AcquisitionStep';
import PurchaseFields from '@/components/admin/PurchaseFields';
import SaleFields from '@/components/admin/SaleFields';

const compressImage = async (file: File) => {
  const options = {
    maxSizeMB: 1, // 1MB max size
    maxWidthOrHeight: 1920, // 1920px max dimension
    useWebWorker: true,
  };
  try {
    return await imageCompression(file, options);
  } catch (error) {
    console.warn('Image compression failed, using original', error);
    return file;
  }
};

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

// Batch upload row type
interface BatchRow {
  id: string;
  vin: string;
  year: string; make: string; model: string; trim: string;
  mileage: string; price: string; body_type: string; transmission: string;
  fuel_type: string; drivetrain: string; exterior_color: string; interior_color: string;
  listing_status: string; engine: string; cylinders: string;
  doors: string; condition_notes: string;
  // Acquisition — the buy side, same fields as the single-vehicle step 1.
  // Strings throughout because these are raw <input> values; handleBatchSave
  // is the one place they become numbers, dates and booleans.
  purchase_date: string; acquisition_source: string; purchase_price: string;
  title_on_hand: string; title_status: string; whats_needed: string;
  repair_cost_est: string; extra_fees: string; sellers_fee: string;
  intake_notes: string;
  owner: string;
}

const emptyBatchRow = (): BatchRow => ({
  id: crypto.randomUUID(),
  vin: '', year: '2012', make: 'Honda', model: '', trim: '',
  mileage: '100000', price: '5000', body_type: 'Sedan', transmission: 'Automatic',
  fuel_type: 'Gasoline', drivetrain: 'FWD', exterior_color: '', interior_color: '',
  listing_status: 'active', engine: '', cylinders: '',
  doors: '4', condition_notes: '',
  purchase_date: '', acquisition_source: '', purchase_price: '',
  title_on_hand: '', title_status: '', whats_needed: '',
  repair_cost_est: '', extra_fees: '', sellers_fee: '', intake_notes: '',
  owner: DEFAULT_VEHICLE_OWNER,
});

export default function EditVehiclePage() {
  const router = useRouter();
  const params = useParams();
  const isNew = params.id === 'new';
  const isBatch = params.id === 'batch';
  const supabase = createClient();

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photos, setPhotos] = useState<VehiclePhoto[]>([]);
  const [newVehiclePhotos, setNewVehiclePhotos] = useState<File[]>([]);

  // Batch state
  const [batchRows, setBatchRows] = useState<BatchRow[]>([emptyBatchRow(), emptyBatchRow(), emptyBatchRow()]);
  const [batchSaved, setBatchSaved] = useState(0);
  const [batchFiles, setBatchFiles] = useState<Record<string, File[]>>({});
  const [batchStatus, setBatchStatus] = useState('');

  // Batch VIN Input state
  const [activeTab, setActiveTab] = useState<'paste' | 'csv' | 'scanner'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [isDecodingBatch, setIsDecodingBatch] = useState(false);
  const [batchDecodeMsg, setBatchDecodeMsg] = useState('');
  const [scannerVin, setScannerVin] = useState('');

  const appendDecodedVins = (results: VinDecodeResult[]) => {
    let toAdd = results.slice(0, 50);
    if (results.length > 50) {
      alert(`Warning: NHTSA API is limited to 50 VINs per request. Truncated from ${results.length} to 50.`);
    }
    
    setBatchRows(prev => {
      const existingVins = new Set(prev.map(r => r.vin).filter(Boolean));
      const newRows: BatchRow[] = [];
      let skipped = 0;

      toAdd.forEach(res => {
        if (existingVins.has(res.vin)) {
          skipped++;
          return;
        }
        
        newRows.push({
          ...emptyBatchRow(),
          vin: res.vin,
          year: res.year || '2012',
          make: res.make || 'Honda',
          model: res.model || '',
          trim: res.trim || '',
          price: '0',
          body_type: res.body_type || 'Sedan',
          transmission: res.transmission || 'Automatic',
          fuel_type: res.fuel_type || 'Gasoline',
          drivetrain: res.drivetrain || 'FWD',
          listing_status: DEFAULT_LISTING_STATUS,
          engine: res.engine || '',
          cylinders: res.cylinders || '',
          doors: res.doors || '4',
        });
        existingVins.add(res.vin);
      });

      if (skipped > 0) alert(`Skipped ${skipped} duplicate VIN(s) already in the table.`);
      
      const currentHasData = prev.some(r => r.vin || r.model);
      return currentHasData ? [...prev, ...newRows] : newRows;
    });
  };

  const handlePasteDecode = async () => {
    const vins = pasteText.split('\n').map(v => v.trim()).filter(Boolean);
    if (vins.length === 0) return;
    
    setIsDecodingBatch(true);
    setBatchDecodeMsg('');
    try {
      const results = await decodeBatchVins(vins);
      appendDecodedVins(results);
      setBatchDecodeMsg(`✅ Decoded ${Math.min(results.length, 50)} VIN(s)`);
      setPasteText('');
      setTimeout(() => setBatchDecodeMsg(''), 3000);
    } catch (e: any) {
      setBatchDecodeMsg('❌ Failed to decode VINs');
      setTimeout(() => setBatchDecodeMsg(''), 3000);
    } finally {
      setIsDecodingBatch(false);
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      if (!text) return;
      const lines = text.split('\n').map(l => l.trim());
      if (lines.length < 2) return;
      
      const headerIndex = lines[0].split(',').findIndex(h => h.toUpperCase().includes('VIN'));
      const vinCol = headerIndex >= 0 ? headerIndex : 0;

      const vins = lines.slice(1).map(l => l.split(',')[vinCol]?.trim()).filter(Boolean);
      if (vins.length === 0) return;

      setIsDecodingBatch(true);
      setBatchDecodeMsg('');
      try {
        const results = await decodeBatchVins(vins);
        appendDecodedVins(results);
        setBatchDecodeMsg(`✅ Decoded ${Math.min(results.length, 50)} VIN(s) from CSV`);
        setTimeout(() => setBatchDecodeMsg(''), 3000);
      } catch (err) {
        setBatchDecodeMsg('❌ Failed to decode CSV');
        setTimeout(() => setBatchDecodeMsg(''), 3000);
      } finally {
        setIsDecodingBatch(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleScannerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scannerVin.length < 11) return;
    
    setIsDecodingBatch(true);
    setBatchDecodeMsg('');
    try {
      const results = await decodeBatchVins([scannerVin]);
      appendDecodedVins(results);
      setBatchDecodeMsg(`✅ Scanned & added: ${scannerVin}`);
      setTimeout(() => setBatchDecodeMsg(''), 2000);
      setScannerVin('');
    } catch (err) {
      setBatchDecodeMsg('❌ Failed to scan VIN');
      setTimeout(() => setBatchDecodeMsg(''), 3000);
    } finally {
      setIsDecodingBatch(false);
    }
  };

  const addBatchPhotos = (rowId: string, files: FileList | null) => {
    if (!files) return;
    setBatchFiles((prev) => ({
      ...prev,
      [rowId]: [...(prev[rowId] || []), ...Array.from(files)],
    }));
  };

  const removeBatchPhoto = (rowId: string, fileIndex: number) => {
    setBatchFiles((prev) => ({
      ...prev,
      [rowId]: (prev[rowId] || []).filter((_, i) => i !== fileIndex),
    }));
  };

  // Single vehicle form
  const [form, setForm] = useState({
    year: '2012', make: 'Honda', model: '', trim: '', mileage: 0, price: 0,
    stock_number: '', vin: '', body_type: 'Sedan', exterior_color: '', interior_color: '',
    transmission: 'Automatic', engine: '', fuel_type: 'Gasoline', drivetrain: 'FWD',
    cylinders: '', doors: 4, condition_notes: '',
    inspection_status: 'pass' as string | null, history_report_url: '',
    listing_status: 'active', featured_label: '',
    sort_order: 0,
    // Acquisition. title_on_hand is '' | 'yes' | 'no' in the UI because
    // "not known yet" is a real answer and a checkbox cannot say it.
    purchase_date: '', acquisition_source: '', purchase_price: 0,
    title_on_hand: '', title_status: '', whats_needed: '',
    repair_cost_est: 0, extra_fees: 0, sellers_fee: 0, intake_notes: '',
    owner: DEFAULT_VEHICLE_OWNER,
    // The sale. Shown only once the car is marked sold.
    sold_price: 0, sold_date: '', sold_to: '',
  });

  /** Set once the new vehicle exists, so a retry updates instead of inserting. */
  const [newVehicleId, setNewVehicleId] = useState<string | null>(null);
  const [sheetStatus, setSheetStatus] = useState('');

  const [vinLoading, setVinLoading] = useState(false);
  const [vinError, setVinError] = useState('');
  const [vinSuccess, setVinSuccess] = useState('');

  // VIN Override Modal state
  const [overrideModalData, setOverrideModalData] = useState<VinDecodeResult | null>(null);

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

  const handleVinLookup = async () => {
    if (!form.vin || form.vin.length < 11) {
      setVinError('Enter a valid VIN');
      return;
    }
    setVinLoading(true);
    setVinError('');
    setVinSuccess('');
    try {
      const result = await decodeSingleVin(form.vin);
      if (result.error) {
        setVinError(result.error);
        return;
      }

      // Check if this is an existing VDP with data already filled
      const hasExistingData = !isNew && (form.model || form.make !== 'Honda' || form.year !== '2012');

      if (hasExistingData) {
        // Show override modal for user to choose which fields to update
        setOverrideModalData(result);
      } else {
        // New vehicle or empty form — auto-fill everything
        let fillCount = 0;
        setForm(prev => {
          const next = { ...prev };
          Object.entries(result).forEach(([k, v]) => {
            if (v && k !== 'vin' && k !== 'error') {
              (next as any)[k] = v;
              fillCount++;
            }
          });
          return next;
        });
        setVinSuccess(`✅ ${fillCount} fields auto-filled`);
        setTimeout(() => setVinSuccess(''), 3000);
      }
    } catch (e: any) {
      setVinError('Failed to decode VIN');
    } finally {
      setVinLoading(false);
    }
  };

  const handleOverrideApply = (selectedFields: Record<string, string>) => {
    let count = 0;
    setForm(prev => {
      const next = { ...prev };
      Object.entries(selectedFields).forEach(([k, v]) => {
        if (k === 'doors') {
          (next as any)[k] = parseInt(v) || 4;
        } else {
          (next as any)[k] = v;
        }
        count++;
      });
      return next;
    });
    setOverrideModalData(null);
    setVinSuccess(`✅ ${count} field${count !== 1 ? 's' : ''} updated`);
    setTimeout(() => setVinSuccess(''), 3000);
  };

  const handleVinScan = (vin: string, confidence: string) => {
    setForm(prev => ({ ...prev, vin }));
    // Auto-trigger VIN decode after a short delay to let state settle
    setTimeout(() => {
      handleVinLookup();
    }, 100);
  };

  useEffect(() => {
    if (!isNew && !isBatch) loadVehicle();
    if (isNew) loadNewVehicleDefaults();
    if (isBatch) {
      // Check for VIN import data from VIN Extractor
      try {
        const raw = sessionStorage.getItem('vin-import-data');
        if (raw) {
          const vinItems: { vin: string; make: string; model: string; year: string }[] = JSON.parse(raw);
          sessionStorage.removeItem('vin-import-data');
          // The extractor only keeps year/make/model, so re-decode here to get
          // the full spec the "Decode VINs" box gives. A VIN NHTSA can't decode
          // (or a failed request) keeps what the extractor saved.
          const imported = vinItems.filter(item => item.vin && item.vin.length >= 11);
          const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (imported.length > 0) {
            decodeBatchVins(imported.map(item => item.vin)).then(results => {
              const byVin = new Map(results.map(r => [norm(r.vin), r]));
              appendDecodedVins(imported.map(item => byVin.get(norm(item.vin)) ?? {
                vin: item.vin, year: item.year, make: item.make, model: item.model,
                trim: '', body_type: '', transmission: '', fuel_type: '',
                drivetrain: '', cylinders: '', doors: '', engine: '',
              }));
            });
          }
        }
      } catch {
        // Ignore parse errors
      }
    }
  }, [params.id]);

  /**
   * The stock number comes from Postgres, not from max+1 in the browser.
   * Two people adding cars at once used to get the same number, which was
   * cosmetic while it was a label and is not now that it keys Ty's sheet.
   *
   * A vehicle is created hidden. It is a car the dealership owns, not a car
   * the public should see — listing it is a separate decision.
   */
  const loadNewVehicleDefaults = async () => {
    const { data, error } = await supabase.rpc('next_stock_number');
    setForm(prev => ({
      ...prev,
      // An unreachable RPC leaves the field blank and editable rather than
      // guessing a number that could already belong to another car.
      stock_number: error ? '' : (data as string) ?? '',
      listing_status: DEFAULT_LISTING_STATUS,
      inspection_status: 'pass'
    }));
    if (error) setSheetStatus(`Could not get a stock number: ${error.message}. Type one in.`);
  };

  const loadVehicle = async () => {
    const { data } = await supabase.from('vehicles').select('*, photos:vehicle_photos(*)').eq('id', params.id).single();
    if (data) {
      const v = data as Vehicle;
      setForm({
        year: v.year, make: v.make, model: v.model, trim: v.trim || '',
        mileage: v.mileage, price: v.price,
        stock_number: v.stock_number || '', vin: v.vin || '',
        body_type: v.body_type, exterior_color: v.exterior_color || '',
        interior_color: v.interior_color || '', transmission: v.transmission,
        engine: v.engine || '', fuel_type: v.fuel_type || 'Gasoline',
        drivetrain: v.drivetrain || 'FWD', cylinders: v.cylinders || '', doors: v.doors || 4,
        condition_notes: v.condition_notes || '',
        inspection_status: v.inspection_status, history_report_url: v.history_report_url || '',
        listing_status: v.listing_status, featured_label: v.featured_label || '',
        sort_order: v.sort_order,
        purchase_date: v.purchase_date || '',
        acquisition_source: v.acquisition_source || '',
        purchase_price: v.purchase_price || 0,
        title_on_hand: v.title_on_hand === null ? '' : v.title_on_hand ? 'yes' : 'no',
        title_status: v.title_status || '',
        whats_needed: v.whats_needed || '',
        repair_cost_est: v.repair_cost_est || 0,
        extra_fees: v.extra_fees || 0,
        sellers_fee: v.sellers_fee || 0,
        intake_notes: v.intake_notes || '',
        owner: v.owner || DEFAULT_VEHICLE_OWNER,
        sold_price: v.sold_price || 0,
        sold_date: v.sold_date || '',
        sold_to: v.sold_to || '',
      });
      setPhotos(v.photos?.sort((a, b) => a.sort_order - b.sort_order) || []);
    }
  };

  /**
   * Append the intake-sheet rows for vehicles that are already saved.
   *
   * Returns whether the sheet now holds every one of them. Only ids are sent;
   * the route re-reads the money from Supabase, so nothing the browser says
   * about a purchase price can reach Ty's book of record.
   *
   * A skip is not a failure — it means the car was already on the sheet, which
   * is the correct answer when someone saves twice. It is still reported.
   * Nothing here is allowed to fail silently: a sheet write that says nothing
   * is indistinguishable from one that worked.
   */
  const writeToIntakeSheet = async (vehicleIds: string[]): Promise<boolean> => {
    try {
      const res = await fetch('/api/sheet/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not write to the intake sheet.');

      const appended: { stockNumber: string; row: number }[] = data.appended ?? [];
      const updated: { stockNumber: string; row: number; cells: number }[] = data.updated ?? [];
      const skipped: { stockNumber: string; reason: string }[] = data.skipped ?? [];
      const lines = [
        appended.length
          ? `✅ Intake sheet: ${appended.map((a) => `${a.stockNumber} → row ${a.row}`).join(', ')}`
          : '',
        // "already matched" rather than silence: a sync that changed nothing
        // still ran, and must say so.
        ...updated.map((up) =>
          `✅ Intake sheet updated: ${up.stockNumber} → row ${up.row} (${
            up.cells ? `${up.cells} cell${up.cells === 1 ? '' : 's'}` : 'already matched'
          })`),
        ...skipped.map((sk) => `⚠️ ${sk.stockNumber || 'a vehicle'}: ${sk.reason}`),
      ].filter(Boolean);
      setSheetStatus(lines.join('\n'));
      return skipped.length === 0;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
      setSheetStatus(
        `❌ The vehicle was saved, but the intake sheet was not updated: ${reason}\n` +
          'Save again to retry — it will not create a duplicate row.',
      );
      return false;
    }
  };

  /**
   * Save the vehicle, then write its row on the intake sheet.
   *
   * `after` is where to land: 'edit' opens the listing form on the saved car
   * (what the old flow always did), 'list' goes back to inventory.
   *
   * THE SHEET APPEND NEVER BLOCKS OR ROLLS BACK THE INSERT. The vehicle record
   * is the artifact that matters; a failed append is reported and fixed by
   * saving again, which the sheet-side stock-number guard makes safe to repeat.
   */
  const handleSave = async (after: 'edit' | 'list' = 'edit') => {
    setSaving(true);
    setSheetStatus('');
    const payload = {
      ...form,
      trim: form.trim || null,
      stock_number: form.stock_number || null,
      vin: form.vin || null,
      exterior_color: form.exterior_color || null,
      interior_color: form.interior_color || null,
      engine: form.engine || null,
      cylinders: form.cylinders || null,
      condition_notes: form.condition_notes || null,
      history_report_url: form.history_report_url || null,
      featured_label: form.featured_label || null,
      // Acquisition. Empty is null, not zero — "no repairs" and "nobody has
      // priced the repairs yet" are different answers and the sheet shows both.
      purchase_date: form.purchase_date || null,
      acquisition_source: form.acquisition_source.trim() || null,
      purchase_price: form.purchase_price || null,
      title_on_hand: form.title_on_hand === '' ? null : form.title_on_hand === 'yes',
      title_status: form.title_status || null,
      whats_needed: form.whats_needed.trim() || null,
      repair_cost_est: form.repair_cost_est || null,
      extra_fees: form.extra_fees || null,
      sellers_fee: form.sellers_fee || null,
      intake_notes: form.intake_notes.trim() || null,
      owner: form.owner,
      sold_price: form.sold_price || null,
      sold_date: form.sold_date || null,
      sold_to: form.sold_to.trim() || null,
      updated_at: new Date().toISOString(),
      slug: generateVehicleSlug({
        year: form.year,
        make: form.make,
        model: form.model,
        trim: form.trim || null,
        stock_number: form.stock_number || null,
      }),
    };

    if (isNew) {
      // A failed sheet write leaves the operator on this screen to try again,
      // and the vehicle is already saved by then. Without this id the retry
      // would insert the car a second time — so the first save records it and
      // every later attempt updates.
      let vehicleId = newVehicleId;

      if (!vehicleId) {
        const { data, error } = await supabase.from('vehicles').insert(payload).select().single();
        if (error) {
          alert(`❌ Failed to save vehicle: ${error.message}`);
          setSaving(false);
          return;
        }
        if (!data) {
          setSaving(false);
          return;
        }
        vehicleId = data.id;
        setNewVehicleId(vehicleId);

        for (let i = 0; i < newVehiclePhotos.length; i++) {
          const rawFile = newVehiclePhotos[i];
          const file = await compressImage(rawFile);
          const fileName = `${vehicleId}/${Date.now()}_${file.name}`;
          const { error: uploadError } = await supabase.storage.from('vehicle-photos').upload(fileName, file);
          if (!uploadError) {
            const { data: urlData } = supabase.storage.from('vehicle-photos').getPublicUrl(fileName);
            await supabase.from('vehicle_photos').insert({
              vehicle_id: vehicleId,
              storage_path: fileName,
              public_url: urlData.publicUrl,
              sort_order: i,
            });
          }
        }
      } else {
        const { error } = await supabase.from('vehicles').update(payload).eq('id', vehicleId);
        if (error) {
          alert(`❌ Failed to save vehicle: ${error.message}`);
          setSaving(false);
          return;
        }
      }

      if (!vehicleId) {
        setSaving(false);
        return;
      }
      await clearCacheByKey('vehicles');
      const written = await writeToIntakeSheet([vehicleId]);
      if (!written) {
        // Stay put and show why. Navigating away would hide the one message
        // saying Ty's sheet does not have this car on it.
        setSaving(false);
        return;
      }
      if (after === 'list') {
        router.push('/admin/inventory');
      } else {
        router.push(`/admin/inventory/${vehicleId}`);
      }
      router.refresh();
    } else {
      const { error } = await supabase.from('vehicles').update(payload).eq('id', params.id);
      if (error) {
        alert(`❌ Failed to update vehicle: ${error.message}`);
        setSaving(false);
        return;
      }
      await clearCacheByKey('vehicles');
      // The sheet never blocks the vehicle record; the status line is the report.
      await writeToIntakeSheet([String(params.id)]);
    }
    setSaving(false);
  };

  // Batch save
  const handleBatchSave = async () => {
    setSaving(true);
    setBatchSaved(0);
    setSheetStatus('');
    const valid = batchRows.filter((r) => r.model.trim() !== '');
    const failed: string[] = [];
    const savedIds: string[] = [];

    for (let i = 0; i < valid.length; i++) {
      const r = valid[i];
      setBatchStatus(`Saving ${r.year} ${r.make} ${r.model}...`);
      // One RPC per row, asked for immediately before that row's insert. The
      // function's advisory lock only serialises the read, so asking for all
      // of them up front would hand back the same number every time.
      const { data: stockData, error: stockError } = await supabase.rpc('next_stock_number');
      if (stockError) {
        failed.push(`${r.year} ${r.make} ${r.model}: could not get a stock number (${stockError.message})`);
        setBatchSaved(i + 1);
        continue;
      }
      const newStockNumber = stockData as string;
      const { data, error } = await supabase.from('vehicles').insert({
        vin: r.vin || null,
        year: r.year, make: r.make, model: r.model, trim: r.trim || null,
        mileage: parseInt(r.mileage) || 0, price: parseInt(r.price) || 0,
        body_type: r.body_type, transmission: r.transmission,
        fuel_type: r.fuel_type, drivetrain: r.drivetrain,
        exterior_color: r.exterior_color || null,
        interior_color: r.interior_color || null,
        engine: r.engine || null,
        cylinders: r.cylinders || null,
        doors: parseInt(r.doors) || 4,
        condition_notes: r.condition_notes || null,
        purchase_date: r.purchase_date || null,
        acquisition_source: r.acquisition_source.trim() || null,
        purchase_price: parseInt(r.purchase_price) || null,
        title_on_hand: r.title_on_hand === '' ? null : r.title_on_hand === 'yes',
        title_status: r.title_status || null,
        whats_needed: r.whats_needed.trim() || null,
        repair_cost_est: parseInt(r.repair_cost_est) || null,
        extra_fees: parseInt(r.extra_fees) || null,
        sellers_fee: parseInt(r.sellers_fee) || null,
        intake_notes: r.intake_notes.trim() || null,
        owner: r.owner,
        stock_number: newStockNumber,
        listing_status: r.listing_status,
        slug: generateVehicleSlug({
          year: r.year,
          make: r.make,
          model: r.model,
          trim: r.trim || null,
          stock_number: newStockNumber,
        }),
      }).select().single();

      if (error) {
        failed.push(`${r.year} ${r.make} ${r.model}: ${error.message}`);
      }

      // Upload photos for this vehicle
      if (!error && data) {
        savedIds.push(data.id);
        const rowFiles = batchFiles[r.id] || [];
        if (rowFiles.length > 0) {
          setBatchStatus(`Compressing and uploading ${rowFiles.length} photo${rowFiles.length > 1 ? 's' : ''} for ${r.year} ${r.make} ${r.model}...`);
          for (let j = 0; j < rowFiles.length; j++) {
            const rawFile = rowFiles[j];
            const file = await compressImage(rawFile);
            const fileName = `${data.id}/${Date.now()}_${file.name}`;
            const { error: uploadError } = await supabase.storage.from('vehicle-photos').upload(fileName, file);
            if (!uploadError) {
              const { data: urlData } = supabase.storage.from('vehicle-photos').getPublicUrl(fileName);
              await supabase.from('vehicle_photos').insert({
                vehicle_id: data.id,
                storage_path: fileName,
                public_url: urlData.publicUrl,
                sort_order: j,
              });
            }
          }
        }
      }
      setBatchSaved(i + 1);
    }
    await clearCacheByKey('vehicles');

    // One call for the whole batch, after every insert. The route re-reads each
    // vehicle, so the sheet rows carry what Supabase stored, not what the grid
    // still has on screen.
    let sheetOk = true;
    if (savedIds.length > 0) {
      setBatchStatus(`Writing ${savedIds.length} row(s) to the intake sheet...`);
      sheetOk = await writeToIntakeSheet(savedIds);
    }

    setBatchStatus('');
    setSaving(false);
    if (failed.length > 0) {
      alert(`⚠️ ${failed.length} vehicle(s) failed to save:\n\n${failed.join('\n')}`);
    }
    // Stay on the page when the sheet needs attention, or the only message
    // saying so scrolls away with the route change.
    if (sheetOk && failed.length === 0) {
      router.push('/admin/inventory');
      router.refresh();
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || isBatch) return;

    if (isNew) {
      setNewVehiclePhotos((prev) => [...prev, ...Array.from(files)]);
      return;
    }

    setUploading(true);
    for (let i = 0; i < files.length; i++) {
      const rawFile = files[i];
      const file = await compressImage(rawFile);
      const fileName = `${params.id}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from('vehicle-photos').upload(fileName, file);
      if (!uploadError) {
        const { data: urlData } = supabase.storage.from('vehicle-photos').getPublicUrl(fileName);
        await supabase.from('vehicle_photos').insert({
          vehicle_id: params.id,
          storage_path: fileName,
          public_url: urlData.publicUrl,
          sort_order: photos.length + i,
        });
      }
    }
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

  const handleDropReorderNew = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
    if (isNaN(sourceIndex) || sourceIndex === targetIndex) return;

    const newPhotos = [...newVehiclePhotos];
    const [moved] = newPhotos.splice(sourceIndex, 1);
    newPhotos.splice(targetIndex, 0, moved);

    setNewVehiclePhotos(newPhotos);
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
    if (isNew) {
      const newPhotos = [...newVehiclePhotos];
      const [moved] = newPhotos.splice(sourceIndex, 1);
      newPhotos.splice(targetIndex, 0, moved);
      setNewVehiclePhotos(newPhotos);
    } else {
      const newPhotos = [...photos];
      const [moved] = newPhotos.splice(sourceIndex, 1);
      newPhotos.splice(targetIndex, 0, moved);
      setPhotos(newPhotos);
      // Persist sort order
      Promise.all(newPhotos.map((p, i) => supabase.from('vehicle_photos').update({ sort_order: i }).eq('id', p.id)));
    }
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (isNew) {
         setNewVehiclePhotos(prev => [...prev, ...Array.from(e.dataTransfer.files!)]);
      } else {
         const fakeEvent = { target: { files: e.dataTransfer.files } } as any;
         handlePhotoUpload(fakeEvent);
      }
    }
  };

  const u = (field: string, value: string | number | boolean | null) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const updateBatchRow = (id: string, field: keyof BatchRow, value: string) =>
    setBatchRows((prev) => prev.map((r) => r.id === id ? { ...r, [field]: value } : r));

  // ===================== BATCH MODE =====================
  if (isBatch) {
    return (
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button onClick={() => router.push('/admin/inventory')} className="flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm font-medium">
            <ArrowLeft size={16} /> Back to Inventory
          </button>
          <button onClick={handleBatchSave} disabled={saving} className="btn-admin">
            <Save size={16} /> {saving ? (batchStatus || `Saving ${batchSaved}/${batchRows.filter(r => r.model).length}...`) : `Save ${batchRows.filter(r => r.model).length} Vehicles`}
          </button>
        </div>

        <div className="admin-card">
          <h2 className="text-lg font-bold mb-4">Decode VINs (Auto-fill)</h2>
          <div className="flex gap-2 border-b border-gray-100 mb-4">
            {(['paste', 'csv', 'scanner'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                {tab === 'paste' ? 'Paste List' : tab === 'csv' ? 'CSV Upload' : 'Barcode Scanner'}
              </button>
            ))}
          </div>

          <div className="min-h-[120px]">
            {activeTab === 'paste' && (
              <div className="space-y-3">
                <textarea
                  className="input-field w-full h-24 resize-none font-mono text-sm"
                  placeholder="Paste 17-character VINs here (one per line)...&#10;Max 50 VINs per batch."
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                />
                <button
                  onClick={handlePasteDecode}
                  disabled={isDecodingBatch || !pasteText.trim()}
                  className="btn-primary py-2 px-4 text-sm disabled:opacity-50"
                >
                  {isDecodingBatch ? 'Decoding...' : 'Decode All VINs'}
                </button>
              </div>
            )}
            
            {activeTab === 'csv' && (
              <div className="space-y-3 border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-primary transition-colors">
                <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" id="csv-upload" disabled={isDecodingBatch} />
                <label htmlFor="csv-upload" className={`btn-primary inline-flex py-2 px-4 text-sm font-bold cursor-pointer transition-opacity ${isDecodingBatch ? 'opacity-50 pointer-events-none' : ''}`}>
                  {isDecodingBatch ? 'Decoding...' : 'Select CSV File'}
                </label>
                <p className="text-xs text-gray-500 mt-2">File must contain a column header with "VIN".</p>
              </div>
            )}

            {activeTab === 'scanner' && (
              <div className="space-y-4 text-center py-4">
                <p className="text-sm text-gray-500 mb-2">Scan with a barcode scanner or use your phone camera.</p>
                <div className="flex flex-col sm:flex-row items-center gap-3 justify-center">
                  <form onSubmit={handleScannerSubmit} className="flex-1 max-w-sm w-full">
                    <input
                      autoFocus
                      className="input-field text-center font-mono uppercase text-lg h-14 w-full"
                      placeholder="SCAN BARCODE HERE"
                      value={scannerVin}
                      onChange={e => setScannerVin(e.target.value.toUpperCase())}
                      disabled={isDecodingBatch}
                    />
                    <button type="submit" className="hidden">Submit</button>
                  </form>
                  <div className="text-xs text-gray-400 font-bold uppercase">or</div>
                  <VinScannerButton
                    onScan={(vin) => {
                      setScannerVin(vin);
                      // Auto-submit after camera scan
                      setTimeout(async () => {
                        setIsDecodingBatch(true);
                        setBatchDecodeMsg('');
                        try {
                          const results = await decodeBatchVins([vin]);
                          appendDecodedVins(results);
                          setBatchDecodeMsg(`✅ Camera scanned & added: ${vin}`);
                          setTimeout(() => setBatchDecodeMsg(''), 2000);
                          setScannerVin('');
                        } catch {
                          setBatchDecodeMsg('❌ Failed to decode scanned VIN');
                          setTimeout(() => setBatchDecodeMsg(''), 3000);
                        } finally {
                          setIsDecodingBatch(false);
                        }
                      }, 100);
                    }}
                    variant="admin"
                  />
                </div>
              </div>
            )}
            
            {batchDecodeMsg && (
              <div className={`mt-3 p-3 rounded-lg text-sm font-medium text-center ${batchDecodeMsg.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                {batchDecodeMsg}
              </div>
            )}
          </div>
        </div>

        <div className="admin-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold">Batch Add Vehicles</h2>
              <p className="text-xs text-gray-400 mt-1">Fill in the rows below. Only rows with a model name will be saved. Add more rows with the button below.</p>
            </div>
          </div>

          <datalist id="acquisition-sources-batch">
            {ACQUISITION_SOURCES.map((src) => <option key={src} value={src} />)}
          </datalist>
          {sheetStatus && (
            <div className="mb-3 rounded border border-gray-200 p-3 text-sm whitespace-pre-line">{sheetStatus}</div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-bold text-gray-500 uppercase border-b border-gray-100">
                  <th className="py-2 px-2 text-left whitespace-nowrap">VIN</th>
                  <th className="py-2 px-2 text-left">Year</th>
                  <th className="py-2 px-2 text-left">Make</th>
                  <th className="py-2 px-2 text-left min-w-[100px]">Model *</th>
                  <th className="py-2 px-2 text-left">Trim</th>
                  <th className="py-2 px-2 text-left">Price</th>
                  <th className="py-2 px-2 text-left">Mileage</th>

                  <th className="py-2 px-2 text-left">Body</th>
                  <th className="py-2 px-2 text-left">Trans.</th>
                  <th className="py-2 px-2 text-left">Engine</th>
                  <th className="py-2 px-2 text-left">Cyls</th>
                  <th className="py-2 px-2 text-left">Doors</th>
                  <th className="py-2 px-2 text-left">Drive</th>
                  <th className="py-2 px-2 text-left">Fuel</th>
                  <th className="py-2 px-2 text-left">Ext Color</th>
                  <th className="py-2 px-2 text-left">Int Color</th>
                  <th className="py-2 px-2 text-left min-w-[150px]">Notes</th>
                  <th className="py-2 px-2 text-left">Status</th>
                  <th className="py-2 px-2 text-left">Photos</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 border-l border-amber-200 whitespace-nowrap">Whose</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Bought</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Source</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Paid $</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Title?</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Title Status</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Needs</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Repair $</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Fees $</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Seller $</th>
                  <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Intake Notes</th>
                  <th className="py-2 px-2"></th>
                </tr>
              </thead>
              <tbody>
                {batchRows.map((row) => (
                  <tr key={row.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                    <td className="py-1 px-1">
                      <input className="input-field !py-1.5 text-xs w-36 uppercase font-mono" value={row.vin || ''} onChange={(e) => updateBatchRow(row.id, 'vin', e.target.value.toUpperCase())} placeholder="VIN" maxLength={17} />
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-20" value={row.year} onChange={(e) => updateBatchRow(row.id, 'year', e.target.value)}>
                        {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-32" value={row.make} onChange={(e) => updateBatchRow(row.id, 'make', e.target.value)}>
                        {MAKES.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <input className="input-field !py-1.5 text-xs w-32" value={row.model} onChange={(e) => updateBatchRow(row.id, 'model', e.target.value)} placeholder="Model" />
                    </td>
                    <td className="py-1 px-1">
                      <input className="input-field !py-1.5 text-xs w-28" value={row.trim} onChange={(e) => updateBatchRow(row.id, 'trim', e.target.value)} placeholder="Trim" />
                    </td>
                    <td className="py-1 px-1">
                      <input className={`input-field !py-1.5 text-xs w-24 ${parseInt(row.price) === 0 ? 'border-amber-400 bg-amber-50' : ''}`} type="number" value={row.price} onChange={(e) => updateBatchRow(row.id, 'price', e.target.value)} />
                    </td>
                    <td className="py-1 px-1">
                      <input className={`input-field !py-1.5 text-xs w-24 ${parseInt(row.mileage) === 0 || row.mileage === '100000' ? 'border-amber-400 bg-amber-50' : ''}`} type="number" value={row.mileage} onChange={(e) => updateBatchRow(row.id, 'mileage', e.target.value)} />
                    </td>

                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-28" value={row.body_type} onChange={(e) => updateBatchRow(row.id, 'body_type', e.target.value)}>
                        {BODY_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-28" value={row.transmission} onChange={(e) => updateBatchRow(row.id, 'transmission', e.target.value)}>
                        {TRANSMISSIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <input className="input-field !py-1.5 text-xs w-28" value={row.engine || ''} onChange={(e) => updateBatchRow(row.id, 'engine', e.target.value)} placeholder="Engine" />
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-20" value={row.cylinders || ''} onChange={(e) => updateBatchRow(row.id, 'cylinders', e.target.value)}>
                        <option value="">—</option>
                        {CYLINDERS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-16" value={row.doors || ''} onChange={(e) => updateBatchRow(row.id, 'doors', e.target.value)}>
                        <option value="">—</option>
                        {DOORS.map((d) => <option key={d} value={String(d)}>{d}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-20" value={row.drivetrain} onChange={(e) => updateBatchRow(row.id, 'drivetrain', e.target.value)}>
                        {DRIVETRAINS.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-24" value={row.fuel_type} onChange={(e) => updateBatchRow(row.id, 'fuel_type', e.target.value)}>
                        {FUEL_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-24" value={row.exterior_color || ''} onChange={(e) => updateBatchRow(row.id, 'exterior_color', e.target.value)}>
                        <option value="">—</option>
                        {EXTERIOR_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-24" value={row.interior_color || ''} onChange={(e) => updateBatchRow(row.id, 'interior_color', e.target.value)}>
                        <option value="">—</option>
                        {INTERIOR_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <input className="input-field !py-1.5 text-xs w-40" value={row.condition_notes || ''} onChange={(e) => updateBatchRow(row.id, 'condition_notes', e.target.value)} placeholder="Notes..." />
                    </td>
                    <td className="py-1 px-1">
                      <select className="input-field !py-1.5 text-xs w-24" value={row.listing_status} onChange={(e) => updateBatchRow(row.id, 'listing_status', e.target.value)}>
                        {LISTING_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1">
                      <div className="flex items-center gap-1">
                        <label className="cursor-pointer flex items-center gap-1 px-2 py-1.5 rounded-lg border border-dashed border-gray-300 hover:border-primary hover:bg-primary/5 transition-colors text-xs">
                          <ImagePlus size={14} className="text-gray-400" />
                          <span className="text-gray-500 font-medium">
                            {(batchFiles[row.id]?.length || 0) > 0 ? `${batchFiles[row.id].length}` : '+'}
                          </span>
                          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addBatchPhotos(row.id, e.target.files)} />
                        </label>
                        {(batchFiles[row.id]?.length || 0) > 0 && (
                          <div className="flex gap-1">
                            {batchFiles[row.id].slice(0, 3).map((f, fi) => (
                              <div key={fi} className="relative w-8 h-8 rounded overflow-hidden border border-gray-200 group">
                                <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                                <button onClick={() => removeBatchPhoto(row.id, fi)} className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs">✕</button>
                              </div>
                            ))}
                            {batchFiles[row.id].length > 3 && <span className="text-[10px] text-gray-400 self-center">+{batchFiles[row.id].length - 3}</span>}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40 border-l border-amber-200">
                      <select className="input-field !py-1.5 text-xs w-20" value={row.owner} onChange={(e) => updateBatchRow(row.id, 'owner', e.target.value)}>
                        {VEHICLE_OWNERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-32" type="date" value={row.purchase_date} onChange={(e) => updateBatchRow(row.id, 'purchase_date', e.target.value)} />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-32" list="acquisition-sources-batch" value={row.acquisition_source} onChange={(e) => updateBatchRow(row.id, 'acquisition_source', e.target.value)} placeholder="Nepa" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-24" type="number" min={0} value={row.purchase_price} onChange={(e) => updateBatchRow(row.id, 'purchase_price', e.target.value)} placeholder="0" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <select className="input-field !py-1.5 text-xs w-20" value={row.title_on_hand} onChange={(e) => updateBatchRow(row.id, 'title_on_hand', e.target.value)}>
                        <option value="">—</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <select className="input-field !py-1.5 text-xs w-32" value={row.title_status} onChange={(e) => updateBatchRow(row.id, 'title_status', e.target.value)}>
                        <option value="">—</option>
                        {TITLE_STATUSES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-32" value={row.whats_needed} onChange={(e) => updateBatchRow(row.id, 'whats_needed', e.target.value)} placeholder="brakes" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-24" type="number" min={0} value={row.repair_cost_est} onChange={(e) => updateBatchRow(row.id, 'repair_cost_est', e.target.value)} placeholder="0" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-24" type="number" min={0} value={row.extra_fees} onChange={(e) => updateBatchRow(row.id, 'extra_fees', e.target.value)} placeholder="0" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-24" type="number" min={0} value={row.sellers_fee} onChange={(e) => updateBatchRow(row.id, 'sellers_fee', e.target.value)} placeholder="0" />
                    </td>
                    <td className="py-1 px-1 bg-amber-50/40">
                      <input className="input-field !py-1.5 text-xs w-40" value={row.intake_notes} onChange={(e) => updateBatchRow(row.id, 'intake_notes', e.target.value)} placeholder="—" />
                    </td>
                    <td className="py-1 px-1">
                      <button onClick={() => { setBatchRows((prev) => prev.filter((r) => r.id !== row.id)); setBatchFiles((prev) => { const n = {...prev}; delete n[row.id]; return n; }); }} className="text-gray-300 hover:text-red-500 p-1">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <button
              onClick={() => setBatchRows((prev) => [...prev, emptyBatchRow()])}
              className="flex items-center gap-2 text-primary font-bold text-sm hover:underline"
            >
              <Plus size={16} /> Add Another Row
            </button>
            <button onClick={handleBatchSave} disabled={saving} className="btn-admin">
              <Save size={16} /> {saving ? (batchStatus || `Saving ${batchSaved}/${batchRows.filter(r => r.model).length}...`) : `Save ${batchRows.filter(r => r.model).length} Vehicles`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===================== SINGLE VEHICLE MODE =====================
  /* Adding a car starts with the purchase, because that is when the car
     actually enters the business. The listing is a later, separate decision —
     which is why the vehicle is saved hidden.
     There is no second step held in state: both buttons save, and the save
     navigates to the real edit route, which IS the listing form. */
  if (isNew) {
    return (
      <div className="space-y-4">
        <button onClick={() => router.push('/admin/inventory')} className="flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm font-medium">
          <ArrowLeft size={16} /> Back to Inventory
        </button>
        <AcquisitionStep
          form={form}
          onChange={u}
          onDecodeVin={handleVinLookup}
          onScanVin={handleVinScan}
          vinLoading={vinLoading}
          vinError={vinError}
          vinSuccess={vinSuccess}
          saving={saving}
          status={sheetStatus}
          onContinue={() => handleSave('edit')}
          onFinishLater={() => handleSave('list')}
        />
      </div>
    );
  }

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
            {isNew ? (
              <div className="input-field bg-gray-50 text-gray-400 cursor-not-allowed select-none">
                Auto-assigned on save
              </div>
            ) : (
              <div className="input-field bg-gray-50 font-mono font-bold text-gray-700 select-all">
                {form.stock_number || '—'}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">VIN</label>
            <div className="flex gap-2">
              <input className="input-field flex-1 uppercase" value={form.vin} onChange={(e) => u('vin', e.target.value.toUpperCase())} placeholder="1HGBH41JXMN109186" maxLength={17} />
              <VinScannerButton
                onScan={(vin) => {
                  u('vin', vin);
                  // Let state settle then trigger lookup
                  setTimeout(() => {
                    setForm(prev => ({ ...prev, vin }));
                  }, 50);
                }}
                variant="admin"
                compact
              />
              <button 
                type="button" 
                onClick={handleVinLookup} 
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
      />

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
        <h2 className="text-lg font-bold mb-4">Photos ({isNew ? newVehiclePhotos.length : photos.length})</h2>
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
        {sheetStatus && (
          <div className="rounded border border-gray-200 p-3 text-sm whitespace-pre-line">{sheetStatus}</div>
        )}

        {/* Intake-sheet link. The fallback for a car that entered outside this
            flow — anything added here writes its own row. */}
        {!isNew && !isBatch && <SheetLink stockNumber={form.stock_number} />}

        {/* Existing photos (not new) */}
        {!isNew && photos.length > 0 && (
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

        {/* New vehicle photos (queued) */}
        {isNew && newVehiclePhotos.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {newVehiclePhotos.map((f, i) => (
              <div 
                key={i} 
                draggable
                onDragStart={(e) => handleDragStart(e, i)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDropReorderNew(e, i)}
                onTouchStart={handleTouchStart(i)}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd(i)}
                className={`relative group rounded-lg overflow-hidden border cursor-move transition-transform ${
                  touchDragIndex === i ? 'border-primary scale-105 shadow-lg z-10' : 'border-gray-200'
                }`}
              >
                <img src={URL.createObjectURL(f)} alt={`Queued ${i + 1}`} className="w-full h-28 object-cover pointer-events-none" />
                {i === 0 && <span className="absolute top-1 left-1 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full">HERO</span>}
                <button type="button" onClick={(e) => { e.preventDefault(); setNewVehiclePhotos(prev => prev.filter((_, idx) => idx !== i)); }} className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10">
                  <X size={12} />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-black/50 text-white text-[10px] text-center py-0.5">Queued</div>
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
      {overrideModalData && (
        <VinOverrideModal
          decoded={overrideModalData}
          currentValues={form}
          onApply={handleOverrideApply}
          onCancel={() => setOverrideModalData(null)}
        />
      )}
    </div>
  );
}
