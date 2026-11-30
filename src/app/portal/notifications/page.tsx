import Link from "next/link";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { renderNotification } from "@/features/messaging/notify";
import { EmptyState, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.notifications") };
}

export default async function MyNotificationsPage() {
  const c = await requireCustomer();
  const { t, fmt } = c;
  const list = await db.notification.findMany({ where: { companyId: c.companyId, audience: "CUSTOMER", customerId: c.customerId }, orderBy: { createdAt: "desc" }, take: 60 });
  // Seen now (the list below still highlights what was new).
  await db.notification.updateMany({ where: { companyId: c.companyId, audience: "CUSTOMER", customerId: c.customerId, readAt: null }, data: { readAt: new Date() } });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.notifications")}</h1>
      {list.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white">
          <EmptyState icon={Bell} title={t("portal.notifications.empty")} />
        </div>
      ) : (
        <ul className="space-y-2">
          {list.map((n) => {
            const r = renderNotification(t, fmt, "customer", n.kind, n.params);
            return (
              <li key={n.id}>
                <Link href={n.link ?? "/portal"} className={cn("block rounded-2xl border bg-white p-4 shadow-soft hover:border-brand-500", n.readAt ? "border-gray-200" : "border-brand-300 bg-brand-50/40")}>
                  <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                    {r.title}
                  </p>
                  <p className="mt-0.5 text-sm text-gray-600">{r.body}</p>
                  <p className="mt-1 text-xs text-gray-400">{fmt.dateTime(n.createdAt)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
