import { notFound } from "next/navigation";
import { requireWorker } from "@/lib/context";
import { formatMinutes } from "@/features/team/payroll";
import { loadMyStatement } from "@/features/jobs/job-access";
import { Card, PageHeader } from "@/components/ui";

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
        <ul className="divide-y divide-gray-100">
          {s.lines.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{l.description}</span>
                <span className="block text-xs text-gray-500">
                  {fmt.date(l.date)}
                  {l.minutes ? <span className="tabular-nums"> · {formatMinutes(l.minutes)} h</span> : null}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{fmt.money(l.amountCents)}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-b-2xl border-t border-gray-200 bg-gray-50/70 px-5 py-4 text-sm">
          <span className="text-gray-600">
            {t("team.hours")}: <span className="font-medium tabular-nums text-gray-900">{formatMinutes(s.minutes)}</span>
          </span>
          <span className="text-base font-semibold text-gray-900">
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
