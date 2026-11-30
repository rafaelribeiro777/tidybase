"use server";

// Training & Development — management actions (ADMIN group only: every action starts with requireCtx()).
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx, type Ctx } from "@/lib/context";
import { saveDocument } from "@/lib/storage";
import { getTemplate, isTemplateKey } from "@/features/training/training-templates";
import { TRAINING_ROLES, isSafeUrl, parseItems, type TrainingItem } from "@/features/training/training";
import { fail, parseForm, zBool, zDateOpt, zIntOpt, zOpt, zReq, type ActionResult } from "@/lib/validation";
import { audit } from "@/features/messaging/notify";
import { assignCourse, runOnboarding } from "./assignments";
import { withToast } from "@/lib/action-helpers";

const actor = (ctx: Ctx) => ({ type: "USER" as const, id: ctx.user.id, name: ctx.user.name });

function refresh(courseId?: string) {
  revalidatePath("/team/training", "layout");
  if (courseId) revalidatePath(`/team/training/courses/${courseId}`);
  revalidatePath("/work", "layout");
}

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

export async function saveTrainingSettings(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const on = fd.get("trainingAutoOnboarding") === "on" || fd.get("trainingAutoOnboarding") === "true";
  await db.company.update({ where: { id: ctx.companyId }, data: { trainingAutoOnboarding: on } });
  await audit(ctx.companyId, actor(ctx), on ? "trainingLog.autoOnboardingOn" : "trainingLog.autoOnboardingOff", { type: "company", id: ctx.companyId });
  refresh();
  return { ok: true, message: on ? "training.autoOn" : "training.autoOff" };
}

// ---------------------------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------------------------

const courseSchema = z.object({ title: zReq(150), description: zOpt(1000), estimatedMinutes: zIntOpt(1, 1000) });

export async function createCourse(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(courseSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const course = await db.trainingCourse.create({
    data: {
      companyId: ctx.companyId,
      title: p.data.title,
      versions: { create: { version: 1, title: p.data.title, description: p.data.description ?? null, estimatedMinutes: p.data.estimatedMinutes ?? null, createdByName: ctx.user.name } },
    },
  });
  await audit(ctx.companyId, actor(ctx), "trainingLog.courseCreated", { type: "trainingCourse", id: course.id });
  redirect(withToast(`/team/training/courses/${course.id}`, "training.courseCreated"));
}

/** Copies a suggested template into the company as an ordinary, editable course (not assigned to anyone). */
export async function copyTemplate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const key = String(fd.get("key") || "");
  if (!isTemplateKey(key)) return { ok: false, message: "validation.invalid" };
  const tpl = getTemplate(key, ctx.locale);
  const items: TrainingItem[] = tpl.sections.map((s) => ({ id: crypto.randomUUID(), type: "TEXT", title: s.title, body: s.body }));
  const course = await db.trainingCourse.create({
    data: {
      companyId: ctx.companyId,
      title: tpl.title,
      templateKey: key,
      versions: { create: { version: 1, title: tpl.title, description: tpl.description, estimatedMinutes: tpl.minutes, content: JSON.stringify(items), createdByName: ctx.user.name } },
    },
  });
  await audit(ctx.companyId, actor(ctx), "trainingLog.templateUsed", { type: "trainingCourse", id: course.id }, { template: key });
  redirect(withToast(`/team/training/courses/${course.id}`, "training.templateCopied"));
}

/**
 * Saves a course. If anyone has been assigned the current version, the changes become a NEW version:
 * completed records keep pointing at the version they completed, and open assignments move to the
 * new version. A manager then decides whether people who completed an older version must redo it.
 */
