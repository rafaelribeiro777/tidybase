import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { ResetForm } from "@/features/company/reset-forms";
import { PageCard, PageLink } from "../page-card";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.resetTitle"), referrer: "no-referrer" as const };
}

export default async function CustomerResetPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string }> }) {
  const { slug } = await params;
  const { token } = await searchParams;
  const t = createTranslator(await getPublicLocale());
  return (
    <PageCard title={t("auth.resetTitle")} subtitle={t("auth.resetHint")} footer={<PageLink href={`/book/${slug}/login`}>← {t("auth.signIn")}</PageLink>}>
      <ResetForm token={token ?? ""} slug={slug} />
    </PageCard>
  );
}
