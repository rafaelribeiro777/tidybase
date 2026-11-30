"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, CreditCard, Home, LogOut, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { logoutCustomer, setCustomerLocale } from "@/features/portal/portal-auth-actions";
import { LanguageSwitcher } from "@/components/language-switcher";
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
    <div className="min-h-screen bg-gray-50 pb-24 sm:pb-0">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/portal" className="flex min-w-0 items-center gap-2.5">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="" className="h-9 w-9 rounded-lg object-contain" />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Sparkles className="h-4 w-4" />
              </span>
            )}
            <span className="truncate font-semibold text-gray-900">{companyName}</span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSwitcher onChange={setCustomerLocale} className="hidden sm:flex" />
            <Link href="/portal/notifications" className="relative rounded-full p-2 text-gray-600 hover:bg-gray-100" aria-label={t("portal.nav.notifications")} title={t("portal.nav.notifications")}>
              <Bell className="h-5 w-5" />
              {unread.notifications > 0 && (
                <span className="absolute right-0.5 top-0.5 min-w-[1.1rem] rounded-full bg-brand-600 px-1 text-center text-[10px] font-semibold leading-[1.1rem] text-white">{unread.notifications}</span>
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
              className={cn("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium", active(n.href, n.exact) ? "bg-brand-50 text-brand-700" : "text-gray-600 hover:bg-gray-100")}
            >
              <n.icon className="h-4 w-4" />
              {t(n.key)}
              {n.badge && unread.messages > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs text-white">{unread.messages}</span>}
            </Link>
          ))}
        </nav>
      </header>
      {isDemo && <div className="border-b border-violet-200 bg-violet-50 px-4 py-2 text-center text-xs text-violet-800">{t("portal.demoBanner")}</div>}
      {pending && <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-900">{t("portal.pending.banner", { company: companyName })}</div>}
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      <div className="mx-auto flex max-w-3xl justify-center px-4 pb-6 sm:hidden">
        <LanguageSwitcher onChange={setCustomerLocale} />
      </div>
      {/* Mobile tab bar: large, easy targets */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active(n.href, n.exact) ? "text-brand-700" : "text-gray-500")}>
            <n.icon className="h-6 w-6" />
            {t(n.key)}
            {n.badge && unread.messages > 0 && <span className="absolute right-[22%] top-1.5 rounded-full bg-brand-600 px-1 text-[10px] text-white">{unread.messages}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}
