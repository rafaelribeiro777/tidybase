import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { Badge, Card, EmptyState, PageHeader, Tabs, cn } from "@/components/ui";
import { CustomerConversationList } from "@/features/messaging/customer-conversation-list";
import { listStaffConversations, staffCustomerUnread } from "@/features/messaging/customer-conversations";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.messages") };
}

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt } = ctx;
  const customerUnread = await staffCustomerUnread(ctx);
  const tabs = (
    <Tabs
      active={tab === "customers" ? "customers" : "team"}
      tabs={[
        { key: "team", href: "/messages", label: t("convo.teamTab") },
        {
          key: "customers",
          href: "/messages?tab=customers",
          label: (
            <span className="flex items-center gap-2">
              {t("convo.customersTab")}
              {customerUnread > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{customerUnread}</span>}
            </span>
          ),
        },
      ]}
    />
  );
  if (tab === "customers") {
    const rows = await listStaffConversations(ctx);
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("nav.messages")} subtitle={t("convo.adminSubtitle")} />
        {tabs}
        <CustomerConversationList rows={rows} hrefPrefix="/messages/customers/" t={t} fmt={fmt} showSupervisor />
      </div>
    );
  }
  // Every Supervisor/Employee with a login has a thread; admins see all of them.
  const [workers, last, unread] = await Promise.all([
    db.user.findMany({
      where: { companyId: ctx.companyId, role: { in: ["SUPERVISOR", "EMPLOYEE"] } },
      select: { id: true, name: true, role: true, active: true, cleaner: { select: { color: true } } },
      orderBy: { name: "asc" },
    }),
    db.message.findMany({
      where: { companyId: ctx.companyId },
      orderBy: { createdAt: "desc" },
      distinct: ["threadUserId"],
      select: { threadUserId: true, body: true, createdAt: true, fromAdmin: true },
    }),
    db.message.groupBy({ by: ["threadUserId"], where: { companyId: ctx.companyId, fromAdmin: false, readAt: null }, _count: { _all: true } }),
  ]);
  const lastBy = new Map(last.map((l) => [l.threadUserId, l]));
  const unreadBy = new Map(unread.map((u) => [u.threadUserId, u._count._all]));
  const rows = workers
    .map((w) => ({ ...w, last: lastBy.get(w.id), unread: unreadBy.get(w.id) ?? 0 }))
    .sort((a, b) => (b.last?.createdAt.getTime() ?? 0) - (a.last?.createdAt.getTime() ?? 0));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("nav.messages")} subtitle={t("messages.subtitle")} />
      {tabs}
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon={MessageSquare} title={t("messages.noThreads")} text={t("messages.noThreadsText")} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/messages/${r.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.cleaner?.color ?? "#9ca3af" }} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("flex items-center gap-2 text-sm", r.unread ? "font-semibold text-gray-900" : "text-gray-900")}>
                      {r.name}
                      <Badge tone={r.role === "SUPERVISOR" ? "blue" : "gray"}>{t(`roles.${r.role}`)}</Badge>
                    </p>
                    <p className="truncate text-sm text-gray-500">{r.last ? `${r.last.fromAdmin ? `${t("messages.you")}: ` : ""}${r.last.body}` : t("messages.startConversation")}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-gray-500">
                    {r.last && fmt.dateTime(r.last.createdAt)}
                    {r.unread > 0 && <span className="mt-1 block rounded-full bg-brand-600 px-2 text-center font-semibold text-white">{r.unread}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
