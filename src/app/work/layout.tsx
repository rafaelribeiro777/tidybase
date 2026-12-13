import { requireWorker } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { unreadCount } from "@/features/messaging/messages";
import { staffCustomerUnread } from "@/features/messaging/customer-conversations";
import { openTrainingCount } from "@/features/training/assignments";
import { Providers } from "@/components/providers";
import { WorkShell } from "./work-shell";

// Supervisor / Employee portal. requireWorker() rejects admins (they use the admin interface)
// and anyone without a worker profile. Nothing here links to company-wide data.
export default async function WorkLayout({ children }: { children: React.ReactNode }) {
  const m = await requireWorker();
  const unread = (await unreadCount(m)) + (await staffCustomerUnread(m));
  const training = await openTrainingCount(m.cleanerId);
  return (
    <Providers locale={m.locale} messages={MESSAGES[m.locale]} currency={m.company.currency} timeZone={m.company.timezone}>
      <WorkShell companyName={m.company.name} userName={m.user.name} roleLabel={m.t(`roles.${m.role}`)} unread={unread} training={training} isDemo={m.company.isDemo}>
        {children}
      </WorkShell>
    </Providers>
  );
}
