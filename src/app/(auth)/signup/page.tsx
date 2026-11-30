import Link from "next/link";
import { getPublicLocale } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { SignupForm } from "./signup-form";

export async function generateMetadata() {
  const t = createTranslator(await getPublicLocale());
  return { title: t("auth.createAccount") };
}

export default async function SignupPage() {
  const t = createTranslator(await getPublicLocale());
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("auth.signupTitle")}</h1>
      <p className="mt-1 text-sm text-gray-500">{t("auth.signupSubtitle")}</p>
      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-6 shadow-soft">
        <SignupForm />
      </div>
      <p className="mt-6 text-center text-sm text-gray-600">
        {t("auth.haveAccount")}{" "}
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          {t("auth.signIn")}
        </Link>
      </p>
    </div>
  );
}
