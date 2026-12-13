import Link from "next/link";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

export function cn(...a: Parameters<typeof clsx>) {
  return clsx(...a);
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({
  children,
  className,
  title,
  actions,
  padded = true,
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  actions?: React.ReactNode;
  padded?: boolean;
}) {
  return (
    <section className={cn("rounded-xl border border-gray-200 bg-white shadow-soft", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap";
export const btnVariants = {
  primary: "bg-ink text-white hover:bg-gray-800 shadow-sm",
  secondary: "border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 shadow-sm",
  ghost: "text-gray-700 hover:bg-gray-100",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
};
export const btnSizes = { sm: "h-8 px-3", md: "h-10 px-4", lg: "h-11 px-5 text-base" };

export function buttonClass(variant: keyof typeof btnVariants = "primary", size: keyof typeof btnSizes = "md", className?: string) {
  return cn(btnBase, btnVariants[variant], btnSizes[size], className);
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  size = "md",
  className,
  icon: Icon,
  target,
}: {
  href: string;
  children: React.ReactNode;
  variant?: keyof typeof btnVariants;
  size?: keyof typeof btnSizes;
  className?: string;
  icon?: LucideIcon;
  target?: string;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} target={target} rel={target ? "noopener noreferrer" : undefined}>
      {Icon && <Icon className="h-4 w-4" aria-hidden />}
      {children}
    </Link>
  );
}

const badgeTones = {
  gray: "bg-gray-100 text-gray-700 ring-gray-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  gold: "bg-brand-50 text-brand-800 ring-brand-300",
  orange: "bg-orange-50 text-orange-800 ring-orange-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  ink: "bg-gray-800 text-brand-100 ring-gray-800",
};
export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = "gray", children, className }: { tone?: BadgeTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", badgeTones[tone], className)}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 rounded-full bg-gray-100 p-3">
          <Icon className="h-6 w-6 text-gray-500" aria-hidden />
        </div>
      )}
      <p className="font-medium text-gray-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-gray-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "warn" | "good" }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-soft">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
      <p
        className={cn(
          "mt-1.5 text-lg font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl",
          tone === "warn" ? "text-orange-700" : tone === "good" ? "text-emerald-700" : "text-gray-900",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export function Tabs({ tabs, active }: { tabs: { href: string; label: React.ReactNode; key: string }[]; active: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-gray-200 [scrollbar-width:none]">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
            t.key === active ? "border-brand-500 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function DL({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{i.label}</dt>
          <dd className="mt-0.5 whitespace-pre-line text-sm text-gray-900 [overflow-wrap:anywhere]">{i.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}
export const th = "px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-gray-500 bg-gray-50/70 border-b border-gray-200";
export const td = "px-4 py-3 border-b border-gray-100 align-middle";

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "success"; children: React.ReactNode }) {
  const styles = {
    info: "border-brand-200 bg-brand-50 text-brand-900",
    warn: "border-orange-200 bg-orange-50 text-orange-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  return <div className={cn("rounded-lg border px-4 py-3 text-sm", styles[tone])}>{children}</div>;
}
