import type { T } from "@/lib/i18n/translate";
import type { EstimateItem } from "./quote-pricing";
import { parseJson } from "@/features/portal/portal-constants";

/** Renders an estimate line in the reader's language (items are stored as message keys). */
export function estimateItemLabel(t: T, i: EstimateItem) {
  if (i.label) return i.label;
  const vars = { ...(i.vars ?? {}) };
  if (typeof vars.area === "string") vars.area = t(`portal.areas.${vars.area}`);
  return t(i.key, vars);
}

export function parseEstimateItems(json: string | null | undefined) {
  return parseJson<EstimateItem[]>(json, []);
}
