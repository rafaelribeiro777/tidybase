import { MESSAGES, toLocale, type Locale, type Messages } from "./config";

export type TranslateVars = Record<string, string | number>;
export type T = (key: string, vars?: TranslateVars) => string;

function lookup(messages: unknown, key: string): string | undefined {
  let cur: unknown = messages;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

export function createTranslator(locale: Locale | string, messages?: Messages): T {
  const loc = toLocale(locale);
  const dict = messages ?? MESSAGES[loc];
  return (key, vars) => {
    // Fall back to English, then to the key itself, so a missing string never breaks a page.
    let str = lookup(dict, key) ?? lookup(MESSAGES.en, key) ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, String(v));
    }
    return str;
  };
}
