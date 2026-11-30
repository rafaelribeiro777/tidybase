import Link from "next/link";
import { Wallet } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays, startOfWeek } from "@/lib/dates";
import { formatMinutes } from "@/features/team/payroll";
import { PAYROLL_TONES } from "@/lib/status";
import { Badge, Card, EmptyState, PageHeader, Table, td, th, cn } from "@/components/ui";
import { TeamTabs } from "../team-tabs";
import { GeneratePayrollForm } from "./payroll-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("payroll.tab") };
}

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const filter = ["DRAFT", "APPROVED", "PUBLISHED"].includes(status ?? "") ? status! : "";
  const statements = await db.payrollStatement.findMany({
    where: { companyId: ctx.companyId, ...(filter ? { status: filter } : {}) },
    include: { cleaner: { select: { name: true, color: true } } },
    orderBy: [{ periodEnd: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  // Default period: last full week (Sunday–Saturday).
  const lastWeekStart = addDays(startOfWeek(today), -7);
  const totals = { DRAFT: 0, APPROVED: 0, PUBLISHED: 0 } as Record<string, number>;
  for (const s of statements) totals[s.status] = (totals[s.status] ?? 0) + s.totalCents;

  return (
    <div>
      <PageHeader title={t("nav.team")} subtitle={t("payroll.subtitle")} />
      <TeamTabs active="payroll" t={t} />
      <Card title={t("payroll.create")} className="mb-6">
        <p className="mb-4 text-sm text-gray-500">{t("payroll.createHint")}</p>
        <GeneratePayrollForm defaultStart={lastWeekStart} defaultEnd={addDays(lastWeekStart, 6)} />
      </Card>
      <div className="mb-4 flex flex-wrap gap-2">
        {["", "DRAFT", "APPROVED", "PUBLISHED"].map((s) => (
          <Link
            key={s || "all"}
            href={s ? `/team/payroll?status=${s}` : "/team/payroll"}
            className={cn("rounded-full border px-3 py-1 text-sm", filter === s ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}
          >
            {s ? `${t(`payroll.statuses.${s}`)} · ${fmt.money(totals[s] ?? 0)}` : t("common.all")}
          </Link>
        ))}
      </div>
      <Card padded={false}>
        {statements.length === 0 ? (
          <EmptyState icon={Wallet} title={t("payroll.none")} text={t("payroll.noneText")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>{t("team.name")}</th>
                <th className={th}>{t("payroll.period")}</th>
                <th className={`${th} hidden text-right sm:table-cell`}>{t("team.hours")}</th>
                <th className={`${th} text-right`}>{t("pdf.total")}</th>
                <th className={th}>{t("customers.status")}</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className={td}>
                    <Link href={`/team/payroll/${s.id}`} className="flex items-center gap-2 font-medium text-gray-900 hover:underline">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.cleaner.color }} />
                      {s.cleaner.name}
                    </Link>
                  </td>
                  <td className={`${td} text-gray-600`}>
                    {fmt.dayMonth(s.periodStart)} – {fmt.date(s.periodEnd)}
                  </td>
                  <td className={`${td} hidden text-right tabular-nums sm:table-cell`}>{formatMinutes(s.minutes)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmt.money(s.totalCents)}</td>
                  <td className={td}>
                    <Badge tone={PAYROLL_TONES[s.status]}>{t(`payroll.statuses.${s.status}`)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
