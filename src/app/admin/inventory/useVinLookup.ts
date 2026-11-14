// VIN decode for the Buy screen and the edit page.

import { useState, type Dispatch, type SetStateAction } from 'react';
import { decodeSingleVin, type VinDecodeResult } from '@/lib/vpic';
import type { VehicleForm } from '@/lib/vehicle-payload';

/**
 * `lookup(vin)` decodes the VIN it is given, never one read from state, so a
 * scan can set the VIN and look it up in the same tick.
 *
 * `askBeforeReplacing`: on the edit page a car that already has data opens the
 * override sheet; Buy fills every field the decode returns.
 */
export function useVinLookup(
  form: VehicleForm,
  setForm: Dispatch<SetStateAction<VehicleForm>>,
  { askBeforeReplacing }: { askBeforeReplacing: boolean },
) {
  const [vinLoading, setVinLoading] = useState(false);
  const [vinError, setVinError] = useState('');
  const [vinSuccess, setVinSuccess] = useState('');
  const [overrideData, setOverrideData] = useState<VinDecodeResult | null>(null);

  const lookup = async (vin: string) => {
    if (!vin || vin.length < 11) {
      setVinError('Enter a valid VIN');
      return;
    }
    setVinLoading(true);
    setVinError('');
    setVinSuccess('');
    try {
      const result = await decodeSingleVin(vin);
      if (result.error) {
        setVinError(result.error);
        return;
      }

      const hasExistingData = askBeforeReplacing && (form.model || form.make !== 'Honda' || form.year !== '2012');

      if (hasExistingData) {
        // Let the user choose which fields to update.
        setOverrideData(result);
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
    } catch {
      setVinError('Failed to decode VIN');
    } finally {
      setVinLoading(false);
    }
  };

  const applyOverride = (selectedFields: Record<string, string>) => {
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
    setOverrideData(null);
    setVinSuccess(`✅ ${count} field${count !== 1 ? 's' : ''} updated`);
    setTimeout(() => setVinSuccess(''), 3000);
  };

  const cancelOverride = () => setOverrideData(null);

  return { vinLoading, vinError, vinSuccess, lookup, overrideData, applyOverride, cancelOverride };
}
