import { db } from "@/lib/db";
import type { Ctx } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { makeFormatters } from "@/lib/format";
import type { InvoiceCustomer } from "@/app/(app)/invoices/invoice-form";

/**
 * Customers with their completed, not-yet-invoiced jobs (to link an invoice to a job).
 * Line-item labels are written in the customer's language because they appear on the invoice.
 */
export async function loadInvoiceCustomers(ctx: Ctx, includeAppointmentId?: string | null): Promise<InvoiceCustomer[]> {
  const customers = await db.customer.findMany({
    where: { companyId: ctx.companyId, archived: false },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      locale: true,
      appointments: {
        where: { OR: [{ status: "COMPLETED", invoices: { none: {} } }, ...(includeAppointmentId ? [{ id: includeAppointmentId }] : [])] },
        orderBy: { date: "desc" },
        take: 20,
        include: { serviceType: true },
      },
    },
  });
  return customers.map((c) => {
    const t = createTranslator(c.locale);
    const fmt = makeFormatters(c.locale, ctx.company.currency, ctx.company.timezone);
    return {
      id: c.id,
      name: c.name,
      appointments: c.appointments.map((a) => ({
        id: a.id,
        date: a.date,
        label: `${a.serviceType?.name ?? t("invoices.cleaningService")} — ${fmt.date(a.date)}`,
        priceCents: a.priceCents,
      })),
    };
  });
}
