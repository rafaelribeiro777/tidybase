// Preliminary-estimate engine. EVERY amount comes from the company's own configuration:
//   • service types (base, per bedroom, per bathroom, per sq ft, minimum) — Settings → Pricing
//   • add-ons and frequency discounts — Settings → Pricing
//   • the quote rules below (cleaning-type surcharges, area charges, floors, pets, condition
//     adjustments, discount/surcharge limits) — Settings → Quotes & AI
// The AI assistant never supplies a number: it can only choose a condition level and add-ons from
// the configured list, and this module turns those choices into prices.
import { servicePriceCents, discountPct, type FrequencyDiscounts, type PricingServiceType } from "./pricing";
import { CLEANING_AREAS, CLEANING_TYPES, CONDITION_LEVELS, type CleaningArea, type CleaningType, type ConditionLevel } from "@/features/portal/portal-constants";

export type QuotePricing = {
  serviceMap: Partial<Record<CleaningType, string | null>>; // service type used for each cleaning type
  typeSurchargePct: Partial<Record<CleaningType, number>>; // e.g. deep cleaning surcharge
  areaCents: Partial<Record<CleaningArea, number>>; // extra charge when an area is selected
  perExtraFloorCents: number;
  petCents: number;
  conditionPct: Record<ConditionLevel, number>; // adjustment by property condition
  maxDiscountPct: number; // cap on the total discount
  maxSurchargePct: number; // cap on the condition adjustment
  roundToCents: number; // round the total (e.g. 500 = nearest $5)
};

export const DEFAULT_QUOTE_PRICING: QuotePricing = {
  serviceMap: {},
  typeSurchargePct: {},
  areaCents: {},
  perExtraFloorCents: 0,
  petCents: 0,
  conditionPct: { LIGHT: 0, NORMAL: 0, HEAVY: 15, VERY_HEAVY: 30 },
  maxDiscountPct: 20,
  maxSurchargePct: 30,
  roundToCents: 100,
};

const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);

export function parseQuotePricing(json: string | null | undefined): QuotePricing {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(json || "{}") ?? {};
  } catch {}
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const serviceMap: QuotePricing["serviceMap"] = {};
  const typeSurchargePct: QuotePricing["typeSurchargePct"] = {};
  for (const k of CLEANING_TYPES) {
    const s = obj(raw.serviceMap)[k];
    if (typeof s === "string" && s) serviceMap[k] = s;
    const p = obj(raw.typeSurchargePct)[k];
    if (typeof p === "number") typeSurchargePct[k] = num(p, 0, 300, 0);
  }
  const areaCents: QuotePricing["areaCents"] = {};
  for (const a of CLEANING_AREAS) {
    const c = obj(raw.areaCents)[a];
    if (typeof c === "number" && c > 0) areaCents[a] = Math.round(num(c, 0, 10_000_000, 0));
  }
  const cond = obj(raw.conditionPct);
  return {
    serviceMap,
    typeSurchargePct,
    areaCents,
    perExtraFloorCents: Math.round(num(raw.perExtraFloorCents, 0, 10_000_000, 0)),
    petCents: Math.round(num(raw.petCents, 0, 10_000_000, 0)),
    conditionPct: Object.fromEntries(CONDITION_LEVELS.map((l) => [l, num(cond[l], 0, 300, DEFAULT_QUOTE_PRICING.conditionPct[l])])) as QuotePricing["conditionPct"],
    maxDiscountPct: num(raw.maxDiscountPct, 0, 100, DEFAULT_QUOTE_PRICING.maxDiscountPct),
    maxSurchargePct: num(raw.maxSurchargePct, 0, 300, DEFAULT_QUOTE_PRICING.maxSurchargePct),
    roundToCents: Math.round(num(raw.roundToCents, 1, 100_000, DEFAULT_QUOTE_PRICING.roundToCents)),
  };
}

export type EstimateInput = {
  cleaningType: string;
  frequency: string; // request frequency (TRIWEEKLY allowed)
  bedrooms?: number | null;
  bathrooms?: number | null;
  sizeSqft?: number | null;
  floors?: number | null;
  areas: string[];
  hasPets: boolean;
};

export type EstimateItem = { kind: "SERVICE" | "ADDON" | "CUSTOM"; key: string; vars?: Record<string, string | number>; label?: string; cents: number };

export type Estimate = {
  serviceTypeId: string | null;
  serviceName: string | null;
  items: EstimateItem[];
  subtotalCents: number;
  discountPct: number;
  discountCents: number;
  totalCents: number;
  durationMin: number | null;
  conditionLevel: ConditionLevel;
  missingPricing: boolean; // the mapped service type has no prices configured
};

/** Picks the service type for a cleaning type: configured mapping, else the first active one. */
export function serviceForType(rules: QuotePricing, serviceTypes: PricingServiceType[], cleaningType: string) {
  const id = rules.serviceMap[cleaningType as CleaningType];
  return serviceTypes.find((s) => s.id === id) ?? serviceTypes[0] ?? null;
}

