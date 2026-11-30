"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Company } from "@prisma/client";
import { useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { CURRENCIES, TIMEZONES } from "@/features/company/constants";
import { completeOnboarding } from "@/features/company/settings-actions";
import { ActionForm, Input, Select, SubmitButton } from "@/components/form";
import { Card } from "@/components/ui";

export function OnboardingForm({ company, locale, services }: { company: Company; locale: string; services: { id: string; name: string }[] }) {
  const t = useT();
  const [tz, setTz] = useState(company.timezone);
  useEffect(() => {
    // Suggest the browser's timezone on first setup.
    try {
      const guess = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (guess) setTz(guess);
    } catch {}
  }, []);
  return (
    <ActionForm action={completeOnboarding} className="space-y-6">
      <Card title={`1. ${t("onboarding.business")}`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="name" label={t("auth.businessName")} defaultValue={company.name} required wrapperClass="sm:col-span-2" />
          <Input name="phone" type="tel" label={t("customers.phone")} defaultValue={company.phone ?? ""} />
          <Input name="email" type="email" label={t("customers.email")} defaultValue={company.email ?? ""} />
        </div>
      </Card>
      <Card title={`2. ${t("onboarding.region")}`}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select name="locale" label={t("settings.appLanguage")} defaultValue={locale} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))} />
          <Select name="currency" label={t("settings.currency")} defaultValue={company.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          <Select
            name="timezone"
            label={t("settings.timezone")}
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            options={Array.from(new Set([tz, ...TIMEZONES])).map((z) => ({ value: z, label: z.replace(/_/g, " ") }))}
          />
        </div>
      </Card>
      <Card title={`3. ${t("onboarding.prices")}`}>
        <p className="mb-4 text-sm text-gray-500">{t("onboarding.pricesHint")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {services.map((s) => (
            <Input key={s.id} name={`price_${s.id}`} label={s.name} inputMode="decimal" placeholder="0.00" />
          ))}
        </div>
      </Card>
      <Card title={`4. ${t("onboarding.team")}`}>
        <p className="mb-4 text-sm text-gray-500">{t("onboarding.teamHint")}</p>
        <Input name="cleanerName" label={t("settings.cleanerName")} placeholder={t("onboarding.cleanerPlaceholder")} />
      </Card>
      <div className="flex justify-end">
        <SubmitButton size="lg" icon={<ArrowRight className="h-4 w-4" />}>
          {t("onboarding.finish")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
