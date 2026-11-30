import Link from "next/link";
import { UsersRound } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { endOfMonth, startOfMonth } from "@/lib/dates";
import { formatMinutes, jobPay, workedMinutes } from "@/features/team/payroll";
import { Badge, Card, EmptyState, PageHeader, Table, td, th } from "@/components/ui";
import { AccountControls, AddManagerForm, AddMemberToggle } from "./team-forms";
import { TeamTabs } from "./team-tabs";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.team") };
}

export default async function TeamPage() {
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const from = startOfMonth(today);
  const to = endOfMonth(today);
  const [members, admins, monthJobs] = await Promise.all([
    db.cleaner.findMany({ where: { companyId: ctx.companyId }, include: { user: true }, orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.user.findMany({ where: { companyId: ctx.companyId, role: { in: ["OWNER", "MANAGER"] } }, orderBy: [{ role: "desc" }, { name: "asc" }] }),
    db.appointment.findMany({
      where: { companyId: ctx.companyId, status: "COMPLETED", date: { gte: from, lte: to } },
      select: { priceCents: true, durationMin: true, timeEntries: { select: { startedAt: true, endedAt: true } }, cleaners: { select: { cleanerId: true, payOverrideCents: true } } },
    }),
  ]);
  const stats = new Map<string, { jobs: number; minutes: number; cents: number }>();
  for (const m of members) stats.set(m.id, { jobs: 0, minutes: 0, cents: 0 });
  for (const j of monthJobs) {
    const worked = workedMinutes(j.timeEntries);
    for (const c of j.cleaners) {
      const m = members.find((x) => x.id === c.cleanerId);
      const s = stats.get(c.cleanerId);
      if (!m || !s) continue;
      const p = jobPay(m, j, worked || null, c.payOverrideCents);
      s.jobs++;
      s.minutes += p.minutes;
      s.cents += p.cents;
    }
  }
  const payLabel = (m: (typeof members)[number]) =>
    m.payType === "PER_JOB" ? t("team.perJobValue", { amount: fmt.money(m.perJobCents) }) : m.payType === "PERCENT" ? t("team.percentValue", { pct: m.payPercent }) : t("team.hourlyValue", { amount: fmt.money(m.hourlyCostCents) });

  return (
    <div>
      <PageHeader title={t("nav.team")} subtitle={t("team.subtitle")} />
      <TeamTabs active="team" t={t} />

      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("team.members")}</h2>
          <AddMemberToggle />
        </div>
        <Card padded={false}>
          {members.length === 0 ? (
            <EmptyState icon={UsersRound} title={t("team.empty")} text={t("team.emptyText")} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>{t("team.name")}</th>
                  <th className={th}>{t("team.position")}</th>
                  <th className={`${th} hidden md:table-cell`}>{t("team.login")}</th>
                  <th className={`${th} hidden lg:table-cell`}>{t("team.compensation")}</th>
                  <th className={`${th} text-right`}>{t("team.thisMonth")}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const s = stats.get(m.id)!;
                  return (
                    <tr key={m.id} className={m.active ? "hover:bg-gray-50" : "opacity-60 hover:bg-gray-50"}>
                      <td className={td}>
                        <Link href={`/team/${m.id}`} className="flex items-center gap-2 font-medium text-gray-900 hover:underline">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                          {m.name}
                        </Link>
                        {!m.active && <span className="text-xs text-gray-500">{t("team.inactive")}</span>}
                      </td>
                      <td className={td}>
                        <Badge tone={m.position === "SUPERVISOR" ? "blue" : "gray"}>{t(`roles.${m.position}`)}</Badge>
                        {m.user && (m.user.role === "OWNER" || m.user.role === "MANAGER") && (
                          <Badge tone="violet" className="ml-1">
                            {t(`roles.${m.user.role}`)}
                          </Badge>
                        )}
                      </td>
                      <td className={`${td} hidden text-gray-600 md:table-cell`}>
                        {m.user ? (m.user.active ? m.user.email : <span className="text-red-600">{t("team.disabled")}</span>) : <span className="text-gray-400">{t("team.noLogin")}</span>}
                      </td>
                      <td className={`${td} hidden text-gray-600 lg:table-cell`}>{payLabel(m)}</td>
                      <td className={`${td} text-right text-sm`}>
                        <span className="tabular-nums text-gray-900">{fmt.money(s.cents)}</span>
                        <span className="block text-xs text-gray-500">{t("team.jobsHours", { jobs: s.jobs, hours: formatMinutes(s.minutes) })}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{t("team.administrators")}</h2>
            <p className="text-xs text-gray-500">{t("team.administratorsHint")}</p>
          </div>
          <AddManagerForm />
        </div>
        <Card padded={false}>
          <ul className="divide-y divide-gray-100">
            {admins.map((u) => (
              <li key={u.id} className="px-5 py-4">
                <p className="mb-1 font-medium text-gray-900">{u.name}</p>
                <AccountControls
                  account={{ userId: u.id, email: u.email, role: u.role, active: u.active, mustChangePassword: u.mustChangePassword, lastLoginAt: u.lastLoginAt, isSelf: u.id === ctx.user.id }}
                />
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}
