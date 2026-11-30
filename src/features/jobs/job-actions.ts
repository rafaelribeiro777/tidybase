"use server";

// Job execution actions shared by the admin job page and the Supervisor/Employee portal.
// Every action re-checks the caller's permission AND assignment on the server.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember, type Member } from "@/lib/context";
import { scopeOf, type Permission } from "@/lib/permissions";
import { deleteFile, savePhoto } from "@/lib/storage";
import { parseMoneyToCents } from "@/lib/format";
import type { ActionResult } from "@/lib/validation";
import { assertJobAccess } from "./job-access";

const DENIED: ActionResult = { ok: false, message: "auth.forbidden" };

async function guard(permission: Permission, appointmentId: string): Promise<Member | null> {
  const m = await requireMember();
  if (scopeOf(m.role, permission) === false) return null;
  try {
    await assertJobAccess(m, appointmentId);
  } catch {
    return null;
  }
  return m;
}

function refresh(id: string) {
  revalidatePath(`/schedule/${id}`);
  revalidatePath(`/work/jobs/${id}`);
  revalidatePath("/work");
}

export async function startTimer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const m = await guard("jobStopwatch", id);
  if (!m) return DENIED;
  const job = await db.appointment.findUnique({ where: { id }, select: { status: true } });
  if (!job || job.status === "COMPLETED" || job.status === "CANCELLED" || job.status === "SKIPPED") return { ok: false, message: "jobs.notActive" };
  const running = await db.timeEntry.findFirst({ where: { appointmentId: id, endedAt: null } });
  if (!running) await db.timeEntry.create({ data: { companyId: m.companyId, appointmentId: id, startedAt: new Date(), startedById: m.user.id } });
  if (job.status === "SCHEDULED") await db.appointment.update({ where: { id }, data: { status: "IN_PROGRESS" } });
  refresh(id);
  return { ok: true, message: "jobs.timerStarted" };
}

export async function stopTimer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const m = await guard("jobStopwatch", id);
  if (!m) return DENIED;
  await db.timeEntry.updateMany({ where: { appointmentId: id, endedAt: null }, data: { endedAt: new Date() } });
  refresh(id);
  return { ok: true, message: "jobs.timerStopped" };
}

export async function completeJob(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const m = await guard("jobStopwatch", id);
  if (!m) return DENIED;
  // Only an active job can be finished; a finished job can't be started again from the field.
  const job = await db.appointment.findUnique({ where: { id }, select: { status: true } });
  if (!job || (job.status !== "SCHEDULED" && job.status !== "IN_PROGRESS")) return { ok: false, message: "jobs.notActive" };
  // Every checklist item must be ticked before the job can be finished.
  const remaining = await db.checklistItem.count({ where: { appointmentId: id, done: false } });
  if (remaining > 0) return { ok: false, message: "jobs.checklistIncomplete", messageVars: { count: remaining } };
  await db.$transaction([
    db.timeEntry.updateMany({ where: { appointmentId: id, endedAt: null }, data: { endedAt: new Date() } }),
    db.appointment.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } }),
  ]);
  refresh(id);
  revalidatePath("/dashboard");
  return { ok: true, message: "jobs.completed" };
}

/** Admins can correct stopwatch records. */
export async function deleteTimeEntry(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await requireMember();
  if (!m.isAdmin) return DENIED;
  const entry = await db.timeEntry.findFirst({ where: { id: String(fd.get("id") || ""), companyId: m.companyId } });
  if (!entry) return { ok: false, message: "common.notFound" };
  await db.timeEntry.delete({ where: { id: entry.id } });
  refresh(entry.appointmentId);
  return { ok: true, message: "jobs.entryDeleted" };
}

