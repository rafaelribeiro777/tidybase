import { notFound } from "next/navigation";
import { requireWorker } from "@/lib/context";
import { formatMinutes } from "@/features/team/payroll";
import { loadMyStatement } from "@/features/jobs/job-access";
import { Card, PageHeader, Table, td, th } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("payroll.statement") };
}

export default async function MyStatementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireWorker();
  const { t, fmt } = m;
  const s = await loadMyStatement(m, id); // own + published only
  if (!s) notFound();
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/work/pay", label: t("work.nav.pay") }} title={t("payroll.statement")} subtitle={`${fmt.date(s.periodStart)} – ${fmt.date(s.periodEnd)}`} />
      <Card padded={false}>
        <Table>
          <thead>
            <tr>
              <th className={th}>{t("appointments.date")}</th>
              <th className={th}>{t("pdf.description")}</th>
              <th className={`${th} text-right`}>{t("team.hours")}</th>
              <th className={`${th} text-right`}>{t("invoices.amount")}</th>
            </tr>
          </thead>
          <tbody>
            {s.lines.map((l) => (
              <tr key={l.id}>
                <td className={`${td} whitespace-nowrap`}>{fmt.date(l.date)}</td>
                <td className={td}>{l.description}</td>
                <td className={`${td} text-right tabular-nums`}>{l.minutes ? formatMinutes(l.minutes) : "—"}</td>
                <td className={`${td} text-right tabular-nums`}>{fmt.money(l.amountCents)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        <div className="flex justify-end gap-8 px-5 py-4 text-sm">
          <span className="text-gray-600">
            {t("team.hours")}: <span className="tabular-nums text-gray-900">{formatMinutes(s.minutes)}</span>
          </span>
          <span className="text-base font-semibold">
            {t("pdf.total")}: <span className="tabular-nums">{fmt.money(s.totalCents)}</span>
          </span>
        </div>
      </Card>
      {s.notes && (
        <Card title={t("payroll.notes")}>
          <p className="whitespace-pre-line text-sm text-gray-700">{s.notes}</p>
        </Card>
      )}
    </div>
  );
}
