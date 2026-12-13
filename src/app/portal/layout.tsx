import { requireCustomer } from "@/features/portal/customer-auth";
import { MESSAGES } from "@/lib/i18n/config";
import { customerUnread } from "@/features/portal/portal-data";
import { Providers } from "@/components/providers";
import { PortalShell } from "./portal-shell";

// Customer portal. A separate experience from the business (/dashboard) and worker (/work)
// interfaces: requireCustomer() accepts only a customer session, never a staff session.
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const c = await requireCustomer();
  const unread = await customerUnread(c);
  return (
    <Providers locale={c.locale} messages={MESSAGES[c.locale]} currency={c.company.currency} timeZone={c.company.timezone}>
      <PortalShell
        companyName={c.company.name}
        logoUrl={c.company.logoPath ? `/api/files/${c.company.logoPath}` : null}
        customerName={c.account.name}
        photoUrl={c.account.photoKey ? `/api/portal/avatar/${c.account.id}` : null}
        unread={unread}
        pending={!c.verified}
        isDemo={c.company.isDemo}
      >
        {children}
      </PortalShell>
    </Providers>
  );
}