export async function toggleChecklistItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const itemId = String(fd.get("id") || "");
  const item = await db.checklistItem.findUnique({ where: { id: itemId } });
  if (!item) return { ok: false, message: "common.notFound" };
  const m = await guard("checklistsPhotos", item.appointmentId);
  if (!m) return DENIED;
  const done = !item.done;
  await db.checklistItem.update({
    where: { id: itemId },
    data: { done, doneAt: done ? new Date() : null, doneById: done ? m.user.id : null, doneByName: done ? m.user.name.split(" ")[0] : null },
  });
  refresh(item.appointmentId);
  return { ok: true };
}

export async function addChecklistItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const label = String(fd.get("label") || "").trim().slice(0, 200);
  const m = await guard("checklistsPhotos", id);
  if (!m || !m.isAdmin) return DENIED;
  if (!label) return { ok: false, errors: { label: "validation.required" } };
  const max = await db.checklistItem.aggregate({ where: { appointmentId: id }, _max: { sortOrder: true } });
  await db.$transaction([
    db.checklistItem.create({ data: { appointmentId: id, label, sortOrder: (max._max.sortOrder ?? 0) + 1 } }),
    // Edited by hand: later changes to the default checklist won't replace this visit's list.
    db.appointment.update({ where: { id }, data: { checklistCustomized: true } }),
  ]);
  refresh(id);
  return { ok: true };
}

export async function deleteChecklistItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const item = await db.checklistItem.findUnique({ where: { id: String(fd.get("id") || "") } });
  if (!item) return { ok: false, message: "common.notFound" };
  const m = await guard("checklistsPhotos", item.appointmentId);
  if (!m || !m.isAdmin) return DENIED;
  await db.$transaction([
    db.checklistItem.delete({ where: { id: item.id } }),
    db.appointment.update({ where: { id: item.appointmentId }, data: { checklistCustomized: true } }),
  ]);
  refresh(item.appointmentId);
  return { ok: true };
}

export async function uploadPhotos(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const kind = ["BEFORE", "AFTER", "ISSUE"].includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "AFTER";
  const m = await guard("checklistsPhotos", id);
  if (!m) return DENIED;
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  if (!files.length) return { ok: false, errors: { photos: "validation.required" } };
  let saved = 0;
  for (const file of files) {
    const r = await savePhoto(m.companyId, file);
    if ("error" in r) return { ok: false, message: r.error, errors: { photos: r.error } };
    await db.jobPhoto.create({ data: { companyId: m.companyId, appointmentId: id, key: r.key, kind, uploadedById: m.user.id, uploadedByName: m.user.name.split(" ")[0] } });
    saved++;
  }
  refresh(id);
  return { ok: true, message: "jobs.photosUploaded", messageVars: { count: saved } };
}

/** Admins can remove any photo; workers only their own. */
export async function deletePhoto(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const photo = await db.jobPhoto.findUnique({ where: { id: String(fd.get("id") || "") } });
  if (!photo) return { ok: false, message: "common.notFound" };
  const m = await guard("checklistsPhotos", photo.appointmentId);
  if (!m || (!m.isAdmin && photo.uploadedById !== m.user.id)) return DENIED;
  await db.jobPhoto.delete({ where: { id: photo.id } });
  await deleteFile(photo.key);
  refresh(photo.appointmentId);
  return { ok: true, message: "jobs.photoDeleted" };
}

/** Admin: fixed pay for one worker on one job (empty = use their normal pay settings). */
export async function setCrewPay(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("appointmentId") || "");
  const m = await guard("employeeManagement", id);
  if (!m) return DENIED;
  const cleanerId = String(fd.get("cleanerId") || "");
  const raw = String(fd.get("amount") || "").trim();
  const cents = raw ? parseMoneyToCents(raw) : null;
  if (raw && (cents == null || cents < 0)) return { ok: false, errors: { amount: "validation.money" }, message: "validation.money" };
  const res = await db.appointmentCleaner.updateMany({ where: { appointmentId: id, cleanerId }, data: { payOverrideCents: cents } });
  if (!res.count) return { ok: false, message: "common.notFound" };
  refresh(id);
  return { ok: true, message: "jobs.paySaved" };
}
