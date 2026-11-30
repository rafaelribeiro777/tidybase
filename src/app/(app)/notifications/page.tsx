import Link from "next/link";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { renderNotification } from "@/features/messaging/notify";
import { Card, EmptyState, PageHeader, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("notif.nav") };
}

// Notifications for the administrative team (shared by all Owners and Managers).
export default async function AdminNotificationsPage() {
  const ctx = await requireCtx();
  const { t, fmt } = ctx;
  const list = await db.notification.findMany({ where: { companyId: ctx.companyId, audience: "ADMIN" }, orderBy: { createdAt: "desc" }, take: 100 });
  await db.notification.updateMany({ where: { companyId: ctx.companyId, audience: "ADMIN", readAt: null }, data: { readAt: new Date() } });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("notif.nav")} subtitle={t("notif.subtitle")} />
      <Card padded={false}>
        {list.length === 0 ? (
          <EmptyState icon={Bell} title={t("notif.empty")} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {list.map((n) => {
              const r = renderNotification(t, fmt, "admin", n.kind, n.params);
              return (
                <li key={n.id}>
                  <Link href={n.link ?? "/dashboard"} className={cn("flex items-start gap-3 px-5 py-3.5 hover:bg-gray-50", !n.readAt && "bg-brand-50/40")}>
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand-600")} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900">{r.title}</span>
                      <span className="block text-sm text-gray-600">{r.body}</span>
                    </span>
                    <span className="shrink-0 text-xs text-gray-500">{fmt.dateTime(n.createdAt)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
