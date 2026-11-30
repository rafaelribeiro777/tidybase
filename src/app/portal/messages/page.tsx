import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { resolveSupervisor } from "@/features/portal/portal-data";
import { sendCustomerMessage } from "@/features/messaging/conversation-actions";
import { localizeMessages } from "@/features/messaging/translation";
import { Card, Notice } from "@/components/ui";
import { CustomerChat } from "@/features/messaging/customer-chat";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.messages") };
}

export default async function MyMessagesPage() {
  const c = await requireCustomer();
  const { t } = c;
  if (!c.verified) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.messages")}</h1>
        <Notice tone="warn">{t("portal.pending.messages", { company: c.company.name })}</Notice>
      </div>
    );
  }
  const supervisor = await resolveSupervisor(c.companyId, c.customerId, c.today);
  const conv = await db.customerConversation.findFirst({ where: { companyId: c.companyId, customerId: c.customerId, supervisorId: supervisor?.id ?? null } });
  // The newest 300 messages, shown oldest first.
  const rows = conv
    ? (
        await db.customerMessage.findMany({
          where: { conversationId: conv.id },
          orderBy: { createdAt: "desc" },
          take: 300,
          select: { id: true, sender: true, senderName: true, body: true, lang: true, translations: true, attachmentKey: true, createdAt: true, readByStaffAt: true },
        })
      ).reverse()
    : [];
  // Staff replies in the customer's language (the customer's own messages stay as written).
  const messages = localizeMessages("customer", rows, c.locale, (m) => m.sender === "CUSTOMER");
  if (conv) await db.customerMessage.updateMany({ where: { conversationId: conv.id, sender: { not: "CUSTOMER" }, readByCustomerAt: null }, data: { readByCustomerAt: new Date() } });
  const name = supervisor ? supervisor.name.split(" ")[0] : t("portal.messages.office", { company: c.company.name });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.messages")}</h1>
        <p className="mt-1 text-sm text-gray-500">{supervisor ? t("portal.messages.withSupervisor", { name }) : t("portal.messages.withOffice", { company: c.company.name })}</p>
      </div>
      <Card padded={false}>
        <CustomerChat
          viewer="customer"
          action={sendCustomerMessage}
          canStart
          allowAttachments={c.company.customerAttachments}
          counterpartLabel={name}
          messages={messages.map((m) => ({ id: m.id, sender: m.sender, senderName: m.senderName, body: m.body, translation: m.translation, hasAttachment: !!m.attachmentKey, createdAt: m.createdAt, read: !!m.readByStaffAt }))}
        />
      </Card>
      <p className="text-xs text-gray-500">{t("portal.messages.privacy")}</p>
    </div>
  );
}
