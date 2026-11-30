"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CalendarDays, ClipboardList, FileText, LayoutDashboard, LogOut, Menu, MessageSquare, Receipt, Settings, ShoppingCart, Sparkles, Users, UsersRound, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logout } from "@/features/company/auth-actions";
import { setUserLocale } from "@/features/company/settings-actions";
import { LanguageSwitcher } from "./language-switcher";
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
    <nav className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV.map((item) => {
        const active = item.match.some((m) => pathname.startsWith(m));
        const badge = item.badge ? badges[item.badge] : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-brand-50 text-brand-700" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
            )}
            aria-current={active ? "page" : undefined}
          >
            <item.icon className={cn("h-[18px] w-[18px]", active ? "text-brand-600" : "text-gray-400")} aria-hidden />
            <span className="flex-1">{t(item.key)}</span>
            {badge > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">{badge}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-gray-200 px-4 py-4">
      <LanguageSwitcher onChange={setUserLocale} />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-gray-900">{userName}</p>
          <p className="truncate text-xs text-gray-500">{roleLabel ? `${roleLabel} · ${companyName}` : companyName}</p>
        </div>
        <form action={logout}>
          <button className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800" title={t("auth.signOut")} aria-label={t("auth.signOut")}>
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-5 py-5">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-8 w-8 rounded-lg object-contain" />
      ) : (
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Sparkles className="h-4 w-4" />
        </span>
      )}
      <span className="truncate font-semibold text-gray-900">{companyName}</span>
    </Link>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-gray-200 bg-white lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:hidden">
        <span className="truncate font-semibold text-gray-900">{companyName}</span>
        <button onClick={() => setOpen(true)} className="rounded-md p-2 text-gray-600 hover:bg-gray-100" aria-label={t("nav.openMenu")}>
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-gray-900/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button onClick={() => setOpen(false)} className="rounded-md p-2 text-gray-500 hover:bg-gray-100" aria-label={t("common.close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      {isDemo && (
        <div className="border-b border-violet-200 bg-violet-50 px-4 py-2 text-center text-xs text-violet-800 sm:px-8">{t("demo.banner")}</div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
