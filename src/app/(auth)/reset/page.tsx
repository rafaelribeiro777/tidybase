import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { ResetForm } from "@/features/company/reset-forms";
import { AuthCard, AuthLink } from "../auth-card";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.resetTitle"), referrer: "no-referrer" as const };
}

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = createTranslator(await getPublicLocale());
  return (
    <AuthCard title={t("auth.resetTitle")} subtitle={t("auth.resetHint")} footer={<AuthLink href="/login">← {t("auth.signIn")}</AuthLink>}>
      <ResetForm token={token ?? ""} />
    </AuthCard>
  );
}
