import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { geocodingAvailable } from "@/features/customers/geocode";
import { PageHeader } from "@/components/ui";
import { CustomerForm } from "../customer-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("customers.add") };
}

export default async function NewCustomerPage() {
  const ctx = await requireCtx();
  const serviceTypes = await db.serviceType.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={ctx.t("customers.add")} back={{ href: "/customers", label: ctx.t("nav.customers") }} />
      <CustomerForm serviceTypes={serviceTypes} geocoding={geocodingAvailable()} defaultLocale={ctx.company.defaultLocale} />
    </div>
  );
}
