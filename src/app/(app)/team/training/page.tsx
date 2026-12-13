import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { assignmentStatus } from "@/features/training/training";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Stat, Table, td, th } from "@/components/ui";
import { TeamTabs } from "../team-tabs";
import { TrainingNav } from "./training-nav";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("training.tab") };
}

// Training progress for the whole team (Owner/Manager only).
export default async function TrainingProgressPage() {
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const [courses, members, assignments] = await Promise.all([
    db.trainingCourse.count({ where: { companyId: ctx.companyId } }),
    db.cleaner.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, position: true, color: true } }),
    db.trainingAssignment.findMany({
      where: { companyId: ctx.companyId },
      select: { id: true, cleanerId: true, status: true, dueDate: true, required: true, completedAt: true, completedByName: true, cleaner: { select: { name: true } }, courseVersion: { select: { title: true, version: true } } },
      orderBy: { assignedAt: "desc" },
    }),
  ]);
  const withStatus = assignments.map((a) => ({ ...a, st: assignmentStatus(a, today) }));
  const open = withStatus.filter((a) => a.status !== "COMPLETED");
  const overdue = withStatus.filter((a) => a.st === "OVERDUE");
  const since = new Date(`${addDays(today, -30)}T00:00:00Z`);
  const recent = withStatus
    .filter((a) => a.status === "COMPLETED" && a.completedAt && a.completedAt >= since)
    .sort((x, y) => (y.completedAt?.getTime() ?? 0) - (x.completedAt?.getTime() ?? 0));
  const rows = members.map((m) => {
    const mine = withStatus.filter((a) => a.cleanerId === m.id);
    const pending = mine.filter((a) => a.status !== "COMPLETED");
    const next = pending.filter((a) => a.dueDate).sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))[0];
    return { ...m, total: mine.length, done: mine.length - pending.length, overdue: mine.filter((a) => a.st === "OVERDUE").length, requiredOpen: pending.filter((a) => a.required).length, next };
  });

  return (
    <div>
      <PageHeader title={t("nav.team")} subtitle={t("training.subtitle")} />
      <TeamTabs active="training" t={t} />
      <TrainingNav active="progress" t={t} />
      {courses === 0 ? (
        <Card>
          <EmptyState
            icon={GraduationCap}
            title={t("training.emptyTitle")}
            text={t("training.emptyText")}
            action={<LinkButton href="/team/training/courses">{t("training.getStarted")}</LinkButton>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("training.stats.open")} value={open.length} />
            <Stat label={t("training.stats.overdue")} value={overdue.length} tone={overdue.length ? "warn" : "default"} />
            <Stat label={t("training.stats.completed30")} value={recent.length} tone={recent.length ? "good" : "default"} />
            <Stat label={t("training.stats.courses")} value={courses} />
          </div>
          <Card title={t("training.byPerson")} padded={false}>
            <Table>
              <thead>
                <tr>
                  <th className={th}>{t("training.person")}</th>
                  <th className={th}>{t("training.progress")}</th>
                  <th className={`${th} hidden sm:table-cell`}>{t("training.nextDeadline")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className={td}>
                      <Link href={`/team/${r.id}#training`} className="flex items-center gap-2 font-medium text-gray-900 hover:underline">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                        {r.name}
                      </Link>
                      <span className="text-xs text-gray-500">{t(`roles.${r.position}`)}</span>
                    </td>
                    <td className={td}>
                      {r.total === 0 ? (
                        <span className="text-sm text-gray-500">{t("training.nothingAssignedShort")}</span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="tabular-nums">{t("training.doneOf", { done: r.done, total: r.total })}</span>
                          <span className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-200">
                            <span className="block h-full bg-brand-500" style={{ width: `${Math.round((r.done / r.total) * 100)}%` }} />
                          </span>
                          {r.overdue > 0 && <Badge tone="red">{t("training.overdueCount", { count: r.overdue })}</Badge>}
                          {r.requiredOpen > 0 && r.overdue === 0 && <Badge tone="orange">{t("training.requiredOpen", { count: r.requiredOpen })}</Badge>}
                        </span>
                      )}
                    </td>
                    <td className={`${td} hidden text-sm text-gray-600 sm:table-cell`}>{r.next ? `${fmt.date(r.next.dueDate!)} · ${r.next.courseVersion.title}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card title={t("training.recentCompletions")}>
            {recent.length === 0 ? (
              <p className="text-sm text-gray-500">{t("training.noRecent")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {recent.slice(0, 12).map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2">
                    <span>
                      <span className="font-medium text-gray-900">{a.cleaner.name}</span> · {a.courseVersion.title} <span className="text-gray-500">v{a.courseVersion.version}</span>
                    </span>
                    <span className="text-gray-500">{a.completedAt ? fmt.dateTime(a.completedAt) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
