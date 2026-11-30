import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { geocodingAvailable } from "@/features/customers/geocode";
import { PageHeader } from "@/components/ui";
import { CustomerForm } from "../../customer-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("customers.edit") };
}

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const customer = await db.customer.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!customer) notFound();
  const serviceTypes = await db.serviceType.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={ctx.t("customers.edit")} back={{ href: `/customers/${id}`, label: customer.name }} />
      <CustomerForm initial={customer} serviceTypes={serviceTypes} geocoding={geocodingAvailable()} defaultLocale={ctx.company.defaultLocale} />
    </div>
  );
}