export async function saveCourse(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const course = await db.trainingCourse.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  if (!course) return { ok: false, message: "common.notFound" };
  const p = parseForm(courseSchema.extend({ changeNote: zOpt(500) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const current = await db.trainingCourseVersion.findUnique({ where: { courseId_version: { courseId: course.id, version: course.currentVersion } } });
  if (!current) return { ok: false, message: "common.notFound" };
  const currentItems = parseItems(current.content);

  let incoming: unknown;
  try {
    incoming = JSON.parse(String(fd.get("content") || "[]"));
  } catch {
    return { ok: false, message: "validation.invalid" };
  }
  if (!Array.isArray(incoming) || incoming.length > 50) return { ok: false, message: "training.errors.tooManyItems" };
  const items: TrainingItem[] = [];
  const errors: Record<string, string> = {};
  for (const raw of incoming as Record<string, unknown>[]) {
    const id = typeof raw.id === "string" && /^[\w-]{6,64}$/.test(raw.id) ? raw.id : crypto.randomUUID();
    const type = raw.type === "LINK" || raw.type === "FILE" ? raw.type : "TEXT";
    const title = String(raw.title ?? "").trim().slice(0, 200);
    if (!title) {
      errors[`item_${id}`] = "training.errors.itemTitle";
      continue;
    }
    if (type === "TEXT") {
      const body = String(raw.body ?? "").trim();
      if (body.length > 10000) errors[`item_${id}`] = "validation.tooLong";
      items.push({ id, type, title, body });
    } else if (type === "LINK") {
      const url = String(raw.url ?? "").trim();
      if (!isSafeUrl(url)) errors[`item_${id}`] = "training.errors.url";
      items.push({ id, type, title, url, body: String(raw.body ?? "").trim().slice(0, 2000) || undefined });
    } else {
      const file = fd.get(`file_${id}`);
      if (file instanceof File && file.size > 0) {
        const saved = await saveDocument(ctx.companyId, file);
        if ("error" in saved) {
          errors[`item_${id}`] = saved.error;
          continue;
        }
        items.push({ id, type, title, fileKey: saved.key, fileName: file.name.slice(0, 120), fileType: saved.type, body: String(raw.body ?? "").trim().slice(0, 2000) || undefined });
      } else {
        // Keep an existing file only if it really belongs to this course's current version.
        const prev = currentItems.find((i) => i.id === id && i.type === "FILE" && i.fileKey && i.fileKey === raw.fileKey);
        if (!prev) errors[`item_${id}`] = "training.errors.fileMissing";
        else items.push({ ...prev, title, body: String(raw.body ?? "").trim().slice(0, 2000) || undefined });
      }
    }
  }
  if (Object.keys(errors).length) return { ok: false, message: Object.values(errors)[0], errors };

  const d = p.data;
  const data = { title: d.title, description: d.description ?? null, estimatedMinutes: d.estimatedMinutes ?? null, content: JSON.stringify(items) };
  const inUse = await db.trainingAssignment.count({ where: { versionId: current.id } });
  if (!inUse) {
    await db.$transaction([
      db.trainingCourseVersion.update({ where: { id: current.id }, data: { ...data, changeNote: d.changeNote ?? current.changeNote } }),
      db.trainingCourse.update({ where: { id: course.id }, data: { title: d.title } }),
    ]);
    await audit(ctx.companyId, actor(ctx), "trainingLog.courseEdited", { type: "trainingCourse", id: course.id }, { version: current.version });
    refresh(course.id);
    return { ok: true, message: "training.saved" };
  }
  const nextVersion = course.currentVersion + 1;
  const moved = await db.$transaction(async (tx) => {
    const v = await tx.trainingCourseVersion.create({ data: { courseId: course.id, version: nextVersion, ...data, changeNote: d.changeNote ?? null, createdByName: ctx.user.name } });
    await tx.trainingCourse.update({ where: { id: course.id }, data: { title: d.title, currentVersion: nextVersion } });
    // Open assignments follow the latest procedure; completed ones stay on the version that was completed.
    const res = await tx.trainingAssignment.updateMany({ where: { courseId: course.id, status: { not: "COMPLETED" } }, data: { versionId: v.id } });
    return res.count;
  });
  await audit(ctx.companyId, actor(ctx), "trainingLog.newVersion", { type: "trainingCourse", id: course.id }, { version: nextVersion, openAssignmentsMoved: moved });
  refresh(course.id);
  return { ok: true, message: "training.savedNewVersion", messageVars: { version: nextVersion, count: moved } };
}

export async function setCourseActive(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const active = fd.get("active") === "true";
  const res = await db.trainingCourse.updateMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId }, data: { active } });
  if (!res.count) return { ok: false, message: "common.notFound" };
  refresh(String(fd.get("id")));
  return { ok: true, message: active ? "training.courseRestored" : "training.courseArchived" };
}

