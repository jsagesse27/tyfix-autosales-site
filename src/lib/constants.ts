// ============================================================
// TyFix — Vehicle option constants for dropdowns
// Used in both admin forms and public filters
// ============================================================

export const YEARS = Array.from({ length: 30 }, (_, i) => String(2026 - i));

export const MAKES = [
  'Acura', 'Audi', 'BMW', 'Buick', 'Cadillac', 'Chevrolet', 'Chrysler',
  'Dodge', 'Ford', 'Genesis', 'GMC', 'Honda', 'Hyundai', 'Infiniti',
  'Jaguar', 'Jeep', 'Kia', 'Land Rover', 'Lexus', 'Lincoln', 'Mazda',
  'Mercedes-Benz', 'Mercury', 'Mini', 'Mitsubishi', 'Nissan', 'Pontiac',
  'Ram', 'Saturn', 'Scion', 'Subaru', 'Suzuki', 'Tesla', 'Toyota',
  'Volkswagen', 'Volvo', 'Other',
];

export const BODY_TYPES = [
  'Sedan', 'SUV', 'Truck', 'Coupe', 'Hatchback', 'Van', 'Minivan',
  'Wagon', 'Convertible', 'Crossover',
];

export const TRANSMISSIONS = ['Automatic', 'Manual', 'CVT', 'DCT'];

export const DEFAULT_LISTING_STATUS = 'hidden';
export const STOCK_NUMBER_PREFIX = 'TF-';

export const FUEL_TYPES = ['Gasoline', 'Diesel', 'Hybrid', 'Electric', 'Flex Fuel'];

export const DRIVETRAINS = ['FWD', 'RWD', 'AWD', '4WD'];

export const CYLINDERS = ['3-Cylinder', '4-Cylinder', '5-Cylinder', '6-Cylinder', '8-Cylinder', '10-Cylinder', '12-Cylinder', 'Electric', 'Rotary'];

export const EXTERIOR_COLORS = [
  'Black', 'White', 'Silver', 'Gray', 'Red', 'Blue', 'Green', 'Brown',
  'Beige', 'Gold', 'Orange', 'Yellow', 'Purple', 'Burgundy', 'Charcoal',
  'Champagne', 'Other',
];

export const INTERIOR_COLORS = [
  'Black', 'Gray', 'Tan', 'Beige', 'Brown', 'White', 'Red', 'Blue', 'Other',
];

export const DOORS = [2, 3, 4, 5];

export const FEATURED_LABELS = [
  '', 'Just Arrived', 'Price Reduced', 'Best Deal', 'Featured', 'Low Miles', 'One Owner',
];

export const LISTING_STATUSES = [
  { value: 'active', label: '✅ Active', emoji: '✅' },
  { value: 'sold', label: '🔴 Sold', emoji: '🔴' },
  { value: 'hidden', label: '⬜ Hidden', emoji: '⬜' },
];

export const PRICE_RANGES = [
  { value: 99999, label: 'Any Price' },
  { value: 3000, label: 'Under $3,000' },
  { value: 4000, label: 'Under $4,000' },
  { value: 5000, label: 'Under $5,000' },
  { value: 6000, label: 'Under $6,000' },
  { value: 7000, label: 'Under $7,000' },
  { value: 7500, label: 'Under $7,500' },
  { value: 10000, label: 'Under $10,000' },
  { value: 15000, label: 'Under $15,000' },
];

export const MILEAGE_RANGES = [
  { value: 999999, label: 'Any Mileage' },
  { value: 25000, label: 'Under 25,000' },
  { value: 50000, label: 'Under 50,000' },
  { value: 75000, label: 'Under 75,000' },
  { value: 100000, label: 'Under 100,000' },
  { value: 125000, label: 'Under 125,000' },
  { value: 150000, label: 'Under 150,000' },
  { value: 200000, label: 'Under 200,000' },
];

export const YEAR_RANGES = [
  { value: 0, label: 'Any Year' },
  { value: 2024, label: '2024+' },
  { value: 2022, label: '2022+' },
  { value: 2020, label: '2020+' },
  { value: 2018, label: '2018+' },
  { value: 2015, label: '2015+' },
  { value: 2012, label: '2012+' },
  { value: 2010, label: '2010+' },
  { value: 2005, label: '2005+' },
];

// ============================================================
// TyFix Auto Sales — the dealership's own contact number.
// The site_settings row (admin panel) is authoritative. These are the
// fallbacks used when that read fails, and the value for the few surfaces
// that render before settings are available.
// Keep NAP character-identical with GBP, Yelp, Cars.com and BBB.
// ============================================================

export const PHONE_DISPLAY = '(929) 822-6401';
export const PHONE_DIGITS = '9298226401';
export const LOT_ADDRESS = '183 Bay 53rd St, Brooklyn, NY 11214';
export const CONTACT_EMAIL = 'support@tyfixautosales.com';

// ============================================================
// Acquisition — the buy side of a car.
// Sources are seeded from Ty's own intake sheet, ordered by measured volume
// across 195 vehicles (2026-09-06), so the dropdown reads back what he
// already writes rather than asking him to learn new names. The form keeps a
// free-text fallback: a new auction house must not need a deploy.
// ============================================================

export const ACQUISITION_SOURCES = [
  'Adesa li',
  'Nepa',
  'Mike wholesale',
  'Police auction',
  'Sonny',
  'John wholesale',
  'Ig client',
  'Showtime tow',
  'Marketplace',
];

// Title Status and Title On Hand? are mixed up in the historical rows —
// Title Status holds Clean/Rebuilt/Auction Papers but also Yes and No. New
// rows stay clean because this is a dropdown and Title On Hand? is a boolean.
// The old rows are left alone unless Ty asks.
export const TITLE_STATUSES = ['Clean', 'Rebuilt', 'Salvage', 'Auction Papers'];

// Whose car it is. The VALUE is what the database and its CHECK constraint
// know; the LABEL is what Ty reads in the sheet's Owner column. Default is
// Ty because every legacy row is his.
export const VEHICLE_OWNERS = [
  { value: 'tyfix', label: 'Ty' },
  { value: 'suave', label: 'Suave' },
] as const;
export const DEFAULT_VEHICLE_OWNER = 'tyfix';
