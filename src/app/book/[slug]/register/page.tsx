import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { geocodingAvailable } from "@/features/customers/geocode";
import { createTranslator } from "@/lib/i18n/translate";
import { RegisterForm } from "./register-form";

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
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.auth.registerTitle")}</h1>
      <p className="mt-1 text-sm text-gray-600">{t("portal.auth.registerSubtitle", { company: company.name })}</p>
      {company.bookingEnabled ? (
        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-soft sm:p-6">
          <RegisterForm slug={company.slug} locale={locale} next={next?.startsWith("/portal") ? next : "/portal"} geocoding={geocodingAvailable()} />
        </div>
      ) : (
        <p className="mt-6 rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">{t("bookings.unavailable")}</p>
      )}
      <p className="mt-6 text-center text-sm text-gray-600">
        {t("portal.auth.haveAccount")}{" "}
        <Link href={`/book/${company.slug}/login`} className="font-medium text-brand-700 hover:underline">
          {t("portal.landing.signIn")}
        </Link>
      </p>
    </div>
  );
}