/** Discount for a request frequency. TRIWEEKLY uses only its own setting (0 when unset; no fallback to BIWEEKLY). */
export function frequencyDiscountPct(discounts: FrequencyDiscounts & { TRIWEEKLY?: number }, frequency: string) {
  if (frequency === "TRIWEEKLY") return typeof discounts.TRIWEEKLY === "number" ? Math.max(0, Math.min(100, discounts.TRIWEEKLY)) : 0;
  return discountPct(discounts, frequency);
}

export function computeEstimate(
  input: EstimateInput,
  rules: QuotePricing,
  serviceTypes: PricingServiceType[],
  discounts: FrequencyDiscounts & { TRIWEEKLY?: number },
  choices: { conditionLevel?: ConditionLevel | null; addOns?: { id: string; name: string; priceCents: number }[] } = {},
): Estimate {
  const st = serviceForType(rules, serviceTypes, input.cleaningType);
  const items: EstimateItem[] = [];
  // Computed amounts (base formula, percentages) are rounded to the configured step so the
  // estimate shows clean numbers; fixed charges are used exactly as configured.
  const r = Math.max(1, rules.roundToCents);
  const rnd = (c: number) => Math.round(c / r) * r;
  const facts = { bedrooms: input.bedrooms, bathrooms: input.bathrooms, sizeSqft: input.sizeSqft };
  const base = st ? rnd(servicePriceCents(st, facts)) : 0;
  if (st) items.push({ kind: "SERVICE", key: "estimate.item.base", vars: { service: st.name }, cents: base });

  const typePct = rules.typeSurchargePct[input.cleaningType as CleaningType] ?? 0;
  const typeCents = rnd((base * typePct) / 100);
  if (typeCents > 0) items.push({ kind: "CUSTOM", key: `estimate.item.type.${input.cleaningType}`, vars: { pct: typePct }, cents: typeCents });

  for (const a of input.areas) {
    const c = rules.areaCents[a as CleaningArea];
    if (c && c > 0) items.push({ kind: "CUSTOM", key: "estimate.item.area", vars: { area: a }, cents: c });
  }
  const extraFloors = Math.max(0, (input.floors ?? 1) - 1);
  if (extraFloors > 0 && rules.perExtraFloorCents > 0) items.push({ kind: "CUSTOM", key: "estimate.item.floors", vars: { count: extraFloors }, cents: extraFloors * rules.perExtraFloorCents });
  if (input.hasPets && rules.petCents > 0) items.push({ kind: "CUSTOM", key: "estimate.item.pets", cents: rules.petCents });

  const level: ConditionLevel = choices.conditionLevel && CONDITION_LEVELS.includes(choices.conditionLevel) ? choices.conditionLevel : "NORMAL";
  const condPct = Math.min(rules.conditionPct[level] ?? 0, rules.maxSurchargePct);
  const condCents = rnd(((base + typeCents) * condPct) / 100);
  if (condCents > 0) items.push({ kind: "CUSTOM", key: `estimate.item.condition.${level}`, vars: { pct: condPct }, cents: condCents });

  for (const a of choices.addOns ?? []) items.push({ kind: "ADDON", key: "estimate.item.addon", label: a.name, cents: a.priceCents });

  const subtotal = items.reduce((s, i) => s + i.cents, 0);
  const pct = Math.min(frequencyDiscountPct(discounts, input.frequency), rules.maxDiscountPct);
  const discount = Math.min(rnd((subtotal * pct) / 100), subtotal);
  const total = subtotal - discount;

  let duration: number | null = null;
  if (st) {
    const factor = (1 + typePct / 100) * (1 + condPct / 100);
    duration = Math.max(30, Math.round((st.defaultDurationMin * factor + extraFloors * 20) / 15) * 15);
  }
  return {
    serviceTypeId: st?.id ?? null,
    serviceName: st?.name ?? null,
    items,
    subtotalCents: subtotal,
    discountPct: pct,
    discountCents: discount,
    totalCents: total,
    durationMin: duration,
    conditionLevel: level,
    missingPricing: !st || (st.basePriceCents === 0 && st.perBedroomCents === 0 && st.perBathroomCents === 0 && st.perSqftCents === 0 && st.minPriceCents === 0),
  };
}

/** Official-quote frequency fields for a request frequency. */
export function quoteFrequency(frequency: string): { frequency: string; interval: number; intervalUnit: string } {
  if (frequency === "TRIWEEKLY") return { frequency: "CUSTOM", interval: 3, intervalUnit: "WEEK" };
  if (["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"].includes(frequency)) return { frequency, interval: 1, intervalUnit: "WEEK" };
  return { frequency: "ONE_TIME", interval: 1, intervalUnit: "WEEK" };
}
