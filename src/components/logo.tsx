/* eslint-disable @next/next/no-img-element */
import { cn } from "./ui";

/**
 * The Tidybase logo (files in public/brand, originals in brand/original). `tone` is the background it
 * sits on: "light" (cream or white) uses the original, "dark" the version with cream lettering.
 */
export function Logo({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  return <img src={tone === "dark" ? "/brand/logo-reversed.svg" : "/brand/logo.svg"} alt="Tidybase" width={1309} height={427} className={cn("w-auto", className ?? "h-10")} />;
}

/** The honeycomb alone, for small spaces. Decorative: no alt text. */
export function LogoMark({ className }: { className?: string }) {
  return <img src="/brand/mark.svg" alt="" width={375} height={427} className={cn("w-auto", className ?? "h-8")} />;
}

/** Large background ornament for public pages: the honeycomb drawn in fine gold lines. */
export function Honeycomb({ className }: { className?: string }) {
  return <img src="/brand/honeycomb-lines.svg" alt="" aria-hidden width={375} height={427} className={cn("pointer-events-none absolute w-auto select-none", className)} />;
}

/**
 * A cleaning company's own identity: its uploaded logo, else its initial. Never the Tidybase logo, so
 * customers always see whose page they are on.
 */
export function CompanyMark({ name, logoUrl, className, dark }: { name: string; logoUrl: string | null; className?: string; dark?: boolean }) {
  if (logoUrl) return <img src={logoUrl} alt="" className={cn("shrink-0 rounded-lg object-contain", dark && "bg-white p-0.5", className)} />;
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-lg font-semibold text-brand-500", dark ? "bg-white/10" : "bg-ink", className)}>
      {name.trim().charAt(0).toUpperCase() || "•"}
    </span>
  );
}
