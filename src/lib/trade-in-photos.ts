// Trade-in photos: the rules shared by the public form, the two API routes
// and the admin. No app imports, so trade-in-photos.selfcheck.mts runs under
// bare node.
//
// The browser never names a file. It asks /api/trade-in/photos for N upload
// tokens, the server picks the folder (a fresh UUID) and the names (0.jpg to
// N-1.jpg), and /api/trade-in lists that folder itself before saving the
// lead. The bucket is private; see 20261012_01_trade_in_photos_bucket.sql.

export const TRADE_IN_PHOTO_BUCKET = 'trade-in-photos';

/** Single digit file names (0.jpg to 9.jpg) depend on this staying at 10. */
export const MAX_TRADE_IN_PHOTOS = 10;

/** How long a thumbnail link in the admin lead popup works. */
export const SIGNED_VIEW_SECONDS = 60 * 60;

/** Shown on the form as shots to take. At least one photo is required; these are guidance, not slots. */
export const EXTERIOR_SHOTS = ['Front', 'Rear', 'Driver side', 'Passenger side', 'Any damage'];
export const INTERIOR_SHOTS = ['Dashboard with mileage', 'Front seats', 'Back seats'];

/**
 * Every photo leaves the browser as a JPEG under ~0.5 MB. The bucket rejects
 * anything that isn't image/jpeg or is over 1 MB.
 * useWebWorker: false for the same reason as VinScannerButton: the blob
 * worker failed in production bundles.
 */
export const COMPRESSION = {
  maxSizeMB: 0.5,
  maxWidthOrHeight: 1600,
  fileType: 'image/jpeg',
  useWebWorker: false,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_NAME = /^[0-9]\.jpg$/;

export function isSubmissionId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

export function photoPath(submissionId: string, n: number): string {
  return `${submissionId}/${n}.jpg`;
}

/**
 * Turn a storage listing of one submission folder into the paths saved on
 * the lead. Anything the token route could not have issued is dropped.
 */
export function photoPathsFrom(submissionId: string, names: string[]): string[] {
  return names
    .filter((n) => PHOTO_NAME.test(n))
    .map((n) => Number(n[0]))
    .sort((a, b) => a - b)
    .slice(0, MAX_TRADE_IN_PHOTOS)
    .map((n) => photoPath(submissionId, n));
}

/** The photo paths saved on a lead, or none. Tolerates any extra_data shape. */
export function leadPhotoPaths(extraData: unknown): string[] {
  const photos = (extraData as { photos?: unknown } | null | undefined)?.photos;
  return Array.isArray(photos) ? photos.filter((p): p is string => typeof p === 'string') : [];
}
