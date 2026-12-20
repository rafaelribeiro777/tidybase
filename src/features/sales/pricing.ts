// Owner-configurable pricing. Nothing here assumes a market rate: every number comes from the
// company's own service types, add-ons and frequency discounts (Settings → Pricing).

export type PricingServiceType = {
  id: string;
  name: string;
  basePriceCents: number;
  perBedroomCents: number;
  perBathroomCents: number;
  perSqftCents: number;
  minPriceCents: number;
  defaultDurationMin: number;
};

export type PropertyFacts = { bedrooms?: number | null; bathrooms?: number | null; sizeSqft?: number | null };

export function servicePriceCents(st: PricingServiceType, p: PropertyFacts) {
  const raw =
    st.basePriceCents +
    (p.bedrooms ?? 0) * st.perBedroomCents +
    (p.bathrooms ?? 0) * st.perBathroomCents +
    (p.sizeSqft ?? 0) * st.perSqftCents;
  return Math.max(Math.round(raw), st.minPriceCents);
}

export type FrequencyDiscounts = Partial<Record<"WEEKLY" | "BIWEEKLY" | "MONTHLY" | "CUSTOM", number>>;

export function parseDiscounts(json: string | null | undefined): FrequencyDiscounts {
  try {
    const v = JSON.parse(json || "{}");
    return typeof v === "object" && v ? v : {};
  } catch {
    return {};
  }
}

export function discountPct(discounts: FrequencyDiscounts, frequency: string) {
  const v = discounts[frequency as keyof FrequencyDiscounts];
  return typeof v === "number" && v > 0 ? Math.min(v, 100) : 0;
}

export type LineItem = { kind?: string; description: string; quantity: number; unitPriceCents: number };

export function sumItems(items: LineItem[]) {
  return items.reduce((s, i) => s + Math.round(i.quantity * i.unitPriceCents), 0);
}

export function invoiceTotals(items: LineItem[], discountCents: number, taxRatePct: number) {
  const subtotal = sumItems(items);
  // Between 0 and the subtotal, also when the subtotal is negative (never a negative discount).
  const discount = Math.max(0, Math.min(discountCents, Math.max(subtotal, 0)));
  const tax = Math.round(((subtotal - discount) * Math.max(0, taxRatePct)) / 100);
  return { subtotal, discount, tax, total: subtotal - discount + tax };
}
