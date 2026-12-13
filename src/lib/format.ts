import { LOCALE_TAGS, toLocale } from "./i18n/config";

export type Formatters = ReturnType<typeof makeFormatters>;

function parseDate(d: string) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, dd || 1, 12));
}

/** `timeZone` is the company's: without it, timestamps would show the server's (or browser's) clock. */
export function makeFormatters(locale: string, currency: string, timeZone?: string) {
  const tag = LOCALE_TAGS[toLocale(locale)];
  let stamp: Intl.DateTimeFormat;
  try {
    stamp = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", timeZone });
  } catch {
    stamp = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  }
  const money = new Intl.NumberFormat(tag, { style: "currency", currency });
  return {
    money: (cents: number | null | undefined) => (cents == null ? "—" : money.format(cents / 100)),
    /** Small per-unit prices (e.g. $0.0425 per fl oz) need extra precision. */
    unitMoney: (cents: number | null | undefined) =>
      cents == null
        ? "—"
        : new Intl.NumberFormat(tag, { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: cents < 100 ? 4 : 2 }).format(cents / 100),
    number: (n: number, digits = 0) =>
      new Intl.NumberFormat(tag, { maximumFractionDigits: digits }).format(n),
    /** "YYYY-MM-DD" → localized date (no timezone shifting). */
    date: (d: string | null | undefined, style: "short" | "medium" | "long" | "full" = "medium") =>
      d ? new Intl.DateTimeFormat(tag, { dateStyle: style, timeZone: "UTC" }).format(parseDate(d)) : "—",
    weekday: (d: string, style: "short" | "long" = "short") =>
      new Intl.DateTimeFormat(tag, { weekday: style, timeZone: "UTC" }).format(parseDate(d)),
    dayMonth: (d: string) =>
      new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", timeZone: "UTC" }).format(parseDate(d)),
    monthYear: (d: string) =>
      new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" }).format(parseDate(d)),
    /** "HH:MM" → localized time. */
    time: (t: string | null | undefined) => {
      if (!t) return "—";
      const [h, m] = t.split(":").map(Number);
      return new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
        new Date(Date.UTC(2000, 0, 1, h, m)),
      );
    },
    /** A real timestamp → date and time in the company's time zone. */
    dateTime: (d: Date) => stamp.format(d),
  };
}

/** Parse a user-typed money string ("1,234.50" / "1.234,50" / "85") into cents. */
export function parseMoneyToCents(input: unknown): number | null {
  if (input == null) return null;
  let s = String(input).trim().replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) {
    // comma is the decimal separator
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function centsToInput(cents: number | null | undefined) {
  return cents == null ? "" : (cents / 100).toFixed(2);
}
