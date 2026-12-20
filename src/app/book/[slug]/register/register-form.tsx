"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { registerCustomer } from "@/features/portal/portal-auth-actions";
import { ActionForm, Input, Select, SubmitButton } from "@/components/form";
import { AddressFields } from "@/features/customers/address-fields";
import { PhotoPicker } from "@/features/portal/photo-picker";

export function RegisterForm({ slug, locale, next, geocoding }: { slug: string; locale: string; next: string; geocoding: boolean }) {
  const t = useT();
  const [showOptional, setShowOptional] = useState(false);
  return (
    <ActionForm action={registerCustomer} className="space-y-6">
      <input type="hidden" hidden name="slug" value={slug} />
      <input type="hidden" hidden name="next" value={next} />
      {/* Honeypot: hidden from people, filled by bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" hidden aria-hidden />

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.auth.aboutYou")}</h2>
        <Input name="name" label={t("portal.profile.fullName")} autoComplete="name" required />
        <Input name="phone" type="tel" label={t("customers.phone")} autoComplete="tel" inputMode="tel" required hint={t("portal.auth.phoneHint")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="password" type="password" label={t("auth.password")} autoComplete="new-password" required hint={t("validation.passwordLength")} />
          <Input name="confirm" type="password" label={t("portal.auth.confirmPassword")} autoComplete="new-password" required />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.auth.serviceAddress")}</h2>
        <AddressFields prefix="a_" geocoding={geocoding} />
      </section>

      <section className="space-y-4">
        {!showOptional ? (
          <button type="button" onClick={() => setShowOptional(true)} className="text-sm font-medium text-brand-700 hover:underline">
            + {t("portal.auth.addOptional")}
          </button>
        ) : (
          <>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.auth.optional")}</h2>
            <Input name="email" type="email" label={t("customers.email")} autoComplete="email" hint={t("portal.auth.emailHint")} />
            <PhotoPicker name="photo" label={t("portal.profile.photo")} />
          </>
        )}
        <Select
          name="locale"
          label={t("portal.profile.language")}
          defaultValue={locale}
          options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))}
        />
      </section>

      <SubmitButton size="lg" className="w-full" icon={<UserPlus className="h-4 w-4" />}>
        {t("portal.auth.createAccount")}
      </SubmitButton>
      <p className="text-center text-xs text-gray-500">{t("portal.auth.privacy")}</p>
    </ActionForm>
  );
}
