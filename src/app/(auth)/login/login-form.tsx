"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, Crown, HardHat, UserCheck } from "lucide-react";
import { ActionForm, ActionButton, Input, SubmitButton } from "@/components/form";
import { useT } from "@/lib/i18n/client";
import { login, loginDemo } from "@/features/company/auth-actions";

const DEMO_ROLES = [
  { role: "OWNER", icon: Crown },
  { role: "MANAGER", icon: Briefcase },
  { role: "SUPERVISOR", icon: UserCheck },
  { role: "EMPLOYEE", icon: HardHat },
] as const;

export function LoginForm({ hasDemo, demoSlug, canReset }: { hasDemo: boolean; canReset: boolean; demoSlug?: string | null }) {
  const t = useT();
  return (
    <div className="space-y-6">
      <ActionForm action={login} className="space-y-4">
        <Input name="email" type="email" label={t("auth.email")} autoComplete="email" required />
        <Input name="password" type="password" label={t("auth.password")} autoComplete="current-password" required />
        {canReset && (
          <Link href="/forgot" className="-mt-1 block text-right text-sm font-medium text-brand-700 hover:underline">
            {t("auth.forgotPassword")}
          </Link>
        )}
        <SubmitButton size="lg" className="w-full">
          {t("auth.signIn")}
        </SubmitButton>
      </ActionForm>
      {hasDemo && (
        <div>
          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-gray-500">
            <span className="h-px flex-1 bg-gray-200" />
            {t("auth.orDemo")}
            <span className="h-px flex-1 bg-gray-200" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {DEMO_ROLES.map(({ role, icon: Icon }) => (
              <ActionButton
                key={role}
                action={async () => loginDemo(role)}
                variant="secondary"
                size="md"
                className="w-full"
                icon={<Icon className="h-4 w-4 text-brand-600" />}
              >
                {t(`roles.${role}`)}
              </ActionButton>
            ))}
          </div>
          {demoSlug && (
            <Link
              href={`/book/${demoSlug}/login`}
              className="group mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 text-sm font-medium text-gray-700 transition-colors hover:border-brand-400 hover:bg-brand-50"
            >
              {t("portal.auth.demoCustomer")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          )}
          <p className="mt-3 text-center text-xs text-gray-500">{t("auth.demoHint")}</p>
        </div>
      )}
    </div>
  );
}
