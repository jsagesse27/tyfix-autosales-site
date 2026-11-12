/** A bought car still hidden from the site because it has no asking price or no photos ("To list"). */
export const needsListing = (v: { listing_status: string; price: number | null; photos?: unknown[] | null }) =>
  v.listing_status === 'hidden' && (!v.price || (v.photos?.length ?? 0) === 0);
