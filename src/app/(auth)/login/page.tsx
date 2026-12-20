import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { emailConfigured } from "@/lib/email";
import { demoEnabled } from "@/lib/env";
import { AuthCard, AuthLink } from "../auth-card";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.signIn") };
}

export default async function LoginPage() {
  const t = createTranslator(await getPublicLocale());
  const demo = demoEnabled() && (await db.company.findFirst({ where: { isDemo: true }, select: { id: true, slug: true } }));
  return (
    <AuthCard
      title={t("auth.welcomeBack")}
      subtitle={t("auth.signInSubtitle")}
      footer={
        <>
          {t("auth.noAccount")} <AuthLink href="/signup">{t("auth.createAccount")}</AuthLink>
        </>
      }
    >
      <LoginForm canReset={emailConfigured()} hasDemo={!!demo} demoSlug={demo ? demo.slug : null} />
    </AuthCard>
  );
}
