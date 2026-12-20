import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft, type LucideIcon } from "lucide-react";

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
        <Link
          href={back.href}
          className="group mb-3 inline-flex items-center gap-1 rounded-md text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[1.75rem] sm:leading-9">{title}</h1>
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
    <section className={cn("rounded-2xl border border-gray-200/80 bg-white shadow-soft", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3.5">
          <h2 className="text-[0.9375rem] font-semibold text-gray-900">{title}</h2>
          {actions}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap";
export const btnVariants = {
  primary: "bg-ink text-white hover:bg-gray-800 shadow-sm hover:shadow",
  secondary: "border border-gray-300 bg-white text-gray-800 hover:border-gray-400 hover:bg-gray-50 shadow-sm",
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
        <div className="mb-4 rounded-2xl bg-brand-50 p-3.5 ring-1 ring-inset ring-brand-100">
          <Icon className="h-6 w-6 text-brand-600" aria-hidden />
        </div>
      )}
      <p className="font-medium text-gray-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-gray-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "warn" | "good";
  icon?: LucideIcon;
}) {
  return (
    <div className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />}
      </div>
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
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
            t.key === active ? "border-brand-500 text-gray-900" : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800",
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
  return <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", styles[tone])}>{children}</div>;
}
