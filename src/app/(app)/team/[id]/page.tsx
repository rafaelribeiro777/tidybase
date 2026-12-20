import Link from "next/link";
import { notFound } from "next/navigation";
import { GraduationCap, MessageSquare } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays, isDate } from "@/lib/dates";
import { formatMinutes, jobCode, jobPay, workedMinutes } from "@/features/team/payroll";
import { APPOINTMENT_TONES } from "@/lib/status";
import { assignmentStatus } from "@/features/training/training";
import { assignOnboardingTo } from "@/features/training/training-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, LinkButton, PageHeader, Stat, Table, td, th } from "@/components/ui";
import { AccountControls, CreateLoginForm, DeleteMemberButton, MemberForm } from "../team-forms";
import { AssignForm, AssignmentActions, StatusBadge } from "../training/training-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.team") };
}

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const m = await db.cleaner.findFirst({ where: { id, companyId: ctx.companyId }, include: { user: true } });
  if (!m) notFound();
  const from = isDate(sp.from) ? sp.from : addDays(today, -30);
  const to = isDate(sp.to) ? sp.to : addDays(today, 14);

  const [jobs, statements] = await Promise.all([
    db.appointment.findMany({
      where: { companyId: ctx.companyId, date: { gte: from, lte: to }, cleaners: { some: { cleanerId: id } } },
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      select: {
        id: true,
        date: true,
        startTime: true,
        status: true,
        priceCents: true,
        durationMin: true,
        customer: { select: { name: true } },
        serviceType: { select: { name: true } },
        timeEntries: { select: { startedAt: true, endedAt: true } },
        cleaners: { where: { cleanerId: id }, select: { payOverrideCents: true } },
        payrollLines: { where: { cleanerId: id }, select: { statementId: true } },
      },
    }),
    db.payrollStatement.findMany({ where: { companyId: ctx.companyId, cleanerId: id }, orderBy: { periodEnd: "desc" }, take: 12 }),
  ]);
  const [training, activeCourses, onboardingCount] = await Promise.all([
    db.trainingAssignment.findMany({
      where: { companyId: ctx.companyId, cleanerId: id },
      orderBy: [{ status: "asc" }, { sortOrder: "asc" }, { assignedAt: "desc" }],
      include: { courseVersion: { select: { title: true, version: true } }, course: { select: { id: true, currentVersion: true } } },
    }),
    db.trainingCourse.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.onboardingItem.count({ where: { companyId: ctx.companyId } }),
  ]);
  const rows = jobs.map((j) => {
    const worked = workedMinutes(j.timeEntries);
    const pay = jobPay(m, j, worked || null, j.cleaners[0]?.payOverrideCents ?? null);
    return { ...j, worked, pay };
  });
  const done = rows.filter((r) => r.status === "COMPLETED");
  const totalMin = done.reduce((s, r) => s + r.pay.minutes, 0);
  const totalPay = done.reduce((s, r) => s + r.pay.cents, 0);
  const unpaid = done.filter((r) => r.payrollLines.length === 0).reduce((s, r) => s + r.pay.cents, 0);

  return (
    <div>
      <PageHeader
        back={{ href: "/team", label: t("nav.team") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: m.color }} />
            {m.name}
            <Badge tone={m.position === "SUPERVISOR" ? "gold" : "gray"}>{t(`roles.${m.position}`)}</Badge>
            {!m.active && <Badge tone="red">{t("team.inactive")}</Badge>}
          </span>
        }
        actions={
          m.user && !(m.user.role === "OWNER" || m.user.role === "MANAGER") ? (
            <LinkButton href={`/messages/${m.user.id}`} variant="secondary" icon={MessageSquare}>
              {t("team.message")}
            </LinkButton>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("team.completedJobs")} value={done.length} hint={`${fmt.date(from)} – ${fmt.date(to)}`} />
        <Stat label={t("team.hoursWorked")} value={formatMinutes(totalMin)} />
        <Stat label={t("team.earned")} value={fmt.money(totalPay)} />
        <Stat label={t("team.notYetInPayroll")} value={fmt.money(unpaid)} tone={unpaid ? "warn" : "default"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title={t("team.jobRecords")}
            padded={false}
            actions={
              <form action={`/team/${id}`} className="flex items-center gap-1 text-xs">
                <input type="date" name="from" defaultValue={from} aria-label={t("payroll.periodStart")} className="rounded border border-gray-300 px-1.5 py-1" />
                <span>–</span>
                <input type="date" name="to" defaultValue={to} aria-label={t("payroll.periodEnd")} className="rounded border border-gray-300 px-1.5 py-1" />
                <button className="rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-50">{t("common.apply")}</button>
              </form>
            }
          >
            {rows.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-500">{t("team.noJobs")}</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th className={th}>{t("appointments.date")}</th>
                    <th className={th}>{t("team.job")}</th>
                    <th className={`${th} hidden text-right sm:table-cell`}>{t("team.hours")}</th>
                    <th className={`${th} text-right`}>{t("team.pay")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className={`${td} whitespace-nowrap`}>
                        <Link href={`/schedule/${r.id}`} className="hover:underline">
                          {fmt.date(r.date)}
                        </Link>
                        <span className="block text-xs text-gray-500">{fmt.time(r.startTime)}</span>
                      </td>
                      <td className={td}>
                        <span className="block text-gray-900">{r.customer.name}</span>
                        <span className="text-xs text-gray-500">
                          {r.serviceType?.name ?? "—"} · #{jobCode(r.id)}{" "}
                        </span>
                        <Badge tone={APPOINTMENT_TONES[r.status]}>{t(`status.appointment.${r.status}`)}</Badge>
                      </td>
                      <td className={`${td} hidden text-right tabular-nums sm:table-cell`}>
                        {formatMinutes(r.pay.minutes)}
                        <span className="block text-[11px] text-gray-500">{r.worked ? t("team.timed") : t("team.scheduled")}</span>
                      </td>
                      <td className={`${td} text-right tabular-nums`}>
                        {fmt.money(r.pay.cents)}
                        {/* Phones: the hours column is hidden, so the hours sit under the pay. */}
                        <span className="block text-[11px] text-gray-500 sm:hidden">{formatMinutes(r.pay.minutes)}</span>
                        {r.payrollLines[0] && (
                          <Link href={`/team/payroll/${r.payrollLines[0].statementId}`} className="block text-[11px] text-brand-700 hover:underline">
                            {t("team.inPayroll")}
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <section id="training" className="scroll-mt-20">
            <Card
              title={t("training.tab")}
              actions={
                onboardingCount > 0 && m.active ? (
                  <ActionButton action={assignOnboardingTo} fields={{ cleanerId: m.id }} icon={<GraduationCap className="h-4 w-4" />} confirm={t("training.assignProgramConfirm")}>
                    {t("training.assignProgram")}
                  </ActionButton>
                ) : undefined
              }
              padded={false}
            >
              {training.length === 0 ? (
                <p className="px-5 py-4 text-sm text-gray-500">{t("training.nothingAssignedPerson")}</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {training.map((a) => {
                    const st = assignmentStatus(a, today);
                    return (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <div className="min-w-0">
                          <Link href={`/team/training/courses/${a.course.id}`} className="text-sm font-medium text-gray-900 hover:underline">
                            {a.courseVersion.title}
                          </Link>
                          <p className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                            <StatusBadge status={st} label={t(`training.statuses.${st}`)} />
                            <span>v{a.courseVersion.version}{a.courseVersion.version < a.course.currentVersion ? ` (${t("training.olderVersion")})` : ""}</span>
                            <span>· {a.required ? t("training.mandatory") : t("training.optional")}</span>
                            {a.dueDate && a.status !== "COMPLETED" && <span>· {t("training.dueOn", { date: fmt.date(a.dueDate) })}</span>}
                            {a.completedAt && <span>· {fmt.date(a.completedAt.toISOString().slice(0, 10))}{a.completedByName && a.completedByName !== m.name ? ` (${t("training.recordedBy", { name: a.completedByName })})` : ""}</span>}
                          </p>
                        </div>
                        <AssignmentActions a={{ id: a.id, required: a.required, dueDate: a.dueDate, status: a.status }} />
                      </li>
                    );
                  })}
                </ul>
              )}
              {m.active && activeCourses.length > 0 && (
                <details className="border-t border-gray-100 px-5 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-brand-700">{t("training.assignTitle")}</summary>
                  <div className="mt-3">
                    <AssignForm courses={activeCourses} fixedPersonId={m.id} />
                  </div>
                </details>
              )}
            </Card>
          </section>

          <Card title={t("team.profileAndPay")}>
            <MemberForm
              initial={{
                id: m.id,
                name: m.name,
                phone: m.phone,
                email: m.email,
                color: m.color,
                position: m.position,
                payType: m.payType,
                hourlyCostCents: m.hourlyCostCents,
                perJobCents: m.perJobCents,
                payPercent: m.payPercent,
                active: m.active,
              }}
            />
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t("team.loginAccess")}>
            {m.user ? (
              <AccountControls
                account={{ userId: m.user.id, email: m.user.email, role: m.user.role, active: m.user.active, mustChangePassword: m.user.mustChangePassword, lastLoginAt: m.user.lastLoginAt, isSelf: m.user.id === ctx.user.id }}
              />
            ) : (
              <CreateLoginForm cleanerId={m.id} email={m.email} position={m.position} />
            )}
            <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">{t(`team.accessSummary.${m.user ? m.user.role : m.position}`)}</p>
          </Card>

          <Card title={t("payroll.statements")}>
            {statements.length === 0 ? (
              <p className="text-sm text-gray-500">{t("payroll.none")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {statements.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link href={`/team/payroll/${s.id}`} className="text-gray-800 hover:underline">
                      {fmt.dayMonth(s.periodStart)} – {fmt.date(s.periodEnd)}
                    </Link>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{fmt.money(s.totalCents)}</span>
                      <Badge tone={s.status === "PUBLISHED" ? "green" : s.status === "APPROVED" ? "gold" : "gray"}>{t(`payroll.statuses.${s.status}`)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <DeleteMemberButton id={m.id} />
        </div>
      </div>
    </div>
  );
}
