import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatMinutes } from "@/features/team/payroll";
import { PAYROLL_TONES } from "@/lib/status";
import { Badge, Card, Notice, PageHeader, Table, td, th } from "@/components/ui";
import { AdjustmentForm, LineAmount, StatementActions, StatementNotes } from "../payroll-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("payroll.statement") };
}

export default async function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt } = ctx;
  const s = await db.payrollStatement.findFirst({
    where: { id, companyId: ctx.companyId },
    include: { cleaner: true, lines: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }] } },
  });
  if (!s) notFound();
  const editable = s.status === "DRAFT";
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ href: "/team/payroll", label: t("payroll.tab") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {s.cleaner.name}
            <Badge tone={PAYROLL_TONES[s.status]}>{t(`payroll.statuses.${s.status}`)}</Badge>
          </span>
        }
        subtitle={`${t("payroll.statement")} · ${fmt.date(s.periodStart)} – ${fmt.date(s.periodEnd)}`}
        actions={<StatementActions id={s.id} status={s.status} />}
      />
      <div className="mb-4">
        <Notice tone={s.status === "PUBLISHED" ? "success" : "info"}>{t(`payroll.statusHint.${s.status}`)}</Notice>
      </div>
      <Card padded={false} title={t("payroll.lines")}>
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
                <td className={td}>
                  {l.appointmentId ? (
                    <Link href={`/schedule/${l.appointmentId}`} className="hover:underline">
                      {l.description}
                    </Link>
                  ) : (
                    <span>
                      {l.description} <span className="text-xs text-gray-500">({t("payroll.adjustment")})</span>
                    </span>
                  )}
                </td>
                <td className={`${td} text-right tabular-nums`}>{l.minutes ? formatMinutes(l.minutes) : "—"}</td>
                <td className={`${td} text-right`}>
                  <LineAmount id={l.id} cents={l.amountCents} editable={editable} />
                </td>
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
      {editable && (
        <Card title={t("payroll.addAdjustment")} className="mt-6">
          <AdjustmentForm statementId={s.id} today={ctx.today} />
        </Card>
      )}
      <Card title={t("payroll.notes")} className="mt-6">
        <StatementNotes id={s.id} notes={s.notes} editable={s.status !== "PUBLISHED"} />
        {s.approvedAt && <p className="mt-3 text-xs text-gray-500">{t("payroll.approvedBy", { name: s.approvedBy ?? "—", date: fmt.dateTime(s.approvedAt) })}</p>}
        {s.publishedAt && <p className="text-xs text-gray-500">{t("payroll.publishedOn", { date: fmt.dateTime(s.publishedAt) })}</p>}
      </Card>
    </div>
  );
}
