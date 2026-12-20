import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { getPublicLocale } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { CompanyMark, Logo } from "@/components/logo";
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
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b border-gray-200/80 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
            <Link href={`/book/${company.slug}`} className="flex min-w-0 items-center gap-3">
              <CompanyMark name={company.name} logoUrl={company.logoPath ? `/api/files/${company.logoPath}` : null} className="h-11 w-11 text-lg" />
              <span className="min-w-0">
                <span className="line-clamp-2 font-semibold leading-snug text-gray-900 sm:line-clamp-1">{company.name}</span>
                <span className="block truncate text-xs text-gray-500">
                  {company.phone}
                  {company.email && <span className={company.phone ? "hidden sm:inline" : undefined}>{company.phone ? " · " : ""}{company.email}</span>}
                </span>
              </span>
            </Link>
            <PublicLanguageSwitcher />
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">{children}</main>
        <footer className="flex justify-center px-4 pb-8 pt-4">
          <Logo className="h-6 opacity-70" />
        </footer>
      </div>
    </Providers>
  );
}
