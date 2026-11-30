import { requireWorker } from "@/lib/context";
import { openThread } from "@/features/messaging/messages";
import { jobScope } from "@/features/jobs/job-access";
import { listStaffConversations, staffCustomerUnread } from "@/features/messaging/customer-conversations";
import { db } from "@/lib/db";
import { Notice, PageHeader, Tabs } from "@/components/ui";
import { MessageThread } from "@/features/messaging/message-thread";
import { CustomerConversationList } from "@/features/messaging/customer-conversation-list";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.messages") };
}

export default async function WorkMessagesPage({ searchParams }: { searchParams: Promise<{ job?: string; tab?: string }> }) {
  const { job, tab } = await searchParams;
  const m = await requireWorker();
  const isSupervisor = m.group === "SUPERVISOR";
  const customerUnread = isSupervisor ? await staffCustomerUnread(m) : 0;
  // Supervisors also see conversations their customers started (customers always write first).
  const tabs = isSupervisor ? (
    <Tabs
      active={tab === "customers" ? "customers" : "team"}
      tabs={[
        { key: "team", href: "/work/messages", label: m.t("convo.managementTab") },
        {
          key: "customers",
          href: "/work/messages?tab=customers",
          label: (
            <span className="flex items-center gap-2">
              {m.t("convo.customersTab")}
              {customerUnread > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{customerUnread}</span>}
            </span>
          ),
        },
      ]}
    />
  ) : null;

  if (isSupervisor && tab === "customers") {
    const rows = await listStaffConversations(m);
    return (
      <div className="space-y-4">
        <PageHeader title={m.t("work.nav.messages")} subtitle={m.t("convo.supervisorSubtitle")} />
        {tabs}
        <CustomerConversationList rows={rows} hrefPrefix="/work/messages/customers/" t={m.t} fmt={m.fmt} />
      </div>
    );
  }

  const thread = await openThread(m, m.user.id); // workers only ever open their own thread
  // Only jobs assigned to this worker can be referenced (jobScope), described by service and date.
  const linked = job
    ? await db.appointment.findFirst({ where: { id: job, ...jobScope(m) }, select: { id: true, date: true, serviceType: { select: { name: true } } } })
    : null;
  const jobId = linked?.id;
  return (
    <div className="space-y-4">
      <PageHeader title={m.t("work.nav.messages")} subtitle={m.t("work.messagesSubtitle")} />
      {tabs}
      {linked && (
        <Notice>
          {m.t("work.writingAboutJob", { service: linked.serviceType?.name ?? m.t("invoices.cleaningService"), date: m.fmt.date(linked.date) })}
        </Notice>
      )}
      <MessageThread messages={thread?.messages ?? []} viewerIsAdmin={false} appointmentId={jobId} jobHrefPrefix="/work/jobs/" />
    </div>
  );
}
