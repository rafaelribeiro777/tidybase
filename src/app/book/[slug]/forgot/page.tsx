import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { ForgotForm } from "@/features/company/reset-forms";
import { PageCard, PageLink } from "../page-card";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.forgotTitle") };
}

export default async function CustomerForgotPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = createTranslator(await getPublicLocale());
  return (
    <PageCard title={t("auth.forgotTitle")} subtitle={t("auth.forgotHintCustomer")} footer={<PageLink href={`/book/${slug}/login`}>← {t("auth.signIn")}</PageLink>}>
      <ForgotForm slug={slug} />
    </PageCard>
  );
}
