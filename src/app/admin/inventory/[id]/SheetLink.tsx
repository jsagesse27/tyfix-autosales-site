'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Links this vehicle's stock number to its row in Ty's intake sheet.
 *
 * PICK, DO NOT GUESS. Ty logs a car in the sheet when he buys it and the site
 * listing follows a few days later, so the row already exists and the only
 * question is which one. The historical backfill had to infer that from year,
 * make, model and mileage, and on the 13 hardest cases it proposed the wrong
 * row 3 times. Here a human is already holding the paperwork, so the list is
 * shown unranked and newest-first and the person chooses. That is what makes
 * the link exact rather than probable.
 */

type IntakeRow = {
  row: number;
  label: string;
  year: string;
  make: string;
  model: string;
  miles: string;
  purchaseDate: string;
  stockNumber: string;
};

export default function SheetLink({ stockNumber }: { stockNumber: string }) {
  const [linked, setLinked] = useState<IntakeRow | null>(null);
  const [rows, setRows] = useState<IntakeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/sheet/rows?stock=${encodeURIComponent(stockNumber)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not read the intake sheet.');
      setLinked(data.linked);
      setRows(data.rows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the intake sheet.');
    } finally {
      setLoading(false);
    }
  }, [stockNumber]);

  useEffect(() => {
    if (stockNumber) load();
    else setLoading(false);
  }, [stockNumber, load]);

  const link = async (row: number) => {
    setSaving(row);
    setError('');
    try {
      const res = await fetch('/api/sheet/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ row, stockNumber }),
      });
      const data = await res.json();
      // A 409 means the sheet changed under us — Ty types in it all day.
      // Reloading shows the current truth instead of leaving a stale list up.
      if (!res.ok) throw new Error(data.error || 'Could not write to the sheet.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write to the sheet.');
      await load();
    } finally {
      setSaving(null);
    }
  };

  if (!stockNumber) {
    return (
      <div className="rounded border border-gray-200 p-4 text-sm text-gray-500">
        Give this vehicle a stock number to link it to the intake sheet.
      </div>
    );
  }

  return (
    <div className="rounded border border-gray-200 p-4">
      <h3 className="font-medium">Intake sheet</h3>

      {loading && <p className="mt-2 text-sm text-gray-500">Reading the sheet…</p>}

      {error && (
        <div className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={load} className="underline">
            Try again
          </button>
        </div>
      )}

      {!loading && linked && (
        <p className="mt-2 text-sm text-green-700">
          {stockNumber} is on row {linked.row} — {linked.year} {linked.make} {linked.model}
          {linked.miles ? `, ${linked.miles}` : ''}
          {linked.purchaseDate ? `, bought ${linked.purchaseDate}` : ''}.
        </p>
      )}

      {!loading && !linked && (
        <>
          <p className="mt-2 text-sm text-gray-600">
            {stockNumber} is not on the sheet yet. Pick the row for this car — most
            recent purchases first.
          </p>
          {rows.length === 0 && (
            <p className="mt-2 text-sm text-gray-500">
              Every row on the sheet already has a stock number. If this car is not
              on the sheet, add it there first.
            </p>
          )}
          <ul className="mt-3 divide-y divide-gray-100">
            {rows.map((r) => (
              <li key={r.row} className="flex items-center justify-between gap-3 py-2">
                <span className="text-sm">
                  <span className="text-gray-400">row {r.row}</span>{' '}
                  {r.year} {r.make} {r.model}
                  {r.miles ? `, ${r.miles}` : ''}
                  {r.purchaseDate ? (
                    <span className="text-gray-500"> · bought {r.purchaseDate}</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={() => link(r.row)}
                  disabled={saving !== null}
                  className="shrink-0 rounded bg-gray-900 px-3 py-1 text-xs text-white disabled:opacity-50"
                >
                  {saving === r.row ? 'Linking…' : 'This one'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
