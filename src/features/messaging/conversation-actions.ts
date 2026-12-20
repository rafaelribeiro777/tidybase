"use server";

// Customer ↔ supervisor messaging.
//
// RULE: the customer always sends the first message. sendCustomerMessage (customer side) is the
// ONLY code path that creates a CustomerConversation. Staff can only reply inside an existing
// conversation, and a supervisor only in a conversation the customer opened with THEM.
// There is no staff action to create a conversation or message a customer first.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/context";
import { customerOrThrow } from "@/features/portal/customer-auth";
import { deleteFile, savePhoto } from "@/lib/storage";
import { rateLimited } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/validation";
import { resolveSupervisor } from "@/features/portal/portal-data";
import { notifyAdmins, notifyCustomer } from "./notify";
import { messageLang } from "./language";
import { translateForReaders } from "./translation";

function readBody(fd: FormData): { body: string; error: string | null } {
  const body = String(fd.get("body") || "").trim();
  return { body, error: body.length > 4000 ? "validation.tooLong" : null };
}

export async function sendCustomerMessage(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  if (!c.verified) return { ok: false, message: "portal.pending.short" };
  const r = readBody(fd);
  if (r.error) return { ok: false, errors: { body: r.error } };
  // Per-account limit (each message stores a file and/or costs a translation). Before any file is saved.
  if (rateLimited(`cmsg:${c.account.id}`, 30, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  let attachmentKey: string | null = null;
  const file = fd.get("attachment");
  if (file instanceof File && file.size > 0) {
    if (!c.company.customerAttachments) return { ok: false, errors: { attachment: "portal.messages.attachmentsOff" } };
    const saved = await savePhoto(c.companyId, file);
    if ("error" in saved) return { ok: false, errors: { attachment: saved.error } };
    attachmentKey = saved.key;
  }
  if (!r.body && !attachmentKey) return { ok: false, errors: { body: "validation.required" } };

  const supervisor = await resolveSupervisor(c.companyId, c.customerId, c.today);
  const supervisorId = supervisor?.id ?? null;
  let conv, isFirst, msg;
  try {
    conv = await db.customerConversation.findFirst({ where: { companyId: c.companyId, customerId: c.customerId, supervisorId } });
    isFirst = !conv;
    if (!conv) conv = await db.customerConversation.create({ data: { companyId: c.companyId, customerId: c.customerId, supervisorId } });
    [msg] = await db.$transaction([
      db.customerMessage.create({ data: { companyId: c.companyId, conversationId: conv.id, sender: "CUSTOMER", body: r.body || "📷", lang: messageLang(r.body), attachmentKey } }),
      db.customerConversation.update({ where: { id: conv.id }, data: { lastMessageAt: new Date() } }),
    ]);
  } catch (e) {
    // The message wasn't saved: don't leave its attachment on disk.
    await deleteFile(attachmentKey);
    throw e;
  }
  translateForReaders("customer", msg.id);
  // The supervisor sees the unread badge in their portal; management gets a notification.
  await notifyAdmins(c.companyId, isFirst ? "customerMessageNew" : "customerMessage", { name: c.account.name, supervisor: supervisor?.name.split(" ")[0] ?? "—" }, `/messages/customers/${conv.id}`);
  revalidatePath("/portal/messages");
  revalidatePath("/messages", "layout");
  revalidatePath("/work", "layout");
  return { ok: true };
}

/** Staff reply. Admins: any existing conversation. Supervisors: only conversations opened with them. */
export async function replyToCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await requireMember();
  const conv = await db.customerConversation.findFirst({
    where: { id: String(fd.get("conversationId") || ""), companyId: m.companyId },
    include: { _count: { select: { messages: { where: { sender: "CUSTOMER" } } } } },
  });
  if (!conv) return { ok: false, message: "common.notFound" };
  const allowed = m.isAdmin || (m.group === "SUPERVISOR" && !!m.cleanerId && conv.supervisorId === m.cleanerId);
  // Defense in depth: never reply into a conversation the customer hasn't written in.
  if (!allowed || conv._count.messages === 0) return { ok: false, message: "messages.cannotInitiate" };
  const r = readBody(fd);
  if (r.error) return { ok: false, errors: { body: r.error } };
  if (!r.body) return { ok: false, errors: { body: "validation.required" } };
  // Shared with sendMessage: every staff message costs a translation.
  if (rateLimited(`smsg:${m.user.id}`, 60, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  const now = new Date();
  const [msg] = await db.$transaction([
    db.customerMessage.create({
      data: { companyId: m.companyId, conversationId: conv.id, sender: m.isAdmin ? "MANAGER" : "SUPERVISOR", userId: m.user.id, senderName: m.user.name.split(" ")[0], body: r.body, lang: messageLang(r.body) },
    }),
    db.customerMessage.updateMany({ where: { conversationId: conv.id, sender: "CUSTOMER", readByStaffAt: null }, data: { readByStaffAt: now } }),
    db.customerConversation.update({ where: { id: conv.id }, data: { lastMessageAt: now } }),
  ]);
  translateForReaders("customer", msg.id);
  await notifyCustomer(m.companyId, conv.customerId, "supervisorReplied", { name: m.user.name.split(" ")[0] }, "/portal/messages");
  revalidatePath("/messages", "layout");
  revalidatePath("/work", "layout");
  revalidatePath("/portal/messages");
  return { ok: true };
}
