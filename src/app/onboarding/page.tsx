import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { Providers } from "@/components/providers";
import { OnboardingForm } from "./onboarding-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("onboarding.title") };
}

export default async function OnboardingPage() {
  const ctx = await requireCtx();
  if (ctx.company.onboarded) redirect("/dashboard");
  const services = await db.serviceType.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" } });
  return (
    <Providers locale={ctx.locale} messages={MESSAGES[ctx.locale]} currency={ctx.company.currency} timeZone={ctx.company.timezone}>
      <div className="min-h-screen px-4 py-10">
        <div className="mx-auto max-w-2xl">
          <div className="mb-8 flex items-center gap-2 font-semibold text-gray-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            Tidybase
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{ctx.t("onboarding.title")}</h1>
          <p className="mt-1 text-sm text-gray-500">{ctx.t("onboarding.subtitle")}</p>
          <div className="mt-8">
            <OnboardingForm company={ctx.company} locale={ctx.locale} services={services.map((s) => ({ id: s.id, name: s.name }))} />
          </div>
        </div>
      </div>
    </Providers>
  );
}
