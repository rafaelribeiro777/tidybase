import { redirect } from "next/navigation";
import { getMember, getPublicLocale } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { homePath } from "@/lib/permissions";
import { Honeycomb, Logo } from "@/components/logo";
import { Providers } from "@/components/providers";
import { PublicLanguageSwitcher } from "./public-language";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const m = await getMember();
  if (m) redirect(homePath(m.role));
  const locale = await getPublicLocale();
  return (
    <Providers locale={locale} messages={MESSAGES[locale]} currency="USD">
      <div className="relative flex min-h-screen flex-col overflow-hidden">
        <Honeycomb className="-bottom-24 -right-24 hidden h-[40rem] lg:block" />
        <header className="relative flex items-center justify-between px-6 py-5">
          <Logo className="h-12 sm:h-14" />
          <PublicLanguageSwitcher />
        </header>
        <main className="relative flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:pt-14">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </Providers>
  );
}
