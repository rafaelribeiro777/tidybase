"use client";

import Link from "next/link";
import { LogIn, Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { loginCustomer, loginDemoCustomer } from "@/features/portal/portal-auth-actions";
import { ActionButton, ActionForm, Input, SubmitButton } from "@/components/form";

export function CustomerLoginForm({ slug, next, demo, canReset }: { slug: string; canReset: boolean; next: string; demo: boolean }) {
  const t = useT();
  return (
    <div className="space-y-5">
      <ActionForm action={loginCustomer} className="space-y-4">
        <input type="hidden" hidden name="slug" value={slug} />
        <input type="hidden" hidden name="next" value={next} />
        <Input name="login" label={t("portal.auth.phoneOrEmail")} autoComplete="username" required />
        <Input name="password" type="password" label={t("auth.password")} autoComplete="current-password" required />
        {canReset && (
          <Link href={`/book/${slug}/forgot`} className="block text-right text-sm font-medium text-brand-700 hover:underline">
            {t("auth.forgotPassword")}
          </Link>
        )}
        <SubmitButton size="lg" className="w-full" icon={<LogIn className="h-4 w-4" />}>
          {t("portal.landing.signIn")}
        </SubmitButton>
      </ActionForm>
      {demo && (
        <div className="border-t border-gray-100 pt-5 text-center">
          <ActionButton action={loginDemoCustomer} fields={{ slug }} variant="secondary" size="md" className="w-full" icon={<Sparkles className="h-4 w-4" />}>
            {t("portal.auth.demoButton")}
          </ActionButton>
          <p className="mt-2 text-xs text-gray-500">{t("portal.auth.demoHint")}</p>
        </div>
      )}
    </div>
  );
}
