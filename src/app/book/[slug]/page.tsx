import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Camera, ClipboardList, LogIn, MessageSquareText, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { getCustomer } from "@/features/portal/customer-auth";
import { createTranslator } from "@/lib/i18n/translate";
import { Honeycomb } from "@/components/logo";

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
    <div className="space-y-6 sm:space-y-8">
      <div className="relative overflow-hidden rounded-3xl bg-ink p-6 text-white shadow-lift sm:p-10">
        <Honeycomb className="-right-24 -top-24 h-80 opacity-20 sm:-right-16" />
        <div className="relative max-w-xl">
          <h1 className="text-[1.875rem] font-semibold leading-tight tracking-tight sm:text-4xl">{t("portal.landing.title")}</h1>
          <p className="mt-3 text-base leading-relaxed text-white/75">{t("portal.landing.subtitle", { company: company.name })}</p>
        </div>
        {!company.bookingEnabled ? (
          <p className="relative mt-6 rounded-xl bg-white/10 p-4 text-sm text-white/85">{t("bookings.unavailable")}</p>
        ) : mine ? (
          <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/portal/quote" className={heroPrimary}>
              {t("portal.home.requestQuote")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/portal" className={heroSecondary}>
              {t("portal.landing.goToPortal")}
            </Link>
          </div>
        ) : (
          <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href={`/book/${company.slug}/register?next=/portal/quote`} className={heroPrimary}>
              {t("portal.landing.start")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={`/book/${company.slug}/login`} className={heroSecondary}>
              <LogIn className="h-4 w-4" aria-hidden />
              {t("portal.landing.signIn")}
            </Link>
          </div>
        )}
      </div>
      <ol className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-4 rounded-2xl border border-gray-200/80 bg-white p-5 shadow-soft sm:flex-col sm:gap-0">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
              <s.icon className="h-5 w-5" aria-hidden />
              <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[0.6875rem] font-semibold text-brand-500">{i + 1}</span>
            </span>
            <div className="min-w-0 sm:mt-4">
              <p className="font-semibold text-gray-900">{s.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="px-2 text-center text-sm text-gray-600">
        <ShieldCheck className="mr-1.5 inline h-4 w-4 -translate-y-px align-middle text-brand-600" aria-hidden />
        {t("portal.landing.noObligation")}
      </p>
    </div>
  );
}

const heroBtn =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 py-3 text-center text-[0.9375rem] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";
const heroPrimary = `${heroBtn} bg-brand-500 text-ink hover:bg-brand-400`;
const heroSecondary = `${heroBtn} border border-white/20 bg-white/5 text-white hover:bg-white/10`;
