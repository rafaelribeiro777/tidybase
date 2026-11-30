// Cleaning-supply comparison helpers.
//
// IMPORTANT: Tidybase never invents retailer prices. Prices come from one of:
//   - MANUAL: the owner typed what they saw (with the date they checked it),
//   - DEMO:   clearly-labelled illustrative sample data (demo workspace only),
//   - an authorized retailer integration registered in LIVE_PROVIDERS below.
// When no live integration is configured, the UI shows retailer search links instead.

export const RETAILERS = ["WALMART", "AMAZON", "HOME_DEPOT", "LOWES", "COSTCO", "TARGET", "OTHER"] as const;
export type Retailer = (typeof RETAILERS)[number];

export const RETAILER_NAMES: Record<Retailer, string> = {
  WALMART: "Walmart",
  AMAZON: "Amazon",
  HOME_DEPOT: "The Home Depot",
  LOWES: "Lowe's",
  COSTCO: "Costco",
  TARGET: "Target",
  OTHER: "Other",
};

const SEARCH_URLS: Partial<Record<Retailer, (q: string) => string>> = {
  WALMART: (q) => `https://www.walmart.com/search?q=${encodeURIComponent(q)}`,
  AMAZON: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
  HOME_DEPOT: (q) => `https://www.homedepot.com/s/${encodeURIComponent(q)}`,
  LOWES: (q) => `https://www.lowes.com/search?searchTerm=${encodeURIComponent(q)}`,
  COSTCO: (q) => `https://www.costco.com/CatalogSearch?keyword=${encodeURIComponent(q)}`,
  TARGET: (q) => `https://www.target.com/s?searchTerm=${encodeURIComponent(q)}`,
};

export function retailerSearchLinks(q: string) {
  return (Object.keys(SEARCH_URLS) as Retailer[]).map((r) => ({ retailer: r, name: RETAILER_NAMES[r], url: SEARCH_URLS[r]!(q) }));
}

export const SUPPLY_CATEGORIES = [
  "ALL_PURPOSE",
  "DISINFECTANT",
  "GLASS",
  "FLOOR",
  "MICROFIBER",
  "PAPER_TOWELS",
  "MOPS",
  "GLOVES",
  "TRASH_BAGS",
  "SPONGES",
  "BRUSHES",
  "VACUUM",
  "OTHER",
] as const;

export const UNITS = ["fl_oz", "gal", "qt", "l", "ml", "oz", "lb", "g", "kg", "count", "rolls", "sheets", "pack"] as const;
type Family = "volume" | "weight" | "count";
const UNIT_INFO: Record<string, { family: Family; factor: number }> = {
  fl_oz: { family: "volume", factor: 1 },
  gal: { family: "volume", factor: 128 },
  qt: { family: "volume", factor: 32 },
  l: { family: "volume", factor: 33.814 },
  ml: { family: "volume", factor: 0.033814 },
  oz: { family: "weight", factor: 1 },
  lb: { family: "weight", factor: 16 },
  g: { family: "weight", factor: 0.035274 },
  kg: { family: "weight", factor: 35.274 },
  count: { family: "count", factor: 1 },
  rolls: { family: "count", factor: 1 },
  sheets: { family: "count", factor: 1 },
  pack: { family: "count", factor: 1 },
};

export const BASE_UNIT: Record<Family, "fl_oz" | "oz" | "count"> = { volume: "fl_oz", weight: "oz", count: "count" };

/** Price per base unit (per fl oz / per oz / per item), in cents. Null if not calculable. */
export function unitPrice(priceCents: number | null, packageSize: number | null, unit: string | null) {
  if (priceCents == null || !packageSize || packageSize <= 0 || !unit) return null;
  const info = UNIT_INFO[unit];
  if (!info) return null;
  const base = packageSize * info.factor;
  return { cents: priceCents / base, baseUnit: unit === "rolls" || unit === "sheets" ? unit : BASE_UNIT[info.family], family: info.family };
}

export function totalPrice(priceCents: number | null, shippingCents: number | null) {
  if (priceCents == null) return null;
  return priceCents + (shippingCents ?? 0);
}

/** Authorized live-data integrations. Add a provider here once API credentials are approved. */
export interface LiveProvider {
  retailer: Retailer;
  isConfigured(): boolean;
  search(query: string): Promise<
    {
      name: string;
      priceCents: number | null;
      packageSize: number | null;
      unit: string | null;
      url: string;
      imageUrl?: string;
      availability?: string;
      shippingCents?: number | null;
    }[]
  >;
}

export const LIVE_PROVIDERS: LiveProvider[] = [
  // e.g. a Walmart Affiliate API or Amazon Product Advertising API client.
  // Intentionally empty: no unauthorized scraping, no fabricated prices.
];

export function liveProvidersConfigured() {
  return LIVE_PROVIDERS.filter((p) => p.isConfigured());
}
