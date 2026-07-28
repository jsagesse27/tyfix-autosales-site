import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Signed URLs for the private `bill-of-sales` bucket.
 *
 * The bucket used to be public, which meant buyer ID photos and signed bills
 * of sale were downloadable by anyone who knew (or guessed) a path. It's now
 * private, so every link has to be signed.
 *
 * 90 days matches how these are actually used: a buyer opens the emailed link
 * days or weeks after purchase. Admins can re-send a fresh link any time.
 */
export const BILL_URL_TTL_SECONDS = 90 * 24 * 60 * 60;

const BUCKET = 'bill-of-sales';

/**
 * Recover a storage path from a URL previously stored in the database.
 *
 * Rows written while the bucket was public hold a full public URL
 * (.../object/public/bill-of-sales/<path>) rather than a bare path. New rows
 * store the path directly. Handles both, plus already-bare paths.
 */
export function storagePathFromUrl(urlOrPath: string | null): string | null {
  if (!urlOrPath) return null;

  const marker = `/${BUCKET}/`;
  const idx = urlOrPath.indexOf(marker);
  if (idx === -1) {
    // Already a bare path, or something we don't recognise.
    return urlOrPath.startsWith('http') ? null : urlOrPath;
  }
  return urlOrPath.slice(idx + marker.length);
}

/**
 * Sign many paths in one request.
 *
 * Returns a path -> signed URL map. Paths that fail to sign are omitted
 * rather than throwing, so one bad row can't blank the whole file cabinet.
 */
export async function signBillPaths(
  supabase: SupabaseClient,
  paths: (string | null)[],
  expiresIn: number = BILL_URL_TTL_SECONDS
): Promise<Record<string, string>> {
  const valid = paths.filter((p): p is string => !!p);
  if (valid.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(valid, expiresIn);

  if (error || !data) return {};

  const map: Record<string, string> = {};
  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      map[entry.path] = entry.signedUrl;
    }
  }
  return map;
}

/** Sign a single path. Returns null if it can't be signed. */
export async function signBillPath(
  supabase: SupabaseClient,
  path: string | null,
  expiresIn: number = BILL_URL_TTL_SECONDS
): Promise<string | null> {
  if (!path) return null;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, expiresIn);

  if (error || !data) return null;
  return data.signedUrl;
}
