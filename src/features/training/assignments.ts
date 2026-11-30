// Training & Development — server-only helpers (assignment rules). Not server actions.
//
// Principles:
//  • Each company controls its own program. Nothing is assigned unless the company configured it
//    (automatic onboarding is OFF by default) or a manager assigns it.
//  • An assignment always points at a specific course VERSION, and completed assignments are never
//    changed or deleted, so updating a course never rewrites anyone's training history.
import { db } from "@/lib/db";
import { addDays, todayIn } from "@/lib/dates";
import { parseRoles } from "@/features/training/training";
import { audit, notifyWorker } from "@/features/messaging/notify";

type Assign = {
  companyId: string;
  cleanerIds: string[];
  courseId: string;
  required: boolean;
  dueDate: string | null;
  source: "ONBOARDING" | "MANUAL" | "UPDATE";
  byName: string;
  sortOrder?: number;
  notify?: boolean;
};

/**
 * Assigns the course's CURRENT version to each team member who doesn't already have it open.
 * Returns the ids of the team members who got a new assignment.
 */
export async function assignCourse(a: Assign): Promise<string[]> {
  const course = await db.trainingCourse.findFirst({ where: { id: a.courseId, companyId: a.companyId, active: true } });
  if (!course) return [];
  const version = await db.trainingCourseVersion.findUnique({ where: { courseId_version: { courseId: course.id, version: course.currentVersion } } });
  if (!version) return [];
  const members = await db.cleaner.findMany({ where: { companyId: a.companyId, id: { in: a.cleanerIds }, active: true }, select: { id: true } });
  const created: string[] = [];
  for (const m of members) {
    // Skip if they already have this version open or completed (no duplicates).
    const existing = await db.trainingAssignment.findFirst({
      where: { cleanerId: m.id, courseId: course.id, OR: [{ versionId: version.id }, { status: { not: "COMPLETED" } }] },
      select: { id: true },
    });
    if (existing) continue;
    await db.trainingAssignment.create({
      data: {
        companyId: a.companyId,
        cleanerId: m.id,
        courseId: course.id,
        versionId: version.id,
        source: a.source,
        required: a.required,
        dueDate: a.dueDate,
        assignedByName: a.byName,
        sortOrder: a.sortOrder ?? 0,
      },
    });
    created.push(m.id);
    if (a.notify !== false) {
      await notifyWorker(a.companyId, m.id, a.source === "UPDATE" ? "trainingUpdated" : "trainingAssigned", { course: version.title, dueDate: a.dueDate ?? "", version: version.version }, "/work/training");
    }
  }
  return created;
}

/**
 * Assigns the company's onboarding program to a team member, following the roles, order, mandatory
 * flags and deadlines the company configured. Without `force`, it only runs when the company turned
 * automatic onboarding ON — so creating a team member never assigns training otherwise.
 */
export async function runOnboarding(companyId: string, cleanerId: string, byName: string, opts: { force?: boolean } = {}) {
  const company = await db.company.findUnique({ where: { id: companyId }, select: { trainingAutoOnboarding: true, timezone: true } });
  if (!company || (!opts.force && !company.trainingAutoOnboarding)) return 0;
  const member = await db.cleaner.findFirst({ where: { id: cleanerId, companyId }, select: { id: true, position: true } });
  if (!member) return 0;
  const today = todayIn(company.timezone);
  const items = await db.onboardingItem.findMany({ where: { companyId, course: { active: true } }, orderBy: { sortOrder: "asc" } });
  let count = 0;
  for (const item of items) {
    if (!parseRoles(item.roles).includes(member.position as "SUPERVISOR" | "EMPLOYEE")) continue;
    const got = await assignCourse({
      companyId,
      cleanerIds: [member.id],
      courseId: item.courseId,
      required: item.required,
      dueDate: item.dueDays != null ? addDays(today, item.dueDays) : null,
      source: "ONBOARDING",
      byName,
      sortOrder: item.sortOrder,
      notify: false,
    });
    count += got.length;
  }
  if (count > 0) {
    await notifyWorker(companyId, member.id, "onboardingAssigned", { count }, "/work/training");
    await audit(companyId, { type: "SYSTEM", name: byName }, "trainingLog.onboardingAssigned", { type: "cleaner", id: member.id }, { count, automatic: !opts.force });
  }
  return count;
}

/** Open (not completed) training of a team member, for badges. */
export async function openTrainingCount(cleanerId: string) {
  return db.trainingAssignment.count({ where: { cleanerId, status: { not: "COMPLETED" } } });
}

export async function unreadWorkerNotifications(cleanerId: string) {
  return db.notification.count({ where: { audience: "WORKER", cleanerId, readAt: null } });
}
