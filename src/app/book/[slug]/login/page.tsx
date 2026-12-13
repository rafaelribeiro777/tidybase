import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { emailConfigured } from "@/lib/email";
import { demoEnabled } from "@/lib/env";
import { CustomerLoginForm } from "./login-form";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("portal.landing.signIn") };
}

export default async function CustomerLoginPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ next?: string }> }) {
  const { slug } = await params;
  const { next } = await searchParams;
  const company = await db.company.findUnique({ where: { slug }, select: { name: true, slug: true, isDemo: true } });
  if (!company) notFound();
  const t = createTranslator(await getPublicLocale());
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.auth.loginTitle")}</h1>
      <p className="mt-1 text-sm text-gray-600">{t("portal.auth.loginSubtitle", { company: company.name })}</p>
      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-soft sm:p-6">
        <CustomerLoginForm canReset={emailConfigured()} slug={company.slug} next={next?.startsWith("/portal") ? next : "/portal"} demo={company.isDemo && demoEnabled()} />
      </div>
      <p className="mt-6 text-center text-sm text-gray-600">
        {t("portal.auth.noAccount")}{" "}
        <Link href={`/book/${company.slug}/register?next=/portal/quote`} className="font-medium text-brand-700 hover:underline">
          {t("portal.auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}
