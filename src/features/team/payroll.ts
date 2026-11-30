// Worker compensation and hours. Used by the admin team/payroll pages, the job page and the
// Supervisor/Employee portal — so everyone sees the same numbers.

export const PAY_TYPES = ["HOURLY", "PER_JOB", "PERCENT"] as const;
export type PayType = (typeof PAY_TYPES)[number];

export type PaySettings = { payType: string; hourlyCostCents: number; perJobCents: number; payPercent: number };

/** Minutes recorded by the job stopwatch (closed intervals; a running interval counts up to `now`). */
export function workedMinutes(entries: { startedAt: Date; endedAt: Date | null }[], now = new Date()) {
  const ms = entries.reduce((s, e) => s + Math.max(0, (e.endedAt ?? now).getTime() - e.startedAt.getTime()), 0);
  return Math.round(ms / 60000);
}

/**
 * Pay for one worker on one job.
 *   - A fixed per-job override set by an administrator always wins.
 *   - HOURLY: stopwatch time if recorded, otherwise the scheduled duration.
 *   - PER_JOB: flat amount.  PERCENT: percentage of the job price.
 */
export function jobPay(
  pay: PaySettings,
  job: { priceCents: number; durationMin: number },
  minutesWorked: number | null,
  overrideCents?: number | null,
) {
  if (overrideCents != null) return { cents: overrideCents, minutes: minutesWorked ?? job.durationMin, basis: "OVERRIDE" as const };
  const minutes = minutesWorked && minutesWorked > 0 ? minutesWorked : job.durationMin;
  switch (pay.payType) {
    case "PER_JOB":
      return { cents: pay.perJobCents, minutes, basis: "PER_JOB" as const };
    case "PERCENT":
      return { cents: Math.round((job.priceCents * pay.payPercent) / 100), minutes, basis: "PERCENT" as const };
    default:
      return { cents: Math.round((pay.hourlyCostCents * minutes) / 60), minutes, basis: minutesWorked ? ("TIMED" as const) : ("SCHEDULED" as const) };
  }
}

export function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** Short anonymous job reference shown to Employees instead of customer details. */
export function jobCode(appointmentId: string) {
  return appointmentId.slice(-6).toUpperCase();
}
