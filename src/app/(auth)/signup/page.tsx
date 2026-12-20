import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { AuthCard, AuthLink } from "../auth-card";
import { SignupForm } from "./signup-form";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.createAccount") };
}

export default async function SignupPage() {
  const t = createTranslator(await getPublicLocale());
  return (
    <AuthCard
      title={t("auth.signupTitle")}
      subtitle={t("auth.signupSubtitle")}
      footer={
        <>
          {t("auth.haveAccount")} <AuthLink href="/login">{t("auth.signIn")}</AuthLink>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
