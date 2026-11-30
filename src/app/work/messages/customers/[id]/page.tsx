import { notFound, redirect } from "next/navigation";
import { requireWorker } from "@/lib/context";
import { openStaffConversation } from "@/features/messaging/customer-conversations";
import { replyToCustomer } from "@/features/messaging/conversation-actions";
import { Card, PageHeader } from "@/components/ui";
import { CustomerChat } from "@/features/messaging/customer-chat";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("convo.customersTab") };
}

// A supervisor can open (and reply in) only conversations a customer started with them.
export default async function SupervisorCustomerConversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireWorker();
  if (m.group !== "SUPERVISOR") redirect("/work/messages");
  const conv = await openStaffConversation(m, id);
  if (!conv) notFound();
  return (
    <div className="space-y-4">
      <PageHeader back={{ href: "/work/messages?tab=customers", label: m.t("convo.customersTab") }} title={conv.customerName} subtitle={m.t("convo.startedByCustomer")} />
      <Card padded={false}>
        <CustomerChat
          viewer="staff"
          action={replyToCustomer}
          fields={{ conversationId: conv.id }}
          counterpartLabel={conv.customerName}
          messages={conv.messages.map((x) => ({ id: x.id, sender: x.sender, senderName: x.senderName, body: x.body, translation: x.translation, hasAttachment: x.hasAttachment, createdAt: x.createdAt, read: !!x.readByCustomerAt }))}
        />
      </Card>
      <p className="text-xs text-gray-500">{m.t("convo.privacyStaff")}</p>
    </div>
  );
}
