import Link from "next/link";
import { cn } from "@/components/ui";

/** Title, subtitle, the white card and an optional footer line: shared by the sign-in, sign-up and password pages. */
export function PageCard({
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cn("mx-auto", wide ? "max-w-xl" : "max-w-md")}>
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-gray-900">{title}</h1>
      {subtitle && <p className="mt-2 text-[0.9375rem] text-gray-600">{subtitle}</p>}
      <div className="mt-6 rounded-2xl border border-gray-200/80 bg-white p-5 shadow-lift sm:p-7">{children}</div>
      {footer && <div className="mt-6 text-center text-sm text-gray-600">{footer}</div>}
    </div>
  );
}

export function PageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-medium text-brand-700 underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}
