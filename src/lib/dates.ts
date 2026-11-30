// Calendar-date helpers working on "YYYY-MM-DD" strings (no timezone drift).

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RE_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !RE_DATE.test(s)) return false;
  const d = toUTC(s);
  return fromUTC(d) === s;
}

export function isTime(s: unknown): s is string {
  return typeof s === "string" && RE_TIME.test(s);
}

function toUTC(d: string) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd));
}

function fromUTC(dt: Date) {
  return dt.toISOString().slice(0, 10);
}

export function todayIn(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function nowTimeIn(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
      new Date(),
    );
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

export function addDays(d: string, n: number) {
  const x = toUTC(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromUTC(x);
}

function daysInMonth(y: number, m0: number) {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

/** Add months, clamping to the last day of the month (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: string, n: number, anchorDay?: number) {
  const [y, m, dd] = d.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm0 = total % 12;
  const day = Math.min(anchorDay ?? dd, daysInMonth(ny, nm0));
  return fromUTC(new Date(Date.UTC(ny, nm0, day)));
}

export function diffDays(from: string, to: string) {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86400000);
}

export function diffMonths(from: string, to: string) {
  const [y1, m1] = from.split("-").map(Number);
  const [y2, m2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(d: string) {
  return toUTC(d).getUTCDay();
}

export function startOfWeek(d: string, weekStartsOn = 0) {
  const wd = weekday(d);
  return addDays(d, -((wd - weekStartsOn + 7) % 7));
}

export function startOfMonth(d: string) {
  return d.slice(0, 8) + "01";
}

export function endOfMonth(d: string) {
  const [y, m] = d.split("-").map(Number);
  return `${d.slice(0, 8)}${String(daysInMonth(y, m - 1)).padStart(2, "0")}`;
}

export function maxDate(a: string, b: string) {
  return a > b ? a : b;
}

export function minDate(a: string, b: string) {
  return a < b ? a : b;
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number) {
  const m = Math.max(0, Math.min(min, 24 * 60 - 1));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function endTime(start: string, durationMin: number) {
  return minutesToTime(timeToMinutes(start) + durationMin);
}

export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];
