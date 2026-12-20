import Link from "next/link";
import { CheckCircle2, ChevronRight, GraduationCap } from "lucide-react";
import { db } from "@/lib/db";
import { requireWorker } from "@/lib/context";
import { assignmentStatus } from "@/features/training/training";
import { renderNotification } from "@/features/messaging/notify";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.training") };
}

const TONES = { ASSIGNED: "gold", IN_PROGRESS: "orange", COMPLETED: "green", OVERDUE: "red" } as const;

// A team member's own training only (scoped by their worker profile).
export default async function MyTrainingPage() {
  const m = await requireWorker();
  const { t, fmt, today } = m;
  const [assignments, notes] = await Promise.all([
    db.trainingAssignment.findMany({
      where: { companyId: m.companyId, cleanerId: m.cleanerId },
      orderBy: [{ sortOrder: "asc" }, { assignedAt: "asc" }],
      include: { courseVersion: { select: { title: true, description: true, version: true, estimatedMinutes: true } } },
    }),
    db.notification.findMany({ where: { companyId: m.companyId, audience: "WORKER", cleanerId: m.cleanerId, readAt: null }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  if (notes.length) await db.notification.updateMany({ where: { id: { in: notes.map((n) => n.id) } }, data: { readAt: new Date() } });
  const rows = assignments.map((a) => ({ ...a, st: assignmentStatus(a, today) }));
  const todo = rows
    .filter((a) => a.status !== "COMPLETED")
    .sort((a, b) => Number(b.required) - Number(a.required) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const done = rows.filter((a) => a.status === "COMPLETED").sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));

  const Row = ({ a }: { a: (typeof rows)[number] }) => (
    <li>
      <Link href={`/work/training/${a.id}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-gray-50 active:bg-gray-100">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${a.status === "COMPLETED" ? "bg-emerald-50 ring-emerald-100" : "bg-brand-50 ring-brand-100"}`}>
          {a.status === "COMPLETED" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden /> : <GraduationCap className="h-5 w-5 text-brand-700" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-gray-900">{a.courseVersion.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
            <Badge tone={TONES[a.st as keyof typeof TONES] ?? "gray"}>{t(`training.statuses.${a.st}`)}</Badge>
            <span>
              {[
                a.required ? t("training.mandatory") : t("training.optional"),
                a.status !== "COMPLETED" && a.dueDate ? t("training.dueOn", { date: fmt.date(a.dueDate) }) : null,
                a.completedAt ? fmt.date(a.completedAt.toISOString().slice(0, 10)) : null,
                a.courseVersion.estimatedMinutes ? t("training.minutesShort", { count: a.courseVersion.estimatedMinutes }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
      </Link>
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("work.nav.training")} subtitle={t("training.workSubtitle")} />
      {notes.length > 0 && (
        <ul className="space-y-2">
          {notes.map((n) => {
            const r = renderNotification(t, fmt, "worker", n.kind, n.params);
            return (
              <li key={n.id} className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm">
                <p className="font-medium text-brand-900">{r.title}</p>
                <p className="text-brand-800">{r.body}</p>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={GraduationCap} title={t("training.workEmpty")} />
        </Card>
      ) : (
        <>
          <Card title={t("training.toDo", { count: todo.length })} padded={false}>
            {todo.length === 0 ? <p className="px-5 py-4 text-sm text-gray-500">{t("training.allDone")}</p> : <ul className="divide-y divide-gray-100">{todo.map((a) => <Row key={a.id} a={a} />)}</ul>}
          </Card>
          {done.length > 0 && (
            <Card title={t("training.completedTitle")} padded={false}>
              <ul className="divide-y divide-gray-100">
                {done.map((a) => (
                  <Row key={a.id} a={a} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
