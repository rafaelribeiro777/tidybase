import { db } from "@/lib/db";
import { getActiveMember } from "@/lib/context";
import { getCustomer } from "@/features/portal/customer-auth";
import { forbidden, photoResponse } from "@/features/portal/portal-files";

// Message attachments: the customer of the conversation, its supervisor, or Owners/Managers.
export async function GET(_: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params;
  const msg = await db.customerMessage.findUnique({ where: { id: messageId }, include: { conversation: { select: { companyId: true, customerId: true, supervisorId: true } } } });
  if (!msg?.attachmentKey) return new Response("Not found", { status: 404 });
  const conv = msg.conversation;
  const c = await getCustomer();
  if (c && c.verified && c.customerId === conv.customerId && c.companyId === conv.companyId) return photoResponse(msg.attachmentKey);
  const m = await getActiveMember();
  if (m && m.companyId === conv.companyId && (m.isAdmin || (m.group === "SUPERVISOR" && m.cleanerId && m.cleanerId === conv.supervisorId))) return photoResponse(msg.attachmentKey);
  return forbidden();
}
