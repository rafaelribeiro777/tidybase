import { requireWorker } from "@/lib/context";
import { PageHeader } from "@/components/ui";
import { WorkAccountForms } from "./account-forms";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.account") };
}

export default async function WorkAccountPage() {
  const m = await requireWorker();
  return (
    <div className="space-y-6">
      <PageHeader title={m.t("work.nav.account")} subtitle={`${m.user.name} · ${m.user.email}`} />
      <WorkAccountForms />
    </div>
  );
}
