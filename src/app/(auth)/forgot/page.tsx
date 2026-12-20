import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { ForgotForm } from "@/features/company/reset-forms";
import { AuthCard, AuthLink } from "../auth-card";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.forgotTitle") };
}

export default async function ForgotPage() {
  const t = createTranslator(await getPublicLocale());
  return (
    <AuthCard title={t("auth.forgotTitle")} subtitle={t("auth.forgotHint")} footer={<AuthLink href="/login">← {t("auth.signIn")}</AuthLink>}>
      <ForgotForm />
    </AuthCard>
  );
}
