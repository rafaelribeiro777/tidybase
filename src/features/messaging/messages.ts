import { db } from "@/lib/db";
import type { Member } from "@/lib/context";
import { localizeMessages } from "./translation";

/** Unread messages for the navigation badge. */
export async function unreadCount(m: Member) {
  if (m.isAdmin) return db.message.count({ where: { companyId: m.companyId, fromAdmin: false, readAt: null } });
  return db.message.count({ where: { companyId: m.companyId, threadUserId: m.user.id, fromAdmin: true, readAt: null } });
}

/** Loads a thread the member may read and marks the other side's messages as read. */
export async function openThread(m: Member, threadUserId: string) {
  if (!m.isAdmin && threadUserId !== m.user.id) return null;
  const owner = await db.user.findFirst({ where: { id: threadUserId, companyId: m.companyId }, select: { id: true, name: true, role: true, cleanerId: true } });
  if (!owner) return null;
  await db.message.updateMany({ where: { companyId: m.companyId, threadUserId, fromAdmin: !m.isAdmin, readAt: null }, data: { readAt: new Date() } });
  // The newest 300 messages, shown oldest first.
  const messages = (
    await db.message.findMany({
      where: { companyId: m.companyId, threadUserId },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, body: true, lang: true, translations: true, fromAdmin: true, createdAt: true, appointmentId: true, senderId: true, sender: { select: { name: true } } },
    })
  ).reverse();
  // Shown in the reader's language (the reader's own messages stay as written).
  const localized = localizeMessages("staff", messages, m.locale, (x) => x.senderId === m.user.id);
  return {
    owner,
    messages: localized.map((x) => ({
      id: x.id,
      body: x.body,
      translation: x.translation,
      fromAdmin: x.fromAdmin,
      createdAt: x.createdAt,
      appointmentId: x.appointmentId,
      // Workers see management as one team; admins see who wrote each message.
      senderName: m.isAdmin ? (x.sender?.name ?? "—") : x.fromAdmin ? null : (x.sender?.name ?? null),
    })),
  };
}
