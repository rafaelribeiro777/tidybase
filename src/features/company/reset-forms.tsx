"use client";

import { useState } from "react";
import { ActionForm, Input, SubmitButton } from "@/components/form";
import { Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { requestPasswordReset, resetPassword } from "./reset-actions";

export function ForgotForm({ slug }: { slug?: string }) {
  const t = useT();
  const [sent, setSent] = useState(false);
  if (sent) return <Notice tone="success">{t("auth.resetSent")}</Notice>;
  return (
    <ActionForm action={requestPasswordReset} silent onSuccess={() => setSent(true)} className="space-y-4">
      {slug && <input type="hidden" hidden name="slug" value={slug} />}
      <Input name="email" type="email" label={t("auth.email")} autoComplete="email" required />
      <SubmitButton className="w-full">{t("auth.resetSend")}</SubmitButton>
    </ActionForm>
  );
}

export function ResetForm({ token, slug }: { token: string; slug?: string }) {
  const t = useT();
  return (
    <ActionForm action={resetPassword} className="space-y-4">
      <input type="hidden" hidden name="token" value={token} />
      {slug && <input type="hidden" hidden name="slug" value={slug} />}
      <Input name="password" type="password" label={t("settings.newPassword")} hint={t("auth.passwordHint")} autoComplete="new-password" required />
      <Input name="confirm" type="password" label={t("settings.confirmPassword")} autoComplete="new-password" required />
      <SubmitButton className="w-full">{t("settings.updatePassword")}</SubmitButton>
    </ActionForm>
  );
}
