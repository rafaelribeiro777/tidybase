"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "./ui";

/**
 * Language selector. `onChange` persists the choice (user profile when signed in,
 * cookie on public pages); the page then re-renders fully in the new language.
 */
export function LanguageSwitcher({
  onChange,
  className,
  dark,
}: {
  onChange: (locale: Locale) => Promise<unknown>;
  className?: string;
  dark?: boolean;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={cn("flex items-center gap-2 text-sm", className)}>
      <Globe className={cn("h-4 w-4", dark ? "text-gray-300" : "text-gray-500")} aria-hidden />
      <span className="sr-only">{t("settings.language")}</span>
      <select
        value={locale}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as Locale;
          start(async () => {
            await onChange(next);
            router.refresh();
          });
        }}
        className={cn(
          "rounded-md border py-1 pl-2 pr-7 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30",
          // Solid colors: the browser reuses them for the open list.
          dark ? "border-gray-600 bg-gray-800 text-white" : "border-gray-300 bg-white text-gray-800",
        )}
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
