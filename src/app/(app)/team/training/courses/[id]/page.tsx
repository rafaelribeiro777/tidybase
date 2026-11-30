import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { assignmentStatus, parseItems } from "@/features/training/training";
import { deleteCourse, setCourseActive } from "@/features/training/training-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, Notice, PageHeader, Table, td, th } from "@/components/ui";
import { AssignForm, AssignmentActions, CourseEditor, RequireUpdateForm, StatusBadge } from "../../training-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("training.nav.courses") };
}

export default async function TrainingCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const course = await db.trainingCourse.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      versions: { orderBy: { version: "desc" }, include: { _count: { select: { assignments: true } } } },
      onboardingItems: { select: { id: true } },
      assignments: {
        orderBy: [{ status: "asc" }, { assignedAt: "desc" }],
        include: { cleaner: { select: { id: true, name: true, position: true, active: true } }, courseVersion: { select: { version: true } } },
      },
    },
  });
  if (!course) notFound();
  const current = course.versions.find((v) => v.version === course.currentVersion)!;
  const people = await db.cleaner.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, position: true } });
  const completedOld = new Map<string, { id: string; name: string; position: string; completedVersion: number }>();
  for (const a of course.assignments) {
    if (a.status === "COMPLETED" && a.courseVersion.version < course.currentVersion && a.cleaner.active) {
      const hasCurrent = course.assignments.some((x) => x.cleanerId === a.cleanerId && x.versionId === current.id);
      const prev = completedOld.get(a.cleanerId);
      if (!hasCurrent && (!prev || prev.completedVersion < a.courseVersion.version)) completedOld.set(a.cleanerId, { ...a.cleaner, completedVersion: a.courseVersion.version });
    }
  }
  const needUpdate = [...completedOld.values()];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        back={{ href: "/team/training/courses", label: t("training.nav.courses") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {course.title}
            <Badge>v{course.currentVersion}</Badge>
            {course.onboardingItems.length > 0 && <Badge tone="violet">{t("training.inOnboarding")}</Badge>}
            {!course.active && <Badge tone="gray">{t("training.archived")}</Badge>}
          </span>
        }
        actions={
          <>
            <ActionButton action={setCourseActive} fields={{ id: course.id, active: course.active ? "false" : "true" }} icon={course.active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}>
              {course.active ? t("training.archive") : t("training.restore")}
            </ActionButton>
            <ActionButton action={deleteCourse} fields={{ id: course.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("training.deleteConfirm")}>
              {t("common.delete")}
            </ActionButton>
          </>
        }
      />

      {needUpdate.length > 0 && course.active && (
        <div className="mb-6">
          <Card title={t("training.updateTitle", { version: course.currentVersion })}>
            <p className="mb-3 text-sm text-gray-600">{t("training.updateText", { count: needUpdate.length, version: course.currentVersion })}</p>
            <RequireUpdateForm courseId={course.id} version={course.currentVersion} people={needUpdate} />
          </Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t("training.editCourse")}>
            <CourseEditor
              course={{ id: course.id, title: current.title, description: current.description, estimatedMinutes: current.estimatedMinutes, items: parseItems(current.content), versionId: current.id }}
              versionInUse={current._count.assignments > 0}
              nextVersion={course.currentVersion + 1}
            />
          </Card>

          <Card title={t("training.assignments", { count: course.assignments.length })} padded={false}>
            {course.assignments.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-500">{t("training.noAssignments")}</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th className={th}>{t("training.person")}</th>
                    <th className={th}>{t("training.status")}</th>
                    <th className={`${th} hidden md:table-cell`}>{t("training.deadline")}</th>
                    <th className={`${th} text-right`} />
                  </tr>
                </thead>
                <tbody>
                  {course.assignments.map((a) => {
                    const st = assignmentStatus(a, today);
                    return (
                      <tr key={a.id}>
                        <td className={td}>
                          <Link href={`/team/${a.cleaner.id}#training`} className="font-medium text-gray-900 hover:underline">
                            {a.cleaner.name}
                          </Link>
                          <span className="block text-xs text-gray-500">
                            v{a.courseVersion.version} · {t(`training.sources.${a.source}`)} · {a.required ? t("training.mandatory") : t("training.optional")}
                          </span>
                        </td>
                        <td className={td}>
                          <StatusBadge status={st} label={t(`training.statuses.${st}`)} />
                          {a.completedAt && (
                            <span className="block text-xs text-gray-500">
                              {fmt.date(a.completedAt.toISOString().slice(0, 10))}
                              {a.completedByName ? ` · ${a.completedByName}` : ""}
                            </span>
                          )}
                        </td>
                        <td className={`${td} hidden text-sm text-gray-600 md:table-cell`}>{a.dueDate ? fmt.date(a.dueDate) : "—"}</td>
                        <td className={`${td} text-right`}>
                          <AssignmentActions a={{ id: a.id, required: a.required, dueDate: a.dueDate, status: a.status }} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t("training.assignTitle")}>
            {course.active ? <AssignForm courseId={course.id} people={people} /> : <Notice>{t("training.archivedNoAssign")}</Notice>}
          </Card>
          <Card title={t("training.versions")}>
            <ul className="space-y-3 text-sm">
              {course.versions.map((v) => (
                <li key={v.id}>
                  <p className="flex items-center gap-2 font-medium text-gray-900">
                    v{v.version}
                    {v.version === course.currentVersion && <Badge tone="green">{t("training.current")}</Badge>}
                  </p>
                  <p className="text-xs text-gray-500">
                    {fmt.dateTime(v.createdAt)}
                    {v.createdByName ? ` · ${v.createdByName}` : ""} · {t("training.versionAssigned", { count: v._count.assignments })}
                  </p>
                  {v.changeNote && <p className="text-xs text-gray-700">{v.changeNote}</p>}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-gray-500">{t("training.versionsHelp")}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
