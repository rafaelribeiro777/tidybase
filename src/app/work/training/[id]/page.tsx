import { notFound } from "next/navigation";
import { ExternalLink, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { requireWorker } from "@/lib/context";
import { assignmentStatus, isSafeUrl, parseItems } from "@/features/training/training";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { CompleteTraining } from "./complete-training";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.training") };
}

export default async function MyTrainingCourse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireWorker();
  const { t, fmt, today } = m;
  // Only the signed-in team member's own assignment, showing the exact version assigned to them.
  const a = await db.trainingAssignment.findFirst({
    where: { id, companyId: m.companyId, cleanerId: m.cleanerId },
    include: { courseVersion: true },
  });
  if (!a) notFound();
  if (a.status === "ASSIGNED") await db.trainingAssignment.update({ where: { id: a.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
  const v = a.courseVersion;
  const items = parseItems(v.content);
  const st = assignmentStatus({ ...a, status: a.status === "ASSIGNED" ? "IN_PROGRESS" : a.status }, today);
  const tone = st === "COMPLETED" ? "green" : st === "OVERDUE" ? "red" : "orange";

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/work/training", label: t("work.nav.training") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {v.title}
            <Badge tone={tone}>{t(`training.statuses.${st}`)}</Badge>
          </span>
        }
        subtitle={[
          a.required ? t("training.mandatory") : t("training.optional"),
          a.dueDate && a.status !== "COMPLETED" ? t("training.dueOn", { date: fmt.date(a.dueDate) }) : null,
          v.estimatedMinutes ? t("training.minutesShort", { count: v.estimatedMinutes }) : null,
          `v${v.version}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      {v.description && <p className="text-gray-700">{v.description}</p>}
      {items.length === 0 && <Notice>{t("training.noMaterialsWorker")}</Notice>}
      <ol className="space-y-4">
        {items.map((it, idx) => (
          <li key={it.id}>
            <Card title={`${idx + 1}. ${it.title}`}>
              {it.type === "TEXT" && <div className="whitespace-pre-line text-[15px] leading-relaxed text-gray-800">{it.body}</div>}
              {it.type === "LINK" && it.url && isSafeUrl(it.url) && (
                <div className="space-y-2">
                  {it.body && <p className="text-sm text-gray-700">{it.body}</p>}
                  <a href={it.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                    <ExternalLink className="h-4 w-4" /> {t("training.openLink")}
                  </a>
                </div>
              )}
              {it.type === "FILE" && it.fileKey && (
                <div className="space-y-2">
                  {it.body && <p className="text-sm text-gray-700">{it.body}</p>}
                  {it.fileType?.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/training/files/${v.id}/${it.id}`} alt={it.title} className="max-h-[28rem] rounded-lg border border-gray-200" />
                  ) : (
                    <a href={`/api/training/files/${v.id}/${it.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                      <FileText className="h-4 w-4" /> {it.fileName ?? t("training.file")}
                    </a>
                  )}
                </div>
              )}
            </Card>
          </li>
        ))}
      </ol>
      {a.status === "COMPLETED" ? (
        <Notice tone="success">{t("training.completedOn", { date: a.completedAt ? fmt.dateTime(a.completedAt) : "" })}</Notice>
      ) : (
        <CompleteTraining id={a.id} />
      )}
    </div>
  );
}
