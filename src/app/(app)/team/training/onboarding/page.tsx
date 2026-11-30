import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { parseRoles } from "@/features/training/training";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { TeamTabs } from "../../team-tabs";
import { TrainingNav } from "../training-nav";
import { AutoOnboardingToggle, OnboardingItemControls, OnboardingItemForm } from "../training-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("training.nav.onboarding") };
}

// Training & Development settings: automatic onboarding (off by default) and the company's own program.
export default async function OnboardingSettingsPage() {
  const ctx = await requireCtx();
  const { t } = ctx;
  const [items, courses] = await Promise.all([
    db.onboardingItem.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" }, include: { course: { select: { id: true, title: true, active: true, currentVersion: true } } } }),
    db.trainingCourse.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  const available = courses.filter((c) => !items.some((i) => i.courseId === c.id));

  return (
    <div>
      <PageHeader title={t("nav.team")} subtitle={t("training.subtitle")} />
      <TeamTabs active="training" t={t} />
      <TrainingNav active="onboarding" t={t} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t("training.settingsTitle")}>
            <AutoOnboardingToggle on={ctx.company.trainingAutoOnboarding} />
            <p className="mt-3 text-xs text-gray-500">{ctx.company.trainingAutoOnboarding ? t("training.autoOnHelp") : t("training.autoOffHelp")}</p>
          </Card>

          <Card title={t("training.programTitle")}>
            {items.length === 0 ? (
              <p className="text-sm text-gray-500">{t("training.programEmpty")}</p>
            ) : (
              <ol className="divide-y divide-gray-100">
                {items.map((item, idx) => {
                  const roles = parseRoles(item.roles);
                  return (
                    <li key={item.id} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900">
                            {idx + 1}.{" "}
                            <Link href={`/team/training/courses/${item.course.id}`} className="hover:underline">
                              {item.course.title}
                            </Link>
                          </p>
                          <p className="mt-1 flex flex-wrap gap-1.5">
                            <Badge tone={item.required ? "blue" : "gray"}>{item.required ? t("training.mandatory") : t("training.optional")}</Badge>
                            <Badge>{item.dueDays != null ? t("training.dueInDays", { count: item.dueDays }) : t("training.noDeadline")}</Badge>
                            {roles.map((r) => (
                              <Badge key={r} tone="violet">
                                {t(`roles.${r}`)}
                              </Badge>
                            ))}
                            {!item.course.active && <Badge tone="red">{t("training.archived")}</Badge>}
                          </p>
                        </div>
                        <span className="flex items-center gap-1">
                          <OnboardingItemForm item={{ courseId: item.courseId, required: item.required, dueDays: item.dueDays, roles }} />
                          <OnboardingItemControls id={item.id} first={idx === 0} last={idx === items.length - 1} />
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          <Card title={t("training.addToProgram")}>
            {available.length ? (
              <OnboardingItemForm courses={available} />
            ) : (
              <p className="text-sm text-gray-500">
                {courses.length ? t("training.allInProgram") : t("training.noCoursesYet")}{" "}
                <Link href="/team/training/courses" className="text-brand-700 hover:underline">
                  {t("training.nav.courses")}
                </Link>
              </p>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Notice>{t("training.programHelp")}</Notice>
          <Notice tone="warn">{t("training.changesHelp")}</Notice>
        </div>
      </div>
    </div>
  );
}
