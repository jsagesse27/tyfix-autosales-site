'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Save, ArrowLeft, Plus, Trash2, ImagePlus } from 'lucide-react';
import { clearCacheByKey } from '../../actions';
import {
  YEARS, MAKES, BODY_TYPES, TRANSMISSIONS, FUEL_TYPES,
  DRIVETRAINS, CYLINDERS, EXTERIOR_COLORS, INTERIOR_COLORS,
  DOORS, LISTING_STATUSES,
  DEFAULT_LISTING_STATUS, ACQUISITION_SOURCES,
  VEHICLE_OWNERS, DEFAULT_VEHICLE_OWNER
} from '@/lib/constants';
import { generateVehicleSlug } from '@/lib/slug';
import { decodeBatchVins, VinDecodeResult } from '@/lib/vpic';
import VinScannerButton from '@/components/admin/VinScannerButton';
import { uploadVehiclePhoto, writeToIntakeSheet } from '../vehicle-io';
import Notices, { type Notice } from '@/components/admin/Notices';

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
  extra_fees: string;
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
  extra_fees: '',
  owner: DEFAULT_VEHICLE_OWNER,
});

export default function BatchAddPage() {
  const router = useRouter();
  const supabase = createClient();

  const [saving, setSaving] = useState(false);
  /** What the last save did: failed cars, photo uploads, the intake sheet. Stays until the next save. */
  const [status, setStatus] = useState<Notice[]>([]);

  // Batch state
  const [batchRows, setBatchRows] = useState<BatchRow[]>([emptyBatchRow(), emptyBatchRow(), emptyBatchRow()]);
  const [batchSaved, setBatchSaved] = useState(0);
  const [batchFiles, setBatchFiles] = useState<Record<string, File[]>>({});
  const [batchStatus, setBatchStatus] = useState('');

  // Batch VIN Input state
  const [activeTab, setActiveTab] = useState<'paste' | 'csv' | 'scanner'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [isDecodingBatch, setIsDecodingBatch] = useState(false);
  const [decodeNotices, setDecodeNotices] = useState<Notice[]>([]);
  const [scannerVin, setScannerVin] = useState('');

  /** Rows after adding decoded VINs, skipping any VIN already in the table. Pure, so the row update and the message agree. */
  const mergeDecoded = (prev: BatchRow[], toAdd: VinDecodeResult[]) => {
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

    const currentHasData = prev.some(r => r.vin || r.model);
    return { rows: currentHasData ? [...prev, ...newRows] : newRows, skipped };
  };

  /** Adds the rows and returns the warnings to show: the 50-VIN cap and skipped duplicates. */
  const appendDecodedVins = (results: VinDecodeResult[]): Notice[] => {
    const toAdd = results.slice(0, 50);
    setBatchRows(prev => mergeDecoded(prev, toAdd).rows);
    const notices: Notice[] = [];
    if (results.length > 50) {
      notices.push({ tone: 'warn', text: `Only the first 50 VINs were decoded; NHTSA takes 50 per request. ${results.length - 50} were left out.` });
    }
    const { skipped } = mergeDecoded(batchRows, toAdd);
    if (skipped > 0) notices.push({ tone: 'warn', text: `Skipped ${skipped} duplicate VIN(s) already in the table.` });
    return notices;
  };

  const handlePasteDecode = async () => {
    const vins = pasteText.split('\n').map(v => v.trim()).filter(Boolean);
    if (vins.length === 0) return;
    
    setIsDecodingBatch(true);
    setDecodeNotices([]);
    try {
      const results = await decodeBatchVins(vins);
      setDecodeNotices([{ tone: 'ok', text: `Decoded ${Math.min(results.length, 50)} VIN(s)` }, ...appendDecodedVins(results)]);
      setPasteText('');
    } catch (e: any) {
      setDecodeNotices([{ tone: 'fail', text: 'Failed to decode VINs' }]);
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
      setDecodeNotices([]);
      try {
        const results = await decodeBatchVins(vins);
        setDecodeNotices([{ tone: 'ok', text: `Decoded ${Math.min(results.length, 50)} VIN(s) from CSV` }, ...appendDecodedVins(results)]);
      } catch (err) {
        setDecodeNotices([{ tone: 'fail', text: 'Failed to decode CSV' }]);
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
    setDecodeNotices([]);
    try {
      const results = await decodeBatchVins([scannerVin]);
      setDecodeNotices([{ tone: 'ok', text: `Scanned and added: ${scannerVin}` }, ...appendDecodedVins(results)]);
      setScannerVin('');
    } catch (err) {
      setDecodeNotices([{ tone: 'fail', text: 'Failed to scan VIN' }]);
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

  useEffect(() => {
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
            setDecodeNotices(appendDecodedVins(imported.map(item => byVin.get(norm(item.vin)) ?? {
              vin: item.vin, year: item.year, make: item.make, model: item.model,
              trim: '', body_type: '', transmission: '', fuel_type: '',
              drivetrain: '', cylinders: '', doors: '', engine: '',
            })));
          });
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  // Batch save
  const handleBatchSave = async () => {
    setSaving(true);
    setBatchSaved(0);
    setStatus([]);
    const valid = batchRows.filter((r) => r.model.trim() !== '');
    const failed: string[] = [];
    const savedIds: string[] = [];
    let photosTried = 0;
    let photosFailed = 0;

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
        extra_fees: parseInt(r.extra_fees) || null,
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
            photosTried++;
            if (!(await uploadVehiclePhoto(supabase, data.id, rowFiles[j], j))) photosFailed++;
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
    let sheetLines: Notice[] = [];
    if (savedIds.length > 0) {
      setBatchStatus(`Writing ${savedIds.length} row(s) to the intake sheet...`);
      const sheet = await writeToIntakeSheet(savedIds);
      sheetOk = sheet.ok;
      sheetLines = sheet.lines;
    }

    setStatus([
      ...failed.map((text) => ({ tone: 'fail' as const, text })),
      ...(photosFailed
        ? [{ tone: 'warn' as const, text: `${photosFailed} of ${photosTried} photos did not upload. The car is saved; add them again from its page.` }]
        : []),
      ...sheetLines,
    ]);
    setBatchStatus('');
    setSaving(false);
    // Stay on the page when anything needs attention (a car, a photo, the sheet),
    // or the only message saying so leaves with the route change.
    if (sheetOk && failed.length === 0 && photosFailed === 0) {
      router.push('/admin/inventory');
      router.refresh();
    }
  };

  const updateBatchRow = (id: string, field: keyof BatchRow, value: string) =>
    setBatchRows((prev) => prev.map((r) => r.id === id ? { ...r, [field]: value } : r));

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
                      setDecodeNotices([]);
                      try {
                        const results = await decodeBatchVins([vin]);
                        setDecodeNotices([{ tone: 'ok', text: `Camera scanned and added: ${vin}` }, ...appendDecodedVins(results)]);
                        setScannerVin('');
                      } catch {
                        setDecodeNotices([{ tone: 'fail', text: 'Failed to decode scanned VIN' }]);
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
          
          <Notices lines={decodeNotices} className="mt-3" />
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
        <Notices lines={status} className="mb-3 rounded border border-gray-200 p-3" />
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
                <th className="py-2 px-2 text-left bg-amber-50/60 whitespace-nowrap">Fees $</th>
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
                    <input className="input-field !py-1.5 text-xs w-24" type="number" min={0} value={row.extra_fees} onChange={(e) => updateBatchRow(row.id, 'extra_fees', e.target.value)} placeholder="0" />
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
