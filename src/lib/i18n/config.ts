import en from "@/messages/en.json";
import es from "@/messages/es.json";
import pt from "@/messages/pt.json";
import enPortal from "@/messages/portal/en.json";
import esPortal from "@/messages/portal/es.json";
import ptPortal from "@/messages/portal/pt.json";
import enTraining from "@/messages/training/en.json";
import esTraining from "@/messages/training/es.json";
import ptTraining from "@/messages/training/pt.json";

/**
 * To add a language: create src/messages/<code>.json, src/messages/portal/<code>.json and
 * src/messages/training/<code>.json with the same keys as the English files, then register it here.
 * Nothing else in the app needs to change. The portal and training files are deep-merged into the
 * main dictionary, so a namespace may be split across files.
 */
export const LOCALES = ["en", "es", "pt"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "tb_locale";

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
};

/** BCP-47 tags used for Intl date/number/currency formatting. */
export const LOCALE_TAGS: Record<Locale, string> = {
  en: "en-US",
  es: "es-US",
  pt: "pt-BR",
};

type Dict = { [k: string]: string | Dict };

function deepMerge(a: Dict, b: Dict): Dict {
  const out: Dict = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    out[k] = cur && typeof cur === "object" && typeof v === "object" ? deepMerge(cur, v) : v;
  }
  return out;
}

export type Messages = typeof en & typeof enPortal & typeof enTraining;
export const MESSAGES: Record<Locale, Messages> = {
  en: deepMerge(deepMerge(en, enPortal), enTraining) as Messages,
  es: deepMerge(deepMerge(es, esPortal), esTraining) as Messages,
  pt: deepMerge(deepMerge(pt, ptPortal), ptTraining) as Messages,
};

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function toLocale(v: unknown): Locale {
  return isLocale(v) ? v : DEFAULT_LOCALE;
}
