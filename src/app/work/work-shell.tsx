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
    <div className="min-h-screen pb-20 sm:pb-0">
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
              <button className="rounded-md p-2 text-gray-300 hover:bg-white/10 hover:text-white" aria-label={t("auth.signOut")} title={t("auth.signOut")}>
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </header>
      {isDemo && <div className="border-b border-brand-200 bg-brand-100 px-4 py-2 text-center text-xs text-brand-900">{t("demo.banner")}</div>}
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200 bg-white sm:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px]", isActive(n.href, n.exact) ? "text-brand-700" : "text-gray-500")}>
            <n.icon className="h-5 w-5" />
            {t(n.key)}
            {n.badge && counts[n.badge] > 0 && <span className="absolute right-1/4 top-1 rounded-full bg-brand-500 px-1 text-[10px] text-ink">{counts[n.badge]}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}
