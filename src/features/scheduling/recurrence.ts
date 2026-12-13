import type { Prisma, PrismaClient, RecurringSeries } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, addMonths, diffDays, diffMonths, maxDate, minDate } from "@/lib/dates";

export const FREQUENCIES = ["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const INTERVAL_UNITS = ["DAY", "WEEK", "MONTH"] as const;

type Rule = Pick<RecurringSeries, "frequency" | "interval" | "intervalUnit" | "startDate" | "endDate">;
type Tx = Prisma.TransactionClient | PrismaClient;

function step(rule: Rule): { unit: "DAY" | "MONTH"; n: number } {
  switch (rule.frequency) {
    case "WEEKLY":
      return { unit: "DAY", n: 7 };
    case "BIWEEKLY":
      return { unit: "DAY", n: 14 };
    case "MONTHLY":
      return { unit: "MONTH", n: 1 };
    default: {
      const n = Math.max(1, rule.interval || 1);
      if (rule.intervalUnit === "MONTH") return { unit: "MONTH", n };
      if (rule.intervalUnit === "DAY") return { unit: "DAY", n };
      return { unit: "DAY", n: n * 7 };
    }
  }
}

/** All occurrence dates of a rule within [from, to] (inclusive). */
export function occurrenceDates(rule: Rule, from: string, to: string): string[] {
  const end = rule.endDate ? minDate(rule.endDate, to) : to;
  const start = maxDate(rule.startDate, from);
  if (start > end) return [];
  const { unit, n } = step(rule);
  const anchorDay = Number(rule.startDate.slice(8, 10));
  const out: string[] = [];
  let k =
    unit === "DAY"
      ? Math.max(0, Math.floor(diffDays(rule.startDate, start) / n))
      : Math.max(0, Math.floor(diffMonths(rule.startDate, start) / n));
  for (let guard = 0; guard < 2000; guard++, k++) {
    const d = unit === "DAY" ? addDays(rule.startDate, k * n) : addMonths(rule.startDate, k * n, anchorDay);
    if (d > end) break;
    if (d >= start) out.push(d);
  }
  return out;
}

/**
 * Materialize a series' occurrences as Appointment rows up to `until`.
 * Idempotent: existing occurrences (including skipped, cancelled, or individually edited ones)
 * are never duplicated thanks to the (seriesId, originalDate) unique key.
 */
export async function generateSeries(tx: Tx, series: RecurringSeries, until: string, fromOverride?: string) {
  if (!series.active) return 0;
  // Lock the series first (a no-op write): two pages generating the same dates at once would otherwise
  // both find them missing. The second waits here, then sees the rows below.
  const live = await tx.recurringSeries.updateMany({ where: { id: series.id, active: true }, data: { active: true } });
  if (!live.count) return 0;
  const from = fromOverride ?? (series.generatedUntil ? addDays(series.generatedUntil, 1) : series.startDate);
  const dates = occurrenceDates(series, from, until);
  let created = 0;
  if (dates.length) {
    const existing = await tx.appointment.findMany({
      where: { seriesId: series.id, originalDate: { in: dates } },
      select: { originalDate: true },
    });
    const have = new Set(existing.map((e) => e.originalDate));
    const cleanerIds: string[] = safeJsonArray(series.cleanerIds);
    for (const date of dates) {
      if (have.has(date)) continue;
      await tx.appointment.create({
        data: {
          companyId: series.companyId,
          customerId: series.customerId,
          propertyId: series.propertyId,
          serviceTypeId: series.serviceTypeId,
          seriesId: series.id,
          originalDate: date,
          date,
          startTime: series.startTime,
          durationMin: series.durationMin,
          priceCents: series.priceCents,
          instructions: series.instructions,
          internalNotes: series.internalNotes,
          cleaners: { create: cleanerIds.map((cleanerId) => ({ cleanerId })) },
        },
      });
      created++;
    }
  }
  if (!series.generatedUntil || series.generatedUntil < until) {
    await tx.recurringSeries.update({ where: { id: series.id }, data: { generatedUntil: until } });
  }
  return created;
}

/** Make sure every active series of a company has occurrences generated through `until`. */
export async function ensureGenerated(companyId: string, until: string) {
  const pending = await db.recurringSeries.findMany({
    where: { companyId, active: true, OR: [{ generatedUntil: null }, { generatedUntil: { lt: until } }] },
  });
  for (const s of pending) {
    await db.$transaction((tx) => generateSeries(tx, s, until));
  }
}

export function safeJsonArray(s: string | null | undefined): string[] {
  try {
    const v = JSON.parse(s || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
