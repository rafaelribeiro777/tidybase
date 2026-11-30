import Link from "next/link";
import { requireWorker } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { formatMinutes } from "@/features/team/payroll";
import { listMyEarnings, listMyStatements } from "@/features/jobs/job-access";
import { Card, PageHeader, Stat, Table, td, th } from "@/components/ui";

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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label={t("work.myRate")} value={rate} />
        <Stat label={t("work.last30")} value={fmt.money(total)} hint={t("team.jobsHours", { jobs: rows.length, hours: formatMinutes(minutes) })} />
        <Stat label={t("payroll.statements")} value={statements.length} />
      </div>

      <Card title={t("payroll.statements")} padded={false}>
        {statements.length === 0 ? (
          <p className="px-5 py-4 text-sm text-gray-500">{t("work.noStatements")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {statements.map((s) => (
              <li key={s.id}>
                <Link href={`/work/pay/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                  <span className="text-sm text-gray-900">
                    {fmt.dayMonth(s.periodStart)} – {fmt.date(s.periodEnd)}
                    <span className="block text-xs text-gray-500">{formatMinutes(s.minutes)} h</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{fmt.money(s.totalCents)}</span>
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
          <Table>
            <thead>
              <tr>
                <th className={th}>{t("appointments.date")}</th>
                <th className={th}>{t("team.job")}</th>
                <th className={`${th} text-right`}>{t("team.hours")}</th>
                <th className={`${th} text-right`}>{t("team.pay")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>{fmt.date(r.date)}</td>
                  <td className={td}>
                    <Link href={`/work/jobs/${r.id}`} className="hover:underline">
                      {r.serviceName ?? t("invoices.cleaningService")}
                    </Link>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>
                    {formatMinutes(r.minutes)}
                    <span className="block text-[11px] text-gray-500">{r.timed ? t("team.timed") : t("team.scheduled")}</span>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>
                    {fmt.money(r.cents)}
                    {r.inPayroll && <span className="block text-[11px] text-emerald-700">{t("work.onStatement")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="text-xs text-gray-500">{t("work.payDisclaimer")}</p>
    </div>
  );
}
