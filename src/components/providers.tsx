"use client";

import { Suspense } from "react";
import { I18nProvider } from "@/lib/i18n/client";
import type { Locale, Messages } from "@/lib/i18n/config";
import { FlashToast, ToastProvider } from "./toast";

export function Providers({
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
  return (
    <I18nProvider locale={locale} messages={messages} currency={currency} timeZone={timeZone}>
      <ToastProvider>
        <Suspense fallback={null}>
          <FlashToast />
        </Suspense>
        {children}
      </ToastProvider>
    </I18nProvider>
  );
}
