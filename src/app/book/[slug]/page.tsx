import { notFound } from "next/navigation";
import { ArrowRight, Camera, ClipboardList, LogIn, MessageSquareText } from "lucide-react";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { getCustomer } from "@/features/portal/customer-auth";
import { createTranslator } from "@/lib/i18n/translate";
import { LinkButton } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await db.company.findUnique({ where: { slug }, select: { name: true } });
  const t = createTranslator(await getPublicLocale());
  return { title: c ? `${t("portal.landing.title")} — ${c.name}` : t("portal.landing.title") };
}

// The company's public booking / quote-request page.
export default async function CompanyLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await db.company.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, bookingEnabled: true } });
  if (!company) notFound();
  const t = createTranslator(await getPublicLocale());
  const signedIn = await getCustomer();
  const mine = signedIn?.companyId === company.id;
  const steps = [
    { icon: ClipboardList, title: t("portal.landing.step1"), text: t("portal.landing.step1Text") },
    { icon: Camera, title: t("portal.landing.step2"), text: t("portal.landing.step2Text") },
    { icon: MessageSquareText, title: t("portal.landing.step3"), text: t("portal.landing.step3Text") },
  ];
  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-soft sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">{t("portal.landing.title")}</h1>
        <p className="mt-2 text-gray-600">{t("portal.landing.subtitle", { company: company.name })}</p>
        {!company.bookingEnabled ? (
          <p className="mt-6 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">{t("bookings.unavailable")}</p>
        ) : mine ? (
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href="/portal/quote" size="lg" icon={ArrowRight}>
              {t("portal.home.requestQuote")}
            </LinkButton>
            <LinkButton href="/portal" size="lg" variant="secondary">
              {t("portal.landing.goToPortal")}
            </LinkButton>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <LinkButton href={`/book/${company.slug}/register?next=/portal/quote`} size="lg" icon={ArrowRight} className="h-12">
              {t("portal.landing.start")}
            </LinkButton>
            <LinkButton href={`/book/${company.slug}/login`} size="lg" variant="secondary" icon={LogIn} className="h-12">
              {t("portal.landing.signIn")}
            </LinkButton>
          </div>
        )}
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={i} className="rounded-xl border border-gray-200 bg-white p-5 shadow-soft">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <s.icon className="h-5 w-5" />
            </span>
            <p className="mt-3 font-medium text-gray-900">{s.title}</p>
            <p className="mt-1 text-sm text-gray-600">{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="text-center text-xs text-gray-500">{t("portal.landing.noObligation")}</p>
    </div>
  );
}