export async function deleteCourse(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const course = await db.trainingCourse.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId }, include: { _count: { select: { assignments: true } } } });
  if (!course) return { ok: false, message: "common.notFound" };
  if (course._count.assignments > 0) {
    // Training history is kept: a course that was ever assigned can only be archived.
    await db.trainingCourse.update({ where: { id: course.id }, data: { active: false } });
    refresh(course.id);
    return { ok: true, message: "training.archivedInstead" };
  }
  await db.trainingCourse.delete({ where: { id: course.id } });
  await audit(ctx.companyId, actor(ctx), "trainingLog.courseDeleted", { type: "trainingCourse", id: course.id }, { title: course.title });
  redirect(withToast("/team/training/courses", "training.courseDeleted"));
}

// ---------------------------------------------------------------------------------------------
// Onboarding program
// ---------------------------------------------------------------------------------------------

export async function saveOnboardingItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ courseId: zReq(50), required: zBool, dueDays: zIntOpt(0, 365) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const course = await db.trainingCourse.findFirst({ where: { id: p.data.courseId, companyId: ctx.companyId, active: true } });
  if (!course) return fail({ courseId: "validation.required" });
  const roles = fd.getAll("roles").map(String).filter((r) => (TRAINING_ROLES as readonly string[]).includes(r));
  if (!roles.length) return fail({ roles: "training.errors.roles" });
  const existing = await db.onboardingItem.findUnique({ where: { companyId_courseId: { companyId: ctx.companyId, courseId: course.id } } });
  if (existing) {
    await db.onboardingItem.update({ where: { id: existing.id }, data: { required: p.data.required, dueDays: p.data.dueDays ?? null, roles: JSON.stringify(roles) } });
  } else {
    const last = await db.onboardingItem.findFirst({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "desc" } });
    await db.onboardingItem.create({ data: { companyId: ctx.companyId, courseId: course.id, required: p.data.required, dueDays: p.data.dueDays ?? null, roles: JSON.stringify(roles), sortOrder: (last?.sortOrder ?? -1) + 1 } });
  }
  await audit(ctx.companyId, actor(ctx), "trainingLog.onboardingChanged", { type: "trainingCourse", id: course.id });
  refresh();
  return { ok: true, message: "settings.saved" };
}

export async function removeOnboardingItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.onboardingItem.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  refresh();
  return { ok: true, message: "training.removedFromProgram" };
}

export async function moveOnboardingItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const items = await db.onboardingItem.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" } });
  const i = items.findIndex((x) => x.id === String(fd.get("id") || ""));
  const j = fd.get("dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= items.length) return { ok: true };
  [items[i], items[j]] = [items[j], items[i]];
  await db.$transaction(items.map((x, k) => db.onboardingItem.update({ where: { id: x.id }, data: { sortOrder: k } })));
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------------------------

async function memberIds(ctx: Ctx, fd: FormData) {
  if (fd.get("everyone") === "true") {
    const roles = fd.getAll("roles").map(String).filter((r) => (TRAINING_ROLES as readonly string[]).includes(r));
    const rows = await db.cleaner.findMany({ where: { companyId: ctx.companyId, active: true, ...(roles.length ? { position: { in: roles } } : {}) }, select: { id: true } });
    return rows.map((r) => r.id);
  }
  return fd.getAll("cleanerIds").map(String);
}

/** Manually assigns a course (current version) to chosen team members. */
export async function assignTraining(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ courseId: zReq(50), required: zBool, dueDate: zDateOpt }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  if (p.data.dueDate && p.data.dueDate < ctx.today) return fail({ dueDate: "validation.pastDate" });
  const ids = await memberIds(ctx, fd);
  if (!ids.length) return fail({ cleanerIds: "training.errors.noPeople" });
  const created = await assignCourse({ companyId: ctx.companyId, cleanerIds: ids, courseId: p.data.courseId, required: p.data.required, dueDate: p.data.dueDate ?? null, source: "MANUAL", byName: ctx.user.name });
  await audit(ctx.companyId, actor(ctx), "trainingLog.assigned", { type: "trainingCourse", id: p.data.courseId }, { count: created.length });
  refresh(p.data.courseId);
  for (const id of created) revalidatePath(`/team/${id}`);
  return { ok: true, message: created.length ? "training.assignedCount" : "training.nothingAssigned", messageVars: { count: created.length }, tone: created.length ? "success" : "info" };
}

