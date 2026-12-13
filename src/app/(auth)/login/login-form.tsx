"use client";

import Link from "next/link";
import { ActionForm, ActionButton, Input, SubmitButton } from "@/components/form";
import { useT } from "@/lib/i18n/client";
import { login, loginDemo } from "@/features/company/auth-actions";

const DEMO_ROLES = ["OWNER", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const;

export function LoginForm({ hasDemo, demoSlug, canReset }: { hasDemo: boolean; canReset: boolean; demoSlug?: string | null }) {
  const t = useT();
  return (
    <div className="space-y-5">
      <ActionForm action={login} className="space-y-4">
        <Input name="email" type="email" label={t("auth.email")} autoComplete="email" required />
        <Input name="password" type="password" label={t("auth.password")} autoComplete="current-password" required />
        {canReset && (
          <Link href="/forgot" className="block text-right text-sm font-medium text-brand-700 hover:underline">
            {t("auth.forgotPassword")}
          </Link>
        )}
        <SubmitButton className="w-full">{t("auth.signIn")}</SubmitButton>
      </ActionForm>
      {hasDemo && (
        <div className="border-t border-gray-100 pt-5 text-center">
          <p className="mb-2 text-sm font-medium text-gray-800">{t("auth.tryDemo")}</p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ROLES.map((r) => (
              <ActionButton key={r} action={async () => loginDemo(r)} variant="secondary" size="md" className="w-full">
                {t(`roles.${r}`)}
              </ActionButton>
            ))}
          </div>
          {demoSlug && (
            <Link href={`/book/${demoSlug}/login`} className="mt-2 block w-full rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              {t("portal.auth.demoCustomer")} →
            </Link>
          )}
          <p className="mt-2 text-xs text-gray-500">{t("auth.demoHint")}</p>
        </div>
      )}
    </div>
  );
}
