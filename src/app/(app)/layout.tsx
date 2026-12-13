import { redirect } from "next/navigation";
import { requireCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { MESSAGES } from "@/lib/i18n/config";
import { unreadCount } from "@/features/messaging/messages";
import { staffCustomerUnread } from "@/features/messaging/customer-conversations";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";

// Administrative interface. requireCtx() admits the ADMIN group only (Owner and Manager get the
// identical interface); Supervisors and Employees are redirected to /work.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  if (!ctx.company.onboarded) redirect("/onboarding");
  const [pendingBookings, unread, customerUnread, newRequests, notifications] = await Promise.all([
    db.bookingRequest.count({ where: { companyId: ctx.companyId, status: "PENDING" } }),
    unreadCount(ctx),
    staffCustomerUnread(ctx),
    db.quoteRequest.count({ where: { companyId: ctx.companyId, status: "NEW" } }),
    db.notification.count({ where: { companyId: ctx.companyId, audience: "ADMIN", readAt: null } }),
  ]);
  return (
    <Providers locale={ctx.locale} messages={MESSAGES[ctx.locale]} currency={ctx.company.currency} timeZone={ctx.company.timezone}>
      <AppShell
        companyName={ctx.company.name}
        userName={ctx.user.name}
        roleLabel={ctx.t(`roles.${ctx.role}`)}
        isDemo={ctx.company.isDemo}
        logoUrl={ctx.company.logoPath ? `/api/files/${ctx.company.logoPath}` : null}
        badges={{ quotes: pendingBookings, messages: unread + customerUnread, requests: newRequests, notifications }}
      >
        {children}
      </AppShell>
    </Providers>
  );
}
