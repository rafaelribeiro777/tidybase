"use server";

// Training — Supervisor/Employee side. A team member can only complete their OWN assignments.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireWorker } from "@/lib/context";
import type { ActionResult } from "@/lib/validation";
import { audit, notifyAdmins } from "@/features/messaging/notify";

export async function completeTraining(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await requireWorker();
  const a = await db.trainingAssignment.findFirst({
    where: { id: String(fd.get("id") || ""), companyId: m.companyId, cleanerId: m.cleanerId },
    include: { courseVersion: { select: { title: true, version: true } } },
  });
  if (!a) return { ok: false, message: "common.notFound" };
  if (a.status === "COMPLETED") return { ok: true };
  if (fd.get("acknowledged") !== "on") return { ok: false, errors: { acknowledged: "training.errors.acknowledge" } };
  await db.trainingAssignment.update({ where: { id: a.id }, data: { status: "COMPLETED", completedAt: new Date(), completedByName: m.user.name, startedAt: a.startedAt ?? new Date() } });
  await audit(m.companyId, { type: "USER", id: m.user.id, name: m.user.name }, "trainingLog.completed", { type: "cleaner", id: m.cleanerId }, { courseId: a.courseId, version: a.courseVersion.version });
  await notifyAdmins(m.companyId, "trainingCompleted", { name: m.user.name, course: a.courseVersion.title }, `/team/${m.cleanerId}`);
  revalidatePath("/work", "layout");
  revalidatePath("/team/training", "layout");
  return { ok: true, message: "training.youCompleted" };
}
