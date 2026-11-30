// Demo data for Training & Development (section 18). Called from seed.ts for the isDemo company only.
//
// It shows a company that CHOSE to use training: five courses (four copied from suggested templates and
// edited, one written from scratch), an onboarding program with automatic onboarding turned on, a course
// that was updated to version 2 (with people who completed version 1 waiting for a manager's decision),
// and assignments in every state, including one overdue. Two templates are left unused on purpose.
import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { addDays } from "../src/lib/dates";
import { getTemplate, type TemplateKey } from "../src/features/training/training-templates";
import type { TrainingItem } from "../src/features/training/training";

type Ctx = {
  db: PrismaClient;
  cid: string;
  today: string;
  // [Maria (supervisor), Joana, Carmen, Lucia, Rosa (supervisor)]
  cleaners: { id: string; name: string }[];
};

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);
const text = (title: string, body: string): TrainingItem => ({ id: crypto.randomUUID(), type: "TEXT", title, body });
const OWNER = "Ana Rivera";

export async function seedTrainingDemo({ db, cid, today, cleaners }: Ctx) {
  const [maria, joana, carmen, , rosa] = cleaners;
  await db.company.update({ where: { id: cid }, data: { trainingAutoOnboarding: true } });

  // A course copied from a template (version 1), optionally with extra materials.
  const fromTemplate = async (key: TemplateKey, extra: TrainingItem[] = [], createdDaysAgo = 60) => {
    const tpl = getTemplate(key, "en");
    const items = [...tpl.sections.map((s) => text(s.title, s.body)), ...extra];
    const course = await db.trainingCourse.create({
      data: {
        companyId: cid,
        title: tpl.title,
        templateKey: key,
        createdAt: daysAgo(createdDaysAgo),
        versions: { create: { version: 1, title: tpl.title, description: tpl.description, estimatedMinutes: tpl.minutes, content: JSON.stringify(items), createdByName: OWNER, createdAt: daysAgo(createdDaysAgo) } },
      },
      include: { versions: true },
    });
    return { course, v1: course.versions[0], items };
  };

  const intro = await fromTemplate("INTRO", [], 70);
  const safety = await fromTemplate("SAFETY", [], 70);
  const bathKitchen = await fromTemplate("BATH_KITCHEN", [{ id: crypto.randomUUID(), type: "LINK", title: "Video: bathroom in 20 minutes", url: "https://www.youtube.com/results?search_query=professional+bathroom+cleaning", body: "Watch before your first deep clean." }], 65);
  const security = await fromTemplate("SECURITY", [], 65);
  const conduct = await fromTemplate("CONDUCT", [], 50);

  // Safety was updated: version 2 adds the new descaler and its safety data sheet.
  const safetyV2Items = [
    ...safety.items,
    text("New: bathroom descaler", "We switched to a stronger descaler for hard-water stains. Spray, wait 3 minutes, scrub and rinse well. Never use it on marble or natural stone, and never with bleach products."),
    { id: crypto.randomUUID(), type: "LINK" as const, title: "Descaler safety data sheet", url: "https://www.osha.gov/hazcom", body: "Read the first-aid and handling sections." },
  ];
  const safetyV2 = await db.trainingCourseVersion.create({
    data: {
      courseId: safety.course.id,
      version: 2,
      title: safety.v1.title,
      description: safety.v1.description,
      estimatedMinutes: (safety.v1.estimatedMinutes ?? 20) + 5,
      content: JSON.stringify(safetyV2Items),
      changeNote: "Added the new bathroom descaler and its safety data sheet.",
      createdByName: OWNER,
      createdAt: daysAgo(3),
    },
  });
  await db.trainingCourse.update({ where: { id: safety.course.id }, data: { currentVersion: 2 } });

  // A course the company wrote from scratch (not from a template).
  const petsTitle = "Working in homes with pets";
  const pets = await db.trainingCourse.create({
    data: {
      companyId: cid,
      title: petsTitle,
      createdAt: daysAgo(20),
      versions: {
        create: {
          version: 1,
          title: petsTitle,
          description: "How we keep pets safe and calm while we clean.",
          estimatedMinutes: 10,
          createdByName: OWNER,
          createdAt: daysAgo(20),
          content: JSON.stringify([
            text("Before you start", "Check the job notes for pets. Ask where the pet should stay, and keep doors and gates closed behind you."),
            text("Products", "Keep buckets and sprays out of reach. Let floors dry before pets walk on them. Never leave cleaning products open."),
            text("If something happens", "If a pet gets out or seems unwell, call your supervisor right away, then the office."),
          ]),
        },
      },
    },
  });
  const petsV1 = await db.trainingCourseVersion.findFirstOrThrow({ where: { courseId: pets.id } });

  // The onboarding program (the company's choices: order, mandatory, deadlines, roles).
  const BOTH = JSON.stringify(["SUPERVISOR", "EMPLOYEE"]);
  await db.onboardingItem.createMany({
    data: [
      { companyId: cid, courseId: intro.course.id, required: true, dueDays: 3, roles: BOTH, sortOrder: 0 },
      { companyId: cid, courseId: safety.course.id, required: true, dueDays: 7, roles: BOTH, sortOrder: 1 },
      { companyId: cid, courseId: security.course.id, required: true, dueDays: 7, roles: BOTH, sortOrder: 2 },
      { companyId: cid, courseId: bathKitchen.course.id, required: true, dueDays: 14, roles: JSON.stringify(["EMPLOYEE"]), sortOrder: 3 },
      { companyId: cid, courseId: conduct.course.id, required: false, dueDays: 30, roles: BOTH, sortOrder: 4 },
    ],
  });

  type A = {
    cleaner: { id: string; name: string };
    courseId: string;
    versionId: string;
    source?: "ONBOARDING" | "MANUAL" | "UPDATE";
    required?: boolean;
    dueDate?: string | null;
    assignedDaysAgo: number;
    status?: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED";
    startedDaysAgo?: number;
    completedDaysAgo?: number;
    recordedBy?: string; // a manager recorded it (e.g. done in person)
    sortOrder?: number;
  };
  const assign = (a: A) =>
    db.trainingAssignment.create({
      data: {
        companyId: cid,
        cleanerId: a.cleaner.id,
        courseId: a.courseId,
        versionId: a.versionId,
        source: a.source ?? "MANUAL",
        required: a.required ?? true,
        dueDate: a.dueDate ?? null,
        status: a.status ?? "ASSIGNED",
        assignedByName: OWNER,
        assignedAt: daysAgo(a.assignedDaysAgo),
        startedAt: a.startedDaysAgo != null ? daysAgo(a.startedDaysAgo) : a.completedDaysAgo != null ? daysAgo(a.completedDaysAgo) : null,
        completedAt: a.completedDaysAgo != null ? daysAgo(a.completedDaysAgo) : null,
        completedByName: a.completedDaysAgo != null ? (a.recordedBy ?? a.cleaner.name) : null,
        sortOrder: a.sortOrder ?? 0,
      },
    });

  // Maria (supervisor): trained on everything, but on Safety version 1 → waiting for a decision on v2.
  await assign({ cleaner: maria, courseId: intro.course.id, versionId: intro.v1.id, assignedDaysAgo: 60, status: "COMPLETED", completedDaysAgo: 58, sortOrder: 0 });
  await assign({ cleaner: maria, courseId: safety.course.id, versionId: safety.v1.id, assignedDaysAgo: 60, status: "COMPLETED", completedDaysAgo: 55, sortOrder: 1 });
  await assign({ cleaner: maria, courseId: security.course.id, versionId: security.v1.id, assignedDaysAgo: 60, status: "COMPLETED", completedDaysAgo: 55, sortOrder: 2 });
  await assign({ cleaner: maria, courseId: conduct.course.id, versionId: conduct.v1.id, required: false, assignedDaysAgo: 30, status: "COMPLETED", completedDaysAgo: 1, sortOrder: 4 });

  // Carmen: Safety v1 recorded in person by the owner; Bathroom & Kitchen done; Pets assigned.
  await assign({ cleaner: carmen, courseId: intro.course.id, versionId: intro.v1.id, assignedDaysAgo: 45, status: "COMPLETED", completedDaysAgo: 44, sortOrder: 0 });
  await assign({ cleaner: carmen, courseId: safety.course.id, versionId: safety.v1.id, assignedDaysAgo: 45, status: "COMPLETED", completedDaysAgo: 40, recordedBy: OWNER, sortOrder: 1 });
  await assign({ cleaner: carmen, courseId: bathKitchen.course.id, versionId: bathKitchen.v1.id, assignedDaysAgo: 45, status: "COMPLETED", completedDaysAgo: 12, sortOrder: 3 });
  await assign({ cleaner: carmen, courseId: pets.id, versionId: petsV1.id, assignedDaysAgo: 4, dueDate: addDays(today, 10), sortOrder: 5 });

  // Rosa (supervisor): only the introduction so far.
  await assign({ cleaner: rosa, courseId: intro.course.id, versionId: intro.v1.id, assignedDaysAgo: 25, status: "COMPLETED", completedDaysAgo: 24, sortOrder: 0 });

  // Joana (the demo employee login): onboarding in progress, one overdue, Safety moved to v2 while open.
  const onb = { cleaner: joana, source: "ONBOARDING" as const, assignedDaysAgo: 9 };
  await assign({ ...onb, courseId: intro.course.id, versionId: intro.v1.id, dueDate: addDays(today, -6), status: "COMPLETED", completedDaysAgo: 8, sortOrder: 0 });
  await assign({ ...onb, courseId: safety.course.id, versionId: safetyV2.id, dueDate: addDays(today, -2), status: "IN_PROGRESS", startedDaysAgo: 5, sortOrder: 1 });
  await assign({ ...onb, courseId: security.course.id, versionId: security.v1.id, dueDate: addDays(today, -2), sortOrder: 2 });
  await assign({ ...onb, courseId: bathKitchen.course.id, versionId: bathKitchen.v1.id, dueDate: addDays(today, 5), sortOrder: 3 });
  await assign({ ...onb, courseId: conduct.course.id, versionId: conduct.v1.id, required: false, dueDate: addDays(today, 21), sortOrder: 4 });
  // Lucia has no training on purpose: nothing is assigned unless the company decides to.

  // Notifications: Joana's (shown on her Training page) and the office's.
  await db.notification.createMany({
    data: [
      { companyId: cid, audience: "WORKER", cleanerId: joana.id, kind: "onboardingAssigned", params: JSON.stringify({ count: 5 }), link: "/work/training", createdAt: daysAgo(9), readAt: daysAgo(9) },
      { companyId: cid, audience: "WORKER", cleanerId: joana.id, kind: "trainingUpdated", params: JSON.stringify({ course: safetyV2.title, version: 2 }), link: "/work/training", createdAt: daysAgo(3) },
      { companyId: cid, audience: "ADMIN", kind: "trainingCompleted", params: JSON.stringify({ name: maria.name, course: conduct.v1.title }), link: `/team/${maria.id}`, createdAt: daysAgo(1) },
    ],
  });

  await db.auditLog.createMany({
    data: [
      { companyId: cid, actorType: "USER", actorName: OWNER, action: "trainingLog.newVersion", entityType: "trainingCourse", entityId: safety.course.id, details: JSON.stringify({ version: 2, openAssignmentsMoved: 1 }), createdAt: daysAgo(3) },
      { companyId: cid, actorType: "SYSTEM", actorName: OWNER, action: "trainingLog.onboardingAssigned", entityType: "cleaner", entityId: joana.id, details: JSON.stringify({ count: 5, automatic: true }), createdAt: daysAgo(9) },
    ],
  });
}
