"use client";

import { LanguageSwitcher } from "@/components/language-switcher";
import { setPublicLocale } from "@/features/company/auth-actions";

export function PublicLanguageSwitcher() {
  return <LanguageSwitcher onChange={setPublicLocale} />;
}
