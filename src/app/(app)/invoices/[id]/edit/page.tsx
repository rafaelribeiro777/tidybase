import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { loadInvoiceCustomers } from "@/features/billing/invoice-loaders";
import { PageHeader } from "@/components/ui";
import { InvoiceForm } from "../../invoice-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("invoices.edit") };
}

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const inv = await db.invoice.findFirst({ where: { id, companyId: ctx.companyId }, include: { items: { orderBy: { sortOrder: "asc" } } } });
  if (!inv) notFound();
  if (inv.status === "PAID" || inv.status === "CANCELLED") redirect(`/invoices/${id}`);
  const customers = await loadInvoiceCustomers(ctx, inv.appointmentId);
  return (
    <div>
      <PageHeader title={ctx.t("invoices.edit")} back={{ href: `/invoices/${id}`, label: ctx.t("invoices.invoiceNumber", { number: inv.number }) }} />
      <InvoiceForm
        customers={customers}
        initial={{
          id: inv.id,
          customerId: inv.customerId,
          appointmentId: inv.appointmentId,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          discountCents: inv.discountCents,
          taxRatePct: inv.taxRatePct,
          notes: inv.notes,
          items: inv.items,
        }}
      />
    </div>
  );
}
