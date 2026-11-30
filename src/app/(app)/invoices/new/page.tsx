import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { loadInvoiceCustomers } from "@/features/billing/invoice-loaders";
import { PageHeader } from "@/components/ui";
import { InvoiceForm, type InvoiceInitial } from "../invoice-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("invoices.create") };
}

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const customers = await loadInvoiceCustomers(ctx);
  const initial: InvoiceInitial = {
    customerId: sp.customerId,
    issueDate: ctx.today,
    dueDate: addDays(ctx.today, ctx.company.paymentTerms),
    taxRatePct: ctx.company.taxRatePct,
  };
  if (sp.appointmentId) {
    const a = await db.appointment.findFirst({ where: { id: sp.appointmentId, companyId: ctx.companyId } });
    if (a) {
      initial.customerId = a.customerId;
      initial.appointmentId = a.id;
      const label = customers.find((c) => c.id === a.customerId)?.appointments.find((x) => x.id === a.id)?.label;
      initial.items = [{ description: label ?? ctx.t("invoices.cleaningService"), quantity: 1, unitPriceCents: a.priceCents }];
    }
  }
  return (
    <div>
      <PageHeader title={ctx.t("invoices.create")} back={{ href: "/invoices", label: ctx.t("nav.invoices") }} />
      <InvoiceForm customers={customers} initial={initial} />
    </div>
  );
}
