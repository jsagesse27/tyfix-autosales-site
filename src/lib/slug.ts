/**
 * Generate a URL-safe slug from vehicle data.
 * Format: "2019-toyota-camry-le-tf001"
 */
export function generateVehicleSlug(vehicle: {
  year: string;
  make: string;
  model: string;
  trim?: string | null;
  stock_number?: string | null;
}): string {
  const parts = [
    vehicle.year,
    vehicle.make,
    vehicle.model,
    vehicle.trim,
    vehicle.stock_number,
  ];

  let slug = parts
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // Append a short random suffix to guarantee uniqueness when stock_number
  // is missing (two "2013-nissan-altima" entries would otherwise collide on
  // the UNIQUE constraint).
  if (!vehicle.stock_number) {
    const suffix = Math.random().toString(36).slice(2, 6);
    slug = `${slug}-${suffix}`;
  }

  return slug.slice(0, 75); // Keep URLs under 75 characters
}

/**
 * Get the VDP URL for a vehicle.
 * Uses slug if available, falls back to UUID.
 */
export function getVehicleUrl(vehicle: {
  id: string;
  slug?: string | null;
}): string {
  if (vehicle.slug) {
    return `/inventory/${vehicle.slug}`;
  }
  return `/vehicles/${vehicle.id}`;
}
