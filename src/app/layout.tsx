import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { getMember, getPublicLocale } from "@/lib/context";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Tidybase", template: "%s · Tidybase" },
  description: "Run your cleaning business from one simple dashboard.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getMember();
  const locale = ctx?.locale ?? (await getPublicLocale());
  return (
    <html lang={locale} className={inter.variable}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
