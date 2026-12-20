"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, CreditCard, Home, LogOut, MessageCircle, UserRound } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logoutCustomer, setCustomerLocale } from "@/features/portal/portal-auth-actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { CompanyMark, Logo } from "@/components/logo";
import { cn } from "@/components/ui";

const NAV = [
  { href: "/portal", key: "portal.nav.home", icon: Home, exact: true },
  { href: "/portal/schedule", key: "portal.nav.schedule", icon: CalendarDays },
  { href: "/portal/messages", key: "portal.nav.messages", icon: MessageCircle, badge: "messages" as const },
  { href: "/portal/payments", key: "portal.nav.payments", icon: CreditCard },
  { href: "/portal/profile", key: "portal.nav.profile", icon: UserRound },
];

export function PortalShell({
  children,
  companyName,
  logoUrl,
  customerName,
  photoUrl,
  unread,
  pending,
  isDemo,
}: {
  children: React.ReactNode;
  companyName: string;
  logoUrl: string | null;
  customerName: string;
  photoUrl: string | null;
  unread: { notifications: number; messages: number };
  pending: boolean;
  isDemo: boolean;
}) {
  const t = useT();
  const pathname = usePathname();
  const active = (href: string, exact?: boolean) => (exact ? pathname === href || pathname.startsWith("/portal/quote") : pathname.startsWith(href));
  return (
    <div className="min-h-screen pb-24 sm:pb-0">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/portal" className="flex min-w-0 items-center gap-2.5">
            <CompanyMark name={companyName} logoUrl={logoUrl} className="h-9 w-9" />
            <span className="line-clamp-2 text-[0.9375rem] font-semibold leading-tight text-gray-900 sm:line-clamp-1 sm:text-base">{companyName}</span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSwitcher onChange={setCustomerLocale} className="hidden sm:flex" />
            <Link href="/portal/notifications" className="relative rounded-full p-2 text-gray-600 hover:bg-gray-100" aria-label={t("portal.nav.notifications")} title={t("portal.nav.notifications")}>
              <Bell className="h-5 w-5" />
              {unread.notifications > 0 && (
                <span className="absolute right-0.5 top-0.5 min-w-[1.1rem] rounded-full bg-brand-500 px-1 text-center text-[10px] font-semibold leading-[1.1rem] text-ink">{unread.notifications}</span>
              )}
            </Link>
            <Link href="/portal/profile" className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-sm font-semibold text-gray-600" title={customerName}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : customerName.trim().charAt(0).toUpperCase()}
            </Link>
            <form action={logoutCustomer}>
              <button className="rounded-full p-2 text-gray-500 hover:bg-gray-100" aria-label={t("auth.signOut")} title={t("auth.signOut")}>
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-3xl gap-1 px-3 pb-2 sm:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href, n.exact) ? "page" : undefined}
              className={cn("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", active(n.href, n.exact) ? "bg-ink text-white" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900")}
            >
              <n.icon className={cn("h-4 w-4", active(n.href, n.exact) && "text-brand-500")} />
              {t(n.key)}
              {n.badge && unread.messages > 0 && <span className="rounded-full bg-brand-500 px-1.5 text-xs text-ink">{unread.messages}</span>}
            </Link>
          ))}
        </nav>
      </header>
      {isDemo && <div className="border-b border-brand-200 bg-brand-100 px-4 py-2 text-center text-xs text-brand-900">{t("portal.demoBanner")}</div>}
      {pending && <div className="border-b border-orange-200 bg-orange-50 px-4 py-2.5 text-center text-sm text-orange-900">{t("portal.pending.banner", { company: companyName })}</div>}
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      <footer className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 pb-8 pt-2">
        <LanguageSwitcher onChange={setCustomerLocale} className="sm:hidden" />
        <Logo className="h-6 opacity-70" />
      </footer>
      {/* Mobile tab bar: large, easy targets */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgba(66,48,11,.12)] backdrop-blur sm:hidden">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n.href, n.exact) ? "page" : undefined}
            className={cn("relative flex min-w-0 flex-col items-center gap-1 px-0.5 pb-2 pt-2.5 text-[11px] font-medium leading-tight", active(n.href, n.exact) ? "text-ink" : "text-gray-500")}
          >
            {active(n.href, n.exact) && <span aria-hidden className="absolute inset-x-[30%] top-0 h-0.5 rounded-full bg-brand-500" />}
            <n.icon className={cn("h-6 w-6", active(n.href, n.exact) && "text-brand-600")} />
            <span className="w-full truncate text-center">{t(n.key)}</span>
            {n.badge && unread.messages > 0 && <span className="absolute right-[22%] top-1.5 rounded-full bg-brand-500 px-1 text-[10px] text-ink">{unread.messages}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}
