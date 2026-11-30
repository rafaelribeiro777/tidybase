import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCtx } from "@/lib/context";
import { openStaffConversation } from "@/features/messaging/customer-conversations";
import { replyToCustomer } from "@/features/messaging/conversation-actions";
import { Card, PageHeader } from "@/components/ui";
import { CustomerChat } from "@/features/messaging/customer-chat";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("convo.customersTab") };
}

// Owners/Managers have administrative access to every customer-support conversation.
export default async function AdminCustomerConversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t } = ctx;
  const conv = await openStaffConversation(ctx, id);
  if (!conv) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/messages?tab=customers", label: t("convo.customersTab") }}
        title={conv.customerName}
        subtitle={
          <span>
            {t("convo.withSupervisor", { name: conv.supervisorName ?? t("convo.office") })}
            {conv.customerId && (
              <>
                {" · "}
                <Link href={`/customers/${conv.customerId}`} className="text-brand-700 hover:underline">
                  {t("convo.customerProfile")}
                </Link>
              </>
            )}
          </span>
        }
      />
      <Card padded={false}>
        <CustomerChat
          viewer="staff"
          action={replyToCustomer}
          fields={{ conversationId: conv.id }}
          counterpartLabel={conv.customerName}
          messages={conv.messages.map((m) => ({ id: m.id, sender: m.sender, senderName: m.senderName, body: m.body, translation: m.translation, hasAttachment: m.hasAttachment, createdAt: m.createdAt, read: !!m.readByCustomerAt }))}
        />
      </Card>
      <p className="mt-3 text-xs text-gray-500">{t("convo.replyOnly")}</p>
    </div>
  );
}
