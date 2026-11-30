import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { getMember, getPublicLocale } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { homePath } from "@/lib/permissions";
import { Providers } from "@/components/providers";
import { PublicLanguageSwitcher } from "./public-language";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const m = await getMember();
  if (m) redirect(homePath(m.role));
  const locale = await getPublicLocale();
  return (
    <Providers locale={locale} messages={MESSAGES[locale]} currency="USD">
      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-6 py-5">
          <div className="flex items-center gap-2 font-semibold text-gray-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            Tidybase
          </div>
          <PublicLanguageSwitcher />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:pt-14">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </Providers>
  );
}
