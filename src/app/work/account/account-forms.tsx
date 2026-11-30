"use client";

import { useT } from "@/lib/i18n/client";
import { changePassword, setUserLocale, signOutEverywhere } from "@/features/company/settings-actions";
import { ActionButton, ActionForm, Input, SubmitButton } from "@/components/form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card } from "@/components/ui";

export function PasswordForm() {
  const t = useT();
  return (
    <ActionForm action={changePassword} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
      <Input name="current" type="password" label={t("settings.currentPassword")} autoComplete="current-password" required />
      <Input name="next" type="password" label={t("settings.newPassword")} hint={t("auth.passwordHint")} autoComplete="new-password" required />
      <Input name="confirm" type="password" label={t("settings.confirmPassword")} autoComplete="new-password" required />
      <div className="flex justify-end sm:col-span-3">
        <SubmitButton>{t("settings.updatePassword")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function WorkAccountForms() {
  const t = useT();
  return (
    <>
      <Card title={t("settings.language")}>
        <LanguageSwitcher onChange={setUserLocale} />
      </Card>
      <Card title={t("settings.changePassword")}>
        <PasswordForm />
      </Card>
      <Card title={t("settings.security")}>
        <p className="mb-3 text-sm text-gray-500">{t("settings.signOutEverywhereHint")}</p>
        <ActionButton action={async () => signOutEverywhere()} variant="danger" confirm={t("settings.signOutEverywhereConfirm")}>
          {t("settings.signOutEverywhere")}
        </ActionButton>
      </Card>
    </>
  );
}
