// Server-only: Ask's two tools. Data is loaded once per question and never
// written. The leads list is built from named columns only (Decision 3):
// never message, notes, extra_data, lead_activity.body, names or phones.
import { tool } from 'ai';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getLedger } from '@/lib/ledger';
import { toFacts } from '@/lib/ledger-rules';
import { nyDateKey } from '@/lib/ny-time';
import { lookupSchema, runLookup, toAskCars, toAskLeads, LookupError, VOCABULARY, type AskRecord, type LeadRow } from './engine';

const MONTH_FIELDS = new Set(['purchaseMonth', 'soldMonth', 'createdMonth']);

type Data = { cars: AskRecord[]; leads: AskRecord[]; dataSource: 'sheet' | 'snapshot' | 'unavailable'; readAt: string | null };

async function loadData(): Promise<Data> {
  const db = createAdminClient();
  const [ledger, leadsRes] = await Promise.all([
    getLedger().catch(() => null),
    db
      .from('leads')
      .select('lead_type, status, created_at, lost_reason, vehicle:vehicles(make, model), activity:lead_activity(kind, created_at)')
      .order('created_at', { ascending: false })
      .limit(2000),
  ]);
  if (leadsRes.error) console.error('Ask leads read failed:', leadsRes.error.message);
  return {
    cars: ledger ? toAskCars(ledger.cars.map(toFacts), nyDateKey(new Date())) : [],
    leads: toAskLeads((leadsRes.data ?? []) as LeadRow[]),
    dataSource: ledger?.source ?? 'unavailable',
    readAt: ledger?.readAt ?? null,
  };
}

/** Fresh tools per request, sharing one data load across the model's steps. */
export function askTools() {
  let data: Promise<Data> | null = null;
  const load = () => (data ??= loadData());

  return {
    ask_lookup: tool({
      description:
        'Run one lookup over the cars on Ty’s intake sheet or the sales leads, and get back the figures. Every number you state must come from a result of this tool.',
      inputSchema: lookupSchema,
      execute: async (spec) => {
        const d = await load();
        if (spec.dataset === 'cars' && d.dataSource === 'unavailable') {
          return { error: 'Ty’s sheet is unreachable and there is no saved copy yet.' };
        }
        try {
          const r = runLookup(spec, d);
          const groupBy = spec.groupBy ?? [];
          // A chart only when it helps: one grouping, 3 to 24 groups. Months draw as a line.
          const chart =
            groupBy.length === 1 && r.rows.length >= 3 && r.rows.length <= 24
              ? { kind: MONTH_FIELDS.has(groupBy[0]) ? ('line' as const) : ('bar' as const) }
              : null;
          return {
            ...r,
            chart,
            dataSource: spec.dataset === 'cars' ? d.dataSource : 'database',
            readAt: spec.dataset === 'cars' ? d.readAt : null,
          };
        } catch (e) {
          if (e instanceof LookupError) return { error: e.message };
          throw e;
        }
      },
    }),
    list_fields: tool({
      description: 'Describe the fields, measures and filters ask_lookup accepts.',
      inputSchema: z.object({}),
      execute: async () => ({ vocabulary: VOCABULARY }),
    }),
  };
}
