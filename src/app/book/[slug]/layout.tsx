import { notFound } from "next/navigation";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { Providers } from "@/components/providers";
import { PublicLanguageSwitcher } from "@/app/(auth)/public-language";

// Public pages of a company's customer portal: landing, sign-up and sign-in.
export default async function PublicCompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await db.company.findUnique({ where: { slug }, select: { name: true, slug: true, phone: true, email: true, logoPath: true, currency: true, timezone: true } });
  if (!company) notFound();
  const locale = await getPublicLocale();
  return (
    <Providers locale={locale} messages={MESSAGES[locale]} currency={company.currency} timeZone={company.timezone}>
      <div className="min-h-screen bg-gray-50">
        <header className="border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
            <Link href={`/book/${company.slug}`} className="flex min-w-0 items-center gap-3">
              {company.logoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/${company.logoPath}`} alt="" className="h-10 w-10 rounded-lg object-contain" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <Sparkles className="h-5 w-5" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate font-semibold text-gray-900">{company.name}</span>
                <span className="block truncate text-xs text-gray-500">{[company.phone, company.email].filter(Boolean).join(" · ")}</span>
              </span>
            </Link>
            <PublicLanguageSwitcher />
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      </div>
    </Providers>
  );
}
