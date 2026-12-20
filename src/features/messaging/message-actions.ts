"use server";

// Messages between workers and management.
//   ADMIN (Owner/Manager): every thread in the company.
//   SUPERVISOR / EMPLOYEE: only their own thread with management.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/context";
import { isAdminRole } from "@/lib/permissions";
import { rateLimited } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/validation";
import { assertJobAccess } from "@/features/jobs/job-access";
import { messageLang } from "./language";
import { translateForReaders } from "./translation";

export async function sendMessage(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await requireMember();
  const body = String(fd.get("body") || "").trim();
  if (!body) return { ok: false, errors: { body: "validation.required" } };
  if (body.length > 4000) return { ok: false, errors: { body: "validation.tooLong" } };
  // Shared with replyToCustomer: every staff message costs a translation.
  if (rateLimited(`smsg:${m.user.id}`, 60, 3600_000)) return { ok: false, message: "bookings.tooMany" };

  let threadUserId: string;
  if (m.isAdmin) {
    const target = await db.user.findFirst({ where: { id: String(fd.get("threadUserId") || ""), companyId: m.companyId } });
    if (!target || isAdminRole(target.role)) return { ok: false, message: "common.notFound" };
    threadUserId = target.id;
  } else {
    threadUserId = m.user.id; // workers can only write in their own thread
  }
  let appointmentId: string | null = String(fd.get("appointmentId") || "") || null;
  if (appointmentId) {
    try {
      await assertJobAccess(m, appointmentId);
    } catch {
      appointmentId = null;
    }
  }
  const msg = await db.message.create({ data: { companyId: m.companyId, threadUserId, senderId: m.user.id, fromAdmin: m.isAdmin, body, lang: messageLang(body), appointmentId } });
  translateForReaders("staff", msg.id);
  revalidatePath("/messages");
  revalidatePath(`/messages/${threadUserId}`);
  revalidatePath("/work/messages");
  return { ok: true };
}