/** People who completed an older version must complete the current one (manager's decision). */
export async function requireLatestVersion(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ courseId: zReq(50), required: zBool, dueDate: zDateOpt }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  if (p.data.dueDate && p.data.dueDate < ctx.today) return fail({ dueDate: "validation.pastDate" });
  const ids = fd.getAll("cleanerIds").map(String);
  if (!ids.length) return fail({ cleanerIds: "training.errors.noPeople" });
  const created = await assignCourse({ companyId: ctx.companyId, cleanerIds: ids, courseId: p.data.courseId, required: p.data.required, dueDate: p.data.dueDate ?? null, source: "UPDATE", byName: ctx.user.name });
  await audit(ctx.companyId, actor(ctx), "trainingLog.updateRequired", { type: "trainingCourse", id: p.data.courseId }, { count: created.length });
  refresh(p.data.courseId);
  return { ok: true, message: "training.assignedCount", messageVars: { count: created.length } };
}

/** Runs the onboarding program for an existing team member (e.g. hired before onboarding existed). */
export async function assignOnboardingTo(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const member = await db.cleaner.findFirst({ where: { id: String(fd.get("cleanerId") || ""), companyId: ctx.companyId } });
  if (!member) return { ok: false, message: "common.notFound" };
  const count = await runOnboarding(ctx.companyId, member.id, ctx.user.name, { force: true });
  revalidatePath(`/team/${member.id}`);
  refresh();
  return { ok: true, message: count ? "training.assignedCount" : "training.nothingAssigned", messageVars: { count }, tone: count ? "success" : "info" };
}

async function openAssignment(ctx: Ctx, id: string) {
  return db.trainingAssignment.findFirst({ where: { id, companyId: ctx.companyId } });
}

export async function updateAssignment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const a = await openAssignment(ctx, String(fd.get("id") || ""));
  if (!a) return { ok: false, message: "common.notFound" };
  if (a.status === "COMPLETED") return { ok: false, message: "training.completedLocked" };
  const p = parseForm(z.object({ required: zBool, dueDate: zDateOpt }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  await db.trainingAssignment.update({ where: { id: a.id }, data: { required: p.data.required, dueDate: p.data.dueDate ?? null } });
  revalidatePath(`/team/${a.cleanerId}`);
  refresh(a.courseId);
  return { ok: true, message: "settings.saved" };
}

/** Removes an assignment that isn't completed yet. Completed training is permanent history. */
export async function removeAssignment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const a = await openAssignment(ctx, String(fd.get("id") || ""));
  if (!a) return { ok: false, message: "common.notFound" };
  if (a.status === "COMPLETED") return { ok: false, message: "training.completedLocked" };
  await db.trainingAssignment.delete({ where: { id: a.id } });
  await audit(ctx.companyId, actor(ctx), "trainingLog.assignmentRemoved", { type: "cleaner", id: a.cleanerId }, { courseId: a.courseId });
  revalidatePath(`/team/${a.cleanerId}`);
  refresh(a.courseId);
  return { ok: true, message: "training.assignmentRemoved" };
}

/** A manager records a completion (e.g. training given in person). */
export async function recordCompletion(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const a = await openAssignment(ctx, String(fd.get("id") || ""));
  if (!a) return { ok: false, message: "common.notFound" };
  if (a.status === "COMPLETED") return { ok: true };
  const note = String(fd.get("note") || "").trim().slice(0, 500) || null;
  await db.trainingAssignment.update({ where: { id: a.id }, data: { status: "COMPLETED", completedAt: new Date(), completedByName: ctx.user.name, completionNote: note, startedAt: a.startedAt ?? new Date() } });
  await audit(ctx.companyId, actor(ctx), "trainingLog.completionRecorded", { type: "cleaner", id: a.cleanerId }, { courseId: a.courseId });
  revalidatePath(`/team/${a.cleanerId}`);
  refresh(a.courseId);
  return { ok: true, message: "training.completionRecorded" };
}
