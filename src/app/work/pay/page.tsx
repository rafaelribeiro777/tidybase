import Link from "next/link";
import { requireWorker } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { formatMinutes } from "@/features/team/payroll";
import { listMyEarnings, listMyStatements } from "@/features/jobs/job-access";
import { BadgeDollarSign, ChevronRight, FileText, TrendingUp } from "lucide-react";
import { Card, PageHeader, Stat } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.pay") };
}

export default async function WorkPayPage() {
  const m = await requireWorker();
  const { t, fmt, today } = m;
  const [{ settings, rows }, statements] = await Promise.all([listMyEarnings(m, addDays(today, -30), today), listMyStatements(m)]);
  const total = rows.reduce((s, r) => s + r.cents, 0);
  const minutes = rows.reduce((s, r) => s + r.minutes, 0);
  const rate = !settings
    ? "—"
    : settings.payType === "PER_JOB"
      ? t("team.perJobValue", { amount: fmt.money(settings.perJobCents) })
      : settings.payType === "PERCENT"
        ? t("team.percentValue", { pct: settings.payPercent })
        : t("team.hourlyValue", { amount: fmt.money(settings.hourlyCostCents) });
  return (
    <div className="space-y-6">
      <PageHeader title={t("work.nav.pay")} subtitle={t("work.paySubtitle")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Stat label={t("work.myRate")} value={rate} icon={BadgeDollarSign} />
        </div>
        <Stat label={t("work.last30")} value={fmt.money(total)} hint={t("team.jobsHours", { jobs: rows.length, hours: formatMinutes(minutes) })} icon={TrendingUp} />
        <Stat label={t("payroll.statements")} value={statements.length} icon={FileText} />
      </div>

      <Card title={t("payroll.statements")} padded={false}>
        {statements.length === 0 ? (
          <p className="px-5 py-4 text-sm text-gray-500">{t("work.noStatements")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {statements.map((s) => (
              <li key={s.id}>
                <Link href={`/work/pay/${s.id}`} className="flex min-h-[3.5rem] items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50 active:bg-gray-100">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 ring-1 ring-inset ring-brand-100">
                    <FileText className="h-4 w-4 text-brand-700" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-gray-900">
                    {fmt.dayMonth(s.periodStart)} – {fmt.date(s.periodEnd)}
                    <span className="block text-xs font-normal text-gray-500">{formatMinutes(s.minutes)} h</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-gray-900">{fmt.money(s.totalCents)}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("work.recentEarnings")} padded={false}>
        {rows.length === 0 ? (
          <p className="px-5 py-4 text-sm text-gray-500">{t("team.noJobs")}</p>
        ) : (
          // A list rather than a table: it reads well on a phone, where most workers open it.
          <ul className="divide-y divide-gray-100">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/work/jobs/${r.id}`} className="flex min-h-[3.5rem] items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50 active:bg-gray-100">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{r.serviceName ?? t("invoices.cleaningService")}</span>
                    <span className="block text-xs text-gray-500">
                      {fmt.date(r.date)} · <span className="tabular-nums">{formatMinutes(r.minutes)} h</span> · {r.timed ? t("team.timed") : t("team.scheduled")}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-gray-900">{fmt.money(r.cents)}</span>
                    {r.inPayroll && <span className="block text-[11px] font-medium text-emerald-700">{t("work.onStatement")}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs text-gray-500">{t("work.payDisclaimer")}</p>
    </div>
  );
}
