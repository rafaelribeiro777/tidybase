"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, GraduationCap, LogOut, MessageSquare, UserCog, Wallet } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logout } from "@/features/company/auth-actions";
import { setUserLocale } from "@/features/company/settings-actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LogoMark } from "@/components/logo";
import { cn } from "@/components/ui";

const NAV = [
  { href: "/work", key: "work.nav.jobs", icon: CalendarCheck, exact: true },
  { href: "/work/training", key: "work.nav.training", icon: GraduationCap, badge: "training" as const },
  { href: "/work/pay", key: "work.nav.pay", icon: Wallet },
  { href: "/work/messages", key: "work.nav.messages", icon: MessageSquare, badge: "messages" as const },
  { href: "/work/account", key: "work.nav.account", icon: UserCog },
];

export function WorkShell({
  children,
  companyName,
  userName,
  roleLabel,
  unread,
  training,
  isDemo,
}: {
  children: React.ReactNode;
  companyName: string;
  userName: string;
  roleLabel: string;
  unread: number;
  training: number;
  isDemo: boolean;
}) {
  const t = useT();
  const pathname = usePathname();
  const counts = { messages: unread, training };
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href || pathname.startsWith("/work/jobs") : pathname.startsWith(href));
  return (
    <div className="min-h-screen pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-0">
      <header className="sticky top-0 z-30 bg-ink">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoMark tone="dark" className="h-9 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{companyName}</p>
              <p className="truncate text-xs text-gray-300">
                {userName} · {roleLabel}
              </p>
            </div>
          </div>
          <nav className="hidden items-center gap-1 sm:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium", isActive(n.href, n.exact) ? "bg-white/10 text-white shadow-[inset_0_-2px_0_#D6AC56]" : "text-gray-300 hover:bg-white/5 hover:text-white")}
              >
                <n.icon className="h-4 w-4" />
                {t(n.key)}
                {n.badge && counts[n.badge] > 0 && <span className="rounded-full bg-brand-500 px-1.5 text-xs text-ink">{counts[n.badge]}</span>}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher onChange={setUserLocale} className="hidden lg:flex" dark />
            <form action={logout}>
              <button className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-300 hover:bg-white/10 hover:text-white" aria-label={t("auth.signOut")} title={t("auth.signOut")}>
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>
      {isDemo && <div className="border-b border-brand-200 bg-brand-100 px-4 py-2 text-center text-xs text-brand-900">{t("demo.banner")}</div>}
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgba(0,0,0,0.12)] backdrop-blur sm:hidden">
        {NAV.map((n) => {
          const active = isActive(n.href, n.exact);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex min-h-[60px] min-w-0 flex-col items-center justify-start gap-1 px-0.5 pb-1.5 pt-2 text-[10.5px] font-medium leading-[1.15]", active ? "text-gray-900" : "text-gray-500")}
            >
              {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand-500" aria-hidden />}
              <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", active && "bg-brand-100")}>
                <n.icon className={cn("h-5 w-5", active && "text-brand-800")} />
                {n.badge && counts[n.badge] > 0 && (
                  <span className="absolute -right-0.5 -top-1 min-w-[1.125rem] rounded-full bg-ink px-1 text-center text-[10px] font-semibold leading-[1.125rem] text-brand-100 ring-2 ring-white">{counts[n.badge]}</span>
                )}
              </span>
              <span className="line-clamp-2 w-full text-center [overflow-wrap:anywhere]">{t(n.key)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
