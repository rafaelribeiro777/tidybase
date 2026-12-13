"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale, Messages } from "./config";
import { createTranslator, type T } from "./translate";
import { makeFormatters, type Formatters } from "../format";

type I18nCtx = { locale: Locale; t: T; currency: string; fmt: Formatters };

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({
  locale,
  messages,
  currency,
  timeZone,
  children,
}: {
  locale: Locale;
  messages: Messages;
  currency: string;
  timeZone?: string;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => ({
      locale,
      t: createTranslator(locale, messages),
      currency,
      fmt: makeFormatters(locale, currency, timeZone),
    }),
    [locale, messages, currency, timeZone],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside I18nProvider");
  return v;
}

export function useT() {
  return useI18n().t;
}
