import Link from "next/link";
import { Copy } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { TEMPLATE_KEYS, getTemplate } from "@/features/training/training-templates";
import { parseItems } from "@/features/training/training";
import { copyTemplate } from "@/features/training/training-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, PageHeader, Table, td, th } from "@/components/ui";
import { TeamTabs } from "../../team-tabs";
import { TrainingNav } from "../training-nav";
import { NewCourseForm } from "../training-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("training.nav.courses") };
}

export default async function TrainingCoursesPage() {
  const ctx = await requireCtx();
  const { t } = ctx;
  const courses = await db.trainingCourse.findMany({
    where: { companyId: ctx.companyId },
    orderBy: [{ active: "desc" }, { title: "asc" }],
    include: {
      versions: { orderBy: { version: "desc" }, take: 1, select: { content: true, estimatedMinutes: true } },
      onboardingItems: { select: { id: true } },
      assignments: { select: { status: true } },
    },
  });
  const usedTemplates = new Map(courses.filter((c) => c.templateKey).map((c) => [c.templateKey!, c.id]));

  return (
    <div>
      <PageHeader title={t("nav.team")} subtitle={t("training.subtitle")} />
      <TeamTabs active="training" t={t} />
      <TrainingNav active="courses" t={t} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t("training.yourCourses")} padded={false}>
            {courses.length === 0 ? (
              <p className="px-5 py-6 text-sm text-gray-500">{t("training.noCourses")}</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th className={th}>{t("training.course")}</th>
                    <th className={`${th} hidden sm:table-cell`}>{t("training.materials")}</th>
                    <th className={th}>{t("training.assignedDone")}</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((c) => {
                    const done = c.assignments.filter((a) => a.status === "COMPLETED").length;
                    return (
                      <tr key={c.id} className="hover:bg-gray-50">
                        <td className={td}>
                          <Link href={`/team/training/courses/${c.id}`} className="font-medium text-gray-900 hover:underline">
                            {c.title}
                          </Link>
                          <span className="mt-0.5 flex flex-wrap gap-1">
                            <Badge>v{c.currentVersion}</Badge>
                            {c.onboardingItems.length > 0 && <Badge tone="violet">{t("training.inOnboarding")}</Badge>}
                            {!c.active && <Badge tone="gray">{t("training.archived")}</Badge>}
                          </span>
                        </td>
                        <td className={`${td} hidden text-sm text-gray-600 sm:table-cell`}>
                          {t("training.materialsCount", { count: parseItems(c.versions[0]?.content).length })}
                          {c.versions[0]?.estimatedMinutes ? ` · ${t("training.minutesShort", { count: c.versions[0].estimatedMinutes })}` : ""}
                        </td>
                        <td className={`${td} text-sm tabular-nums text-gray-700`}>
                          {done} / {c.assignments.length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
          <Card title={t("training.newCourse")}>
            <NewCourseForm />
          </Card>
        </div>
        <Card title={t("training.templates")}>
          <p className="mb-4 text-xs text-gray-500">{t("training.templatesIntro")}</p>
          <ul className="space-y-3">
            {TEMPLATE_KEYS.map((k) => {
              const tpl = getTemplate(k, ctx.locale);
              const used = usedTemplates.get(k);
              return (
                <li key={k} className="rounded-lg border border-gray-200 p-3">
                  <p className="text-sm font-medium text-gray-900">{tpl.title}</p>
                  <p className="text-xs text-gray-500">
                    {tpl.description} · {t("training.minutesShort", { count: tpl.minutes })}
                  </p>
                  <div className="mt-2">
                    {used ? (
                      <Link href={`/team/training/courses/${used}`} className="text-xs font-medium text-brand-700 hover:underline">
                        {t("training.templateInUse")}
                      </Link>
                    ) : (
                      <ActionButton action={copyTemplate} fields={{ key: k }} icon={<Copy className="h-3.5 w-3.5" />}>
                        {t("training.useTemplate")}
                      </ActionButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
