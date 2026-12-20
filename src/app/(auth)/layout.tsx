import { redirect } from "next/navigation";
import { CalendarCheck, Smartphone, MessagesSquare } from "lucide-react";
import { getMember, getPublicLocale } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { createTranslator } from "@/lib/i18n/translate";
import { homePath } from "@/lib/permissions";
import { Honeycomb, Logo } from "@/components/logo";
import { Providers } from "@/components/providers";
import { PublicLanguageSwitcher } from "./public-language";

// Staff sign-in, sign-up and password pages. Desktop: a black brand panel on the left, the form on the
// right. Phones: logo, then the form (the brand panel is hidden).
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const m = await getMember();
  if (m) redirect(homePath(m.role));
  const locale = await getPublicLocale();
  const t = createTranslator(locale);
  const points = [
    { icon: CalendarCheck, text: t("auth.heroPoint1") },
    { icon: Smartphone, text: t("auth.heroPoint2") },
    { icon: MessagesSquare, text: t("auth.heroPoint3") },
  ];
  return (
    <Providers locale={locale} messages={MESSAGES[locale]} currency="USD">
      <div className="flex min-h-screen">
        <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex xl:p-14">
          <Honeycomb className="-bottom-28 -right-28 h-[34rem] opacity-25" />
          <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-brand-500/10 blur-3xl" />
          <Logo tone="dark" className="relative h-12 self-start" />
          <div className="relative">
            <h2 className="max-w-md text-[2.125rem] font-semibold leading-tight tracking-tight">{t("auth.heroTitle")}</h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-white/70">{t("auth.heroText")}</p>
            <ul className="mt-10 space-y-4">
              {points.map((p, i) => (
                <li key={i} className="flex items-center gap-3.5 text-[0.9375rem] text-white/90">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] ring-1 ring-inset ring-brand-500/30">
                    <p.icon className="h-5 w-5 text-brand-500" aria-hidden />
                  </span>
                  {p.text}
                </li>
              ))}
            </ul>
          </div>
          <p className="relative text-xs text-white/40">© {new Date().getFullYear()} Tidybase</p>
        </aside>
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          <Honeycomb className="-right-40 -top-40 h-[26rem] opacity-40 lg:hidden" />
          <header className="relative flex items-center justify-between gap-3 px-5 py-5 sm:px-8">
            <Logo className="h-11 sm:h-12 lg:invisible" />
            <PublicLanguageSwitcher />
          </header>
          <main className="relative flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:pt-10 lg:items-center lg:pt-0">
            <div className="w-full max-w-md">{children}</div>
          </main>
        </div>
      </div>
    </Providers>
  );
}
