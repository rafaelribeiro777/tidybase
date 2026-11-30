// Staff-side reads of customer conversations.
//   ADMIN: every conversation in the company.
//   SUPERVISOR: only conversations customers opened with them (customer first name only — no
//   phone, email or other customer details).
//   EMPLOYEE: none.
import { db } from "@/lib/db";
import type { Member } from "@/lib/context";
import { localizeMessages } from "./translation";

function staffScope(m: Member) {
  if (m.isAdmin) return { companyId: m.companyId };
  if (m.group === "SUPERVISOR" && m.cleanerId) return { companyId: m.companyId, supervisorId: m.cleanerId, messages: { some: { sender: "CUSTOMER" } } };
  return { companyId: m.companyId, id: "__none__" };
}

function displayName(m: Member, name: string) {
  if (m.isAdmin) return name;
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
}

export async function staffCustomerUnread(m: Member) {
  if (!m.isAdmin && m.group !== "SUPERVISOR") return 0;
  return db.customerMessage.count({ where: { companyId: m.companyId, sender: "CUSTOMER", readByStaffAt: null, conversation: staffScope(m) } });
}

export async function listStaffConversations(m: Member) {
  const rows = await db.customerConversation.findMany({
    where: staffScope(m),
    orderBy: { lastMessageAt: "desc" },
    take: 200,
    select: {
      id: true,
      lastMessageAt: true,
      customer: { select: { id: true, name: true } },
      supervisor: { select: { name: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, sender: true } },
      _count: { select: { messages: { where: { sender: "CUSTOMER", readByStaffAt: null } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    lastMessageAt: r.lastMessageAt,
    customerName: displayName(m, r.customer.name),
    customerId: m.isAdmin ? r.customer.id : null,
    supervisorName: r.supervisor?.name ?? null,
    last: r.messages[0] ?? null,
    unread: r._count.messages,
  }));
}

export async function openStaffConversation(m: Member, id: string) {
  const conv = await db.customerConversation.findFirst({
    where: { id, ...staffScope(m) },
    select: {
      id: true,
      customer: { select: { id: true, name: true } },
      supervisor: { select: { name: true } },
      // The newest 500 messages (reversed below so they are shown oldest first).
      messages: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: { id: true, sender: true, senderName: true, userId: true, body: true, lang: true, translations: true, attachmentKey: true, createdAt: true, readByCustomerAt: true },
      },
    },
  });
  if (!conv) return null;
  await db.customerMessage.updateMany({ where: { conversationId: conv.id, sender: "CUSTOMER", readByStaffAt: null }, data: { readByStaffAt: new Date() } });
  // Shown in the staff member's language (their own replies stay as written; rows without a userId,
  // e.g. seeded ones, fall back to the staff first name).
  const firstName = m.user.name.split(" ")[0];
  const messages = localizeMessages("customer", conv.messages.reverse(), m.locale, (x) =>
    x.userId ? x.userId === m.user.id : x.sender !== "CUSTOMER" && x.senderName === firstName,
  );
  return {
    id: conv.id,
    customerName: displayName(m, conv.customer.name),
    customerId: m.isAdmin ? conv.customer.id : null,
    supervisorName: conv.supervisor?.name ?? null,
    messages: messages.map(({ userId: _u, attachmentKey, ...x }) => ({ ...x, hasAttachment: !!attachmentKey })),
  };
}
