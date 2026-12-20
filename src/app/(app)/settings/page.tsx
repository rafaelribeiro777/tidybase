import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { emailConfigured } from "@/lib/email";
import { geocodingAvailable } from "@/features/customers/geocode";
import { parseDiscounts } from "@/features/sales/pricing";
import { liveProvidersConfigured } from "@/features/supplies/supplies";
import { routeAiAvailable } from "@/features/scheduling/route-ai";
import { quoteAiAvailable } from "@/features/sales/quote-ai";
import { parseQuotePricing } from "@/features/sales/quote-pricing";
import { onlinePaymentsAvailable, providerFor } from "@/features/billing/payments";
import { GATEWAY_METHODS } from "@/features/portal/portal-constants";
import { PaymentMethodsForm, QuotePricingForm, QuoteSettingsForm } from "./portal-settings";
import { Badge, Card, PageHeader, Tabs, buttonClass } from "@/components/ui";
import { redirect } from "next/navigation";
import { AccountForms, BusinessForm, LanguageForm, PricingForms, SchedulingForm } from "./settings-forms";
import { createTranslator } from "@/lib/i18n/translate";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.settings") };
}

// Cleaners/team members are managed under Team & Payroll (/team).
const TABS = ["business", "pricing", "quotes", "payments", "scheduling", "language", "account", "data"] as const;
const NEW_TABS: readonly string[] = ["quotes", "payments"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const ctx = await requireCtx();
  if (rawTab === "team") redirect("/team");
  const { t, fmt, company } = ctx;
  const tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as (typeof TABS)[number]) : "business";

  let body: React.ReactNode = null;
  if (tab === "business") body = <BusinessForm company={company} />;
  if (tab === "pricing") {
    const [serviceTypes, addOns] = await Promise.all([
      db.serviceType.findMany({ where: { companyId: ctx.companyId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      db.addOn.findMany({ where: { companyId: ctx.companyId }, orderBy: { name: "asc" } }),
    ]);
    body = <PricingForms serviceTypes={serviceTypes} addOns={addOns} discounts={parseDiscounts(company.frequencyDiscounts) as Record<string, number>} />;
  }
  if (tab === "quotes") {
    const services = await db.serviceType.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
    const discounts = parseDiscounts(company.frequencyDiscounts) as Record<string, number>;
    body = (
      <div className="space-y-8">
        <QuoteSettingsForm
          aiConnected={quoteAiAvailable()}
          initial={{
            aiQuoting: company.aiQuoting,
            aiAutoEstimate: company.aiAutoEstimate,
            aiReviewFirst: company.aiReviewFirst,
            aiFollowUps: company.aiFollowUps,
            customerAttachments: company.customerAttachments,
            quoteTerms: company.quoteTerms ?? "",
          }}
        />
        <QuotePricingForm rules={parseQuotePricing(company.quotePricing)} services={services} triweekly={discounts.TRIWEEKLY ?? 0} />
      </div>
    );
  }
  if (tab === "payments") {
    const methods = await db.companyPaymentMethod.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" } });
    body = <PaymentMethodsForm methods={methods} providerReady={Object.fromEntries(GATEWAY_METHODS.map((k) => [k, !!providerFor(k)]))} />;
  }
  if (tab === "scheduling") {
    let hours: Record<string, [string, string]> = {};
    try {
      hours = JSON.parse(company.workingHours || "{}");
    } catch {}
    // The built-in list in the COMPANY's language (what visits actually get), not the owner's UI language.
    body = <SchedulingForm company={company} hours={hours} builtInChecklist={createTranslator(company.defaultLocale)("defaults.checklist")} />;
  }
  if (tab === "language") body = <LanguageForm userLocale={ctx.locale} company={company} />;
  if (tab === "account") body = <AccountForms name={ctx.user.name} email={ctx.user.email} />;
  if (tab === "data") {
    const emails = await db.emailLog.findMany({ where: { companyId: ctx.companyId }, orderBy: { createdAt: "desc" }, take: 20 });
    const integrations = [
      { name: t("settings.integrations.email"), on: emailConfigured(), hint: t("settings.integrations.emailHint") },
      { name: t("settings.integrations.address"), on: geocodingAvailable(), hint: t("settings.integrations.addressHint") },
      { name: t("settings.integrations.routeAi"), on: routeAiAvailable(), hint: t("settings.integrations.routeAiHint") },
      { name: t("pset.ai.integration"), on: quoteAiAvailable(), hint: t("pset.ai.integrationHint") },
      { name: t("settings.integrations.payments"), on: onlinePaymentsAvailable(), hint: t("settings.integrations.paymentsHint") },
      { name: t("settings.integrations.retailers"), on: liveProvidersConfigured().length > 0, hint: t("settings.integrations.retailersHint") },
    ];
    body = (
      <div className="space-y-6">
        <Card title={t("settings.exportTitle")}>
          <p className="mb-4 text-sm text-gray-500">{t("settings.exportHint")}</p>
          <div className="flex flex-wrap gap-2">
            <a href="/api/export?format=json" className={buttonClass("primary", "sm")}>
              <Download className="h-4 w-4" /> {t("settings.exportAll")}
            </a>
            {["customers", "appointments", "invoices", "payments"].map((e) => (
              <a key={e} href={`/api/export?format=csv&entity=${e}`} className={buttonClass("secondary", "sm")}>
                <Download className="h-4 w-4" /> {t(`settings.exportCsv.${e}`)}
              </a>
            ))}
          </div>
          <p className="mt-4 text-xs text-gray-500">{t("settings.backupNote")}</p>
        </Card>
        <Card title={t("settings.integrationsTitle")}>
          <ul className="divide-y divide-gray-100">
            {integrations.map((i) => (
              <li key={i.name} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{i.name}</p>
                  <p className="text-xs text-gray-500">{i.hint}</p>
                </div>
                <span className="shrink-0">
                  <Badge tone={i.on ? "green" : "gray"}>{i.on ? t("settings.connected") : t("settings.notConnected")}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title={t("settings.outbox")}>
          {emails.length === 0 ? (
            <p className="text-sm text-gray-500">{t("settings.outboxEmpty")}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {emails.map((e) => (
                <li key={e.id} className="py-2.5">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="text-gray-900">{e.subject}</span> <span className="text-gray-500">→ {e.to}</span>
                      </span>
                      <span className="flex items-center gap-2 text-xs text-gray-500">
                        {fmt.dateTime(e.createdAt)}
                        <Badge tone={e.status === "SENT" ? "green" : e.status === "FAILED" ? "red" : "orange"}>{t(`email.status.${e.status}`)}</Badge>
                      </span>
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 font-sans text-xs text-gray-700">{e.body}</pre>
                    {e.error && <p className="mt-1 text-xs text-red-600">{e.error}</p>}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("nav.settings")} subtitle={t("settings.subtitle")} />
      <Tabs active={tab} tabs={TABS.map((k) => ({ key: k, href: `/settings?tab=${k}`, label: NEW_TABS.includes(k) ? t(`pset.tabs.${k}`) : t(`settings.tabs.${k}`) }))} />
      {body}
    </div>
  );
}
