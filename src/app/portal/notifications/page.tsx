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
        <div className="rounded-2xl border border-gray-200/80 bg-white shadow-soft">
          <EmptyState icon={Bell} title={t("portal.notifications.empty")} />
        </div>
      ) : (
        <ul className="space-y-2.5">
          {list.map((n) => {
            const r = renderNotification(t, fmt, "customer", n.kind, n.params);
            return (
              <li key={n.id}>
                <Link
                  href={n.link ?? "/portal"}
                  className={cn(
                    "flex gap-3.5 rounded-2xl border p-4 shadow-soft transition-[border-color,box-shadow] hover:border-brand-300 hover:shadow-lift",
                    n.readAt ? "border-gray-200/80 bg-white" : "border-brand-200 bg-brand-50/50",
                  )}
                >
                  <span className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset", n.readAt ? "bg-gray-50 ring-gray-100" : "bg-white ring-brand-100")}>
                    <Bell className={cn("h-[1.125rem] w-[1.125rem]", n.readAt ? "text-gray-400" : "text-brand-600")} aria-hidden />
                    {!n.readAt && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-gray-900">{r.title}</span>
                    <span className="mt-0.5 block text-sm text-gray-600">{r.body}</span>
                    <span className="mt-1.5 block text-xs text-gray-500">{fmt.dateTime(n.createdAt)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
