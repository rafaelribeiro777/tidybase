import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { emailConfigured } from "@/lib/email";
import { demoEnabled } from "@/lib/env";
import { CustomerLoginForm } from "./login-form";
import { PageCard, PageLink } from "../page-card";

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
    <PageCard
      title={t("portal.auth.loginTitle")}
      subtitle={t("portal.auth.loginSubtitle", { company: company.name })}
      footer={
        <>
          {t("portal.auth.noAccount")} <PageLink href={`/book/${company.slug}/register?next=/portal/quote`}>{t("portal.auth.createAccount")}</PageLink>
        </>
      }
    >
      <CustomerLoginForm canReset={emailConfigured()} slug={company.slug} next={next?.startsWith("/portal") ? next : "/portal"} demo={company.isDemo && demoEnabled()} />
    </PageCard>
  );
}
