import Link from "next/link";

/** Title, subtitle, the white form card and an optional footer line: shared by every (auth) page. */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div>
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-gray-900">{title}</h1>
      {subtitle && <p className="mt-2 text-[0.9375rem] text-gray-500">{subtitle}</p>}
      <div className="relative mt-7 overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-6 shadow-lift sm:p-8">
        <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-300 via-brand-500 to-brand-300" />
        {children}
      </div>
      {footer && <div className="mt-6 text-center text-sm text-gray-600">{footer}</div>}
    </div>
  );
}

export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-medium text-brand-700 underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}
