'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { DEFAULT_LISTING_STATUS } from '@/lib/constants';
import { emptyVehicleForm, toVehiclePayload } from '@/lib/vehicle-payload';
import { clearCacheByKey } from '../../actions';
import { writeToIntakeSheet } from '../vehicle-io';
import { useVinLookup } from '../useVinLookup';
import AcquisitionStep from '@/components/admin/AcquisitionStep';
import type { Notice } from '@/components/admin/Notices';

/* Buy. Adding a car starts with the purchase, because that is when the car
   actually enters the business. The listing is a later, separate decision —
   which is why the vehicle is saved hidden.
   There is no second step held in state: both buttons save, and the save
   navigates to the real edit route, which IS the listing form. */
export default function BuyVehiclePage() {
  const router = useRouter();
  const supabase = createClient();

  const [form, setForm] = useState(emptyVehicleForm);
  const [saving, setSaving] = useState(false);
  /** Set once the new vehicle exists, so a retry updates instead of inserting. */
  const [newVehicleId, setNewVehicleId] = useState<string | null>(null);
  const [status, setStatus] = useState<Notice[]>([]);

  const { vinLoading, vinError, vinSuccess, lookup } = useVinLookup(form, setForm, { askBeforeReplacing: false });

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
    if (error) setStatus([{ tone: 'fail', text: `Could not get a stock number: ${error.message}. Type one in.` }]);
  };

  useEffect(() => {
    loadNewVehicleDefaults();
  }, []);

  const u = (field: string, value: string | number | boolean | null) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  /**
   * Save the vehicle, then write its row on the intake sheet.
   *
   * `after` is where to land: 'edit' opens the listing form on the saved car,
   * 'list' goes back to inventory.
   *
   * THE SHEET APPEND NEVER BLOCKS OR ROLLS BACK THE INSERT. The vehicle record
   * is the artifact that matters; a failed append is reported and fixed by
   * saving again, which the sheet-side stock-number guard makes safe to repeat.
   */
  const handleSave = async (after: 'edit' | 'list') => {
    setSaving(true);
    setStatus([]);
    const payload = toVehiclePayload(form, new Date());

    // A failed sheet write leaves the operator on this screen to try again,
    // and the vehicle is already saved by then. Without this id the retry
    // would insert the car a second time — so the first save records it and
    // every later attempt updates.
    let vehicleId = newVehicleId;

    if (!vehicleId) {
      const { data, error } = await supabase.from('vehicles').insert(payload).select().single();
      if (error) {
        setStatus([{ tone: 'fail', text: `Not saved: ${error.message}` }]);
        setSaving(false);
        return;
      }
      if (!data) {
        setSaving(false);
        return;
      }
      vehicleId = data.id as string;
      setNewVehicleId(vehicleId);
    } else {
      const { error } = await supabase.from('vehicles').update(payload).eq('id', vehicleId);
      if (error) {
        setStatus([{ tone: 'fail', text: `Not saved: ${error.message}` }]);
        setSaving(false);
        return;
      }
    }

    await clearCacheByKey('vehicles');
    const sheet = await writeToIntakeSheet([vehicleId]);
    setStatus(sheet.lines);
    if (!sheet.ok) {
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
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <button onClick={() => router.push('/admin/inventory')} className="flex min-h-11 items-center gap-2 text-sm font-bold text-lot-muted hover:text-lot-ink">
        <ArrowLeft size={16} /> Back to Cars
      </button>
      <AcquisitionStep
        form={form}
        onChange={u}
        onDecodeVin={() => lookup(form.vin)}
        onScanVin={(vin) => { u('vin', vin); lookup(vin); }}
        vinLoading={vinLoading}
        vinError={vinError}
        vinSuccess={vinSuccess}
        saving={saving}
        status={status}
        onContinue={() => handleSave('edit')}
        onFinishLater={() => handleSave('list')}
      />
    </div>
  );
}
