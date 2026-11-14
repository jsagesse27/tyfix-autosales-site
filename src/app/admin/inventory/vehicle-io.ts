// Browser-side helpers shared by the three car screens: edit (`[id]`), Buy (`new`) and Batch Add (`batch`).
// Imported only by client pages.

import imageCompression from 'browser-image-compression';
import type { createClient } from '@/lib/supabase/client';
import type { Notice } from '@/components/admin/Notices';

type Supabase = ReturnType<typeof createClient>;

export const compressImage = async (file: File) => {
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

/** Compress, upload and record one photo. True only if both the file and its row were saved. */
export async function uploadVehiclePhoto(supabase: Supabase, vehicleId: string, rawFile: File, sortOrder: number): Promise<boolean> {
  const file = await compressImage(rawFile);
  const fileName = `${vehicleId}/${Date.now()}_${file.name}`;
  const { error: uploadError } = await supabase.storage.from('vehicle-photos').upload(fileName, file);
  if (uploadError) return false;
  const { data: urlData } = supabase.storage.from('vehicle-photos').getPublicUrl(fileName);
  const { error: rowError } = await supabase.from('vehicle_photos').insert({
    vehicle_id: vehicleId,
    storage_path: fileName,
    public_url: urlData.publicUrl,
    sort_order: sortOrder,
  });
  return !rowError;
}

/**
 * Append the intake-sheet rows for vehicles that are already saved.
 *
 * `ok` says whether the sheet now holds every one of them. Only ids are sent;
 * the route re-reads the money from Supabase, so nothing the browser says
 * about a purchase price can reach Ty's book of record.
 *
 * A skip is not a failure — it means the car was already on the sheet, which
 * is the correct answer when someone saves twice. It is still reported.
 * Nothing here is allowed to fail silently: a sheet write that says nothing
 * is indistinguishable from one that worked.
 */
export async function writeToIntakeSheet(
  vehicleIds: string[],
  retryHint = 'Save again to retry. It will not create a duplicate row.',
): Promise<{ ok: boolean; lines: Notice[] }> {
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
    const lines: Notice[] = [
      ...(appended.length
        ? [{ tone: 'ok' as const, text: `Intake sheet: ${appended.map((a) => `${a.stockNumber} → row ${a.row}`).join(', ')}` }]
        : []),
      // "already matched" rather than silence: a sync that changed nothing
      // still ran, and must say so.
      ...updated.map((up) => ({
        tone: 'ok' as const,
        text: `Intake sheet updated: ${up.stockNumber} → row ${up.row} (${
          up.cells ? `${up.cells} cell${up.cells === 1 ? '' : 's'}` : 'already matched'
        })`,
      })),
      ...skipped.map((sk) => ({ tone: 'warn' as const, text: `${sk.stockNumber || 'a vehicle'}: ${sk.reason}` })),
    ];
    return { ok: skipped.length === 0, lines };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
    return {
      ok: false,
      lines: [
        { tone: 'fail', text: `The vehicle was saved, but the intake sheet was not updated: ${reason}` },
        { tone: 'warn', text: retryHint },
      ],
    };
  }
}
