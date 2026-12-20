"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CalendarDays, ClipboardList, FileText, LayoutDashboard, LogOut, Menu, MessageSquare, Receipt, Settings, ShoppingCart, Users, UsersRound, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logout } from "@/features/company/auth-actions";
import { setUserLocale } from "@/features/company/settings-actions";
import { LanguageSwitcher } from "./language-switcher";
import { CompanyMark, Logo, LogoMark } from "./logo";
import { cn } from "./ui";

const NAV = [
  { href: "/dashboard", key: "nav.dashboard", icon: LayoutDashboard, match: ["/dashboard"] },
  { href: "/schedule", key: "nav.schedule", icon: CalendarDays, match: ["/schedule"] },
  { href: "/customers", key: "nav.customers", icon: Users, match: ["/customers"] },
  { href: "/requests", key: "requests.nav", icon: ClipboardList, match: ["/requests"], badge: "requests" as const },
  { href: "/quotes", key: "nav.quotes", icon: FileText, match: ["/quotes", "/bookings"], badge: "quotes" as const },
  { href: "/invoices", key: "nav.invoices", icon: Receipt, match: ["/invoices"] },
  { href: "/supplies", key: "nav.supplies", icon: ShoppingCart, match: ["/supplies"] },
  { href: "/team", key: "nav.team", icon: UsersRound, match: ["/team"] },
  { href: "/messages", key: "nav.messages", icon: MessageSquare, match: ["/messages"], badge: "messages" as const },
  { href: "/notifications", key: "notif.nav", icon: Bell, match: ["/notifications"], badge: "notifications" as const },
  { href: "/settings", key: "nav.settings", icon: Settings, match: ["/settings"] },
];

export function AppShell({
  children,
  companyName,
  userName,
  isDemo,
  logoUrl,
  badges,
  roleLabel,
}: {
  children: React.ReactNode;
  companyName: string;
  userName: string;
  isDemo: boolean;
  logoUrl: string | null;
  badges: { quotes: number; messages: number; requests: number; notifications: number };
  roleLabel?: string;
}) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const nav = (
    <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3 [scrollbar-width:thin]">
      {NAV.map((item) => {
        const active = item.match.some((m) => pathname.startsWith(m));
        const badge = item.badge ? badges[item.badge] : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500",
              active ? "bg-white/10 text-white shadow-[inset_3px_0_0_#D6AC56]" : "text-gray-300 hover:bg-white/5 hover:text-white",
            )}
            aria-current={active ? "page" : undefined}
          >
            <item.icon className={cn("h-[18px] w-[18px]", active ? "text-brand-500" : "text-gray-400")} aria-hidden />
            <span className="flex-1">{t(item.key)}</span>
            {badge > 0 && (
              <span className="min-w-[1.25rem] rounded-full bg-brand-500 px-1.5 text-center text-xs font-semibold leading-5 text-ink tabular-nums">
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-white/10 px-4 py-4">
      <LanguageSwitcher onChange={setUserLocale} dark />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{userName}</p>
          <p className="truncate text-xs text-gray-300">{roleLabel ? `${roleLabel} · ${companyName}` : companyName}</p>
        </div>
        <form action={logout}>
          <button className="rounded-md p-2 text-gray-300 hover:bg-white/10 hover:text-white" title={t("auth.signOut")} aria-label={t("auth.signOut")}>
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/dashboard" className="block min-w-0 px-5 pb-4 pt-5">
      <Logo tone="dark" className="h-11" />
      <span className="mt-4 flex items-center gap-2.5">
        <CompanyMark name={companyName} logoUrl={logoUrl} dark className="h-7 w-7 text-sm" />
        <span className="line-clamp-2 text-sm font-medium leading-snug text-white">{companyName}</span>
      </span>
    </Link>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-ink lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-ink px-4 py-2.5 lg:hidden">
        <span className="flex min-w-0 items-center gap-2.5">
          <LogoMark tone="dark" className="h-8 shrink-0" />
          <span className="truncate font-semibold text-white">{companyName}</span>
        </span>
        <button onClick={() => setOpen(true)} className="rounded-md p-2 text-gray-300 hover:bg-white/10 hover:text-white" aria-label={t("nav.openMenu")}>
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-ink shadow-xl">
            <div className="flex items-start justify-between pr-3">
              {brand}
              <button onClick={() => setOpen(false)} className="mt-5 rounded-md p-2 text-gray-300 hover:bg-white/10 hover:text-white" aria-label={t("common.close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      {isDemo && (
        <div className="border-b border-brand-200 bg-brand-100 px-4 py-2 text-center text-xs text-brand-900 sm:px-8">{t("demo.banner")}</div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
