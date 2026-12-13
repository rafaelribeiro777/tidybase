import Link from "next/link";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { emailConfigured } from "@/lib/email";
import { demoEnabled } from "@/lib/env";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.signIn") };
}

export default async function LoginPage() {
  const t = createTranslator(await getPublicLocale());
  const demo = demoEnabled() && (await db.company.findFirst({ where: { isDemo: true }, select: { id: true, slug: true } }));
  const hasDemo = !!demo;
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("auth.welcomeBack")}</h1>
      <p className="mt-1 text-sm text-gray-500">{t("auth.signInSubtitle")}</p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-6 shadow-soft">
        <LoginForm canReset={emailConfigured()} hasDemo={hasDemo} demoSlug={demo ? demo.slug : null} />
      </div>
      <p className="mt-6 text-center text-sm text-gray-600">
        {t("auth.noAccount")}{" "}
        <Link href="/signup" className="font-medium text-brand-700 hover:underline">
          {t("auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}
