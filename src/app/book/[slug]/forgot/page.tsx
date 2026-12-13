import Link from "next/link";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { ForgotForm } from "@/features/company/reset-forms";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.forgotTitle") };
}

export default async function CustomerForgotPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = createTranslator(await getPublicLocale());
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("auth.forgotTitle")}</h1>
      <p className="mt-1 text-sm text-gray-500">{t("auth.forgotHintCustomer")}</p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-6 shadow-soft">
        <ForgotForm slug={slug} />
      </div>
      <p className="mt-6 text-center text-sm">
        <Link href={`/book/${slug}/login`} className="font-medium text-brand-700 hover:underline">
          {t("auth.signIn")}
        </Link>
      </p>
    </div>
  );
}
