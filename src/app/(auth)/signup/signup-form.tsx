"use client";

import { ActionForm, Input, SubmitButton } from "@/components/form";
import { useT } from "@/lib/i18n/client";
import { signup } from "@/features/company/auth-actions";

export function SignupForm() {
  const t = useT();
  return (
    <ActionForm action={signup} className="space-y-4">
      <Input name="name" label={t("auth.yourName")} autoComplete="name" required />
      <Input name="businessName" label={t("auth.businessName")} autoComplete="organization" required />
      <Input name="email" type="email" label={t("auth.email")} autoComplete="email" required />
      <Input name="password" type="password" label={t("auth.password")} hint={t("auth.passwordHint")} autoComplete="new-password" required />
      <SubmitButton size="lg" className="w-full">{t("auth.createAccount")}</SubmitButton>
    </ActionForm>
  );
}
