import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { geocodingAvailable } from "@/features/customers/geocode";
import { createTranslator } from "@/lib/i18n/translate";
import { RegisterForm } from "./register-form";
import { PageCard, PageLink } from "../page-card";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("portal.auth.registerTitle") };
}

export default async function RegisterPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ next?: string }> }) {
  const { slug } = await params;
  const { next } = await searchParams;
  const company = await db.company.findUnique({ where: { slug }, select: { name: true, slug: true, bookingEnabled: true } });
  if (!company) notFound();
  const locale = await getPublicLocale();
  const t = createTranslator(locale);
  return (
    <PageCard
      wide
      title={t("portal.auth.registerTitle")}
      subtitle={t("portal.auth.registerSubtitle", { company: company.name })}
      footer={
        <>
          {t("portal.auth.haveAccount")} <PageLink href={`/book/${company.slug}/login`}>{t("portal.landing.signIn")}</PageLink>
        </>
      }
    >
      {company.bookingEnabled ? (
        <RegisterForm slug={company.slug} locale={locale} next={next?.startsWith("/portal") ? next : "/portal"} geocoding={geocodingAvailable()} />
      ) : (
        <p className="text-sm text-gray-600">{t("bookings.unavailable")}</p>
      )}
    </PageCard>
  );
}
