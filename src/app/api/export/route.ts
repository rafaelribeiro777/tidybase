import { getCtx } from "@/lib/context";
import { db } from "@/lib/db";

function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
    // Neutralize spreadsheet formula injection: a formula trigger after optional leading spaces, or a leading tab/CR.
    const safe = /^\s*[=+\-@]|^[\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

/** Data export: ?format=json (full backup of this company's records) or ?format=csv&entity=customers|appointments|invoices|payments */
export async function GET(req: Request) {
  const ctx = await getCtx();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "json";
  const where = { companyId: ctx.companyId };
  const stamp = ctx.today;

  if (format === "csv") {
    const entity = url.searchParams.get("entity") ?? "customers";
    let rows: Record<string, unknown>[] = [];
    if (entity === "customers") {
      const list = await db.customer.findMany({ where, include: { properties: true } });
      rows = list.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        language: c.locale,
        address: c.properties[0] ? `${c.properties[0].street} ${c.properties[0].unit ?? ""}, ${c.properties[0].city}, ${c.properties[0].state} ${c.properties[0].zip}` : "",
        notes: c.notes,
        archived: c.archived,
        createdAt: c.createdAt,
      }));
    } else if (entity === "appointments") {
      const list = await db.appointment.findMany({ where, include: { customer: true, property: true }, orderBy: { date: "asc" } });
      rows = list.map((a) => ({
        id: a.id,
        date: a.date,
        time: a.startTime,
        durationMin: a.durationMin,
        customer: a.customer.name,
        address: `${a.property.street}, ${a.property.city}, ${a.property.state} ${a.property.zip}`,
        price: (a.priceCents / 100).toFixed(2),
        status: a.status,
        recurring: !!a.seriesId,
      }));
    } else if (entity === "invoices") {
      const list = await db.invoice.findMany({ where, include: { customer: true }, orderBy: { number: "asc" } });
      rows = list.map((i) => ({
        number: i.number,
        customer: i.customer.name,
        issueDate: i.issueDate,
        dueDate: i.dueDate,
        status: i.status,
        total: (i.totalCents / 100).toFixed(2),
        paid: (i.paidCents / 100).toFixed(2),
      }));
    } else if (entity === "payments") {
      const list = await db.payment.findMany({ where, include: { invoice: { include: { customer: true } } }, orderBy: { date: "asc" } });
      rows = list.map((p) => ({ date: p.date, invoice: p.invoice.number, customer: p.invoice.customer.name, amount: (p.amountCents / 100).toFixed(2), method: p.method, source: p.source }));
    } else return new Response("Unknown entity", { status: 400 });
    return new Response("﻿" + csv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${entity}-${stamp}.csv"`, "Cache-Control": "private, no-store" },
    });
  }

  const [company, customers, properties, serviceTypes, addOns, cleaners, series, appointments, appointmentCleaners, quotes, bookingRequests, invoices, payments, expenses, supplyProducts, shoppingItems] =
    await Promise.all([
      db.company.findUnique({ where: { id: ctx.companyId } }),
      db.customer.findMany({ where }),
      db.property.findMany({ where }),
      db.serviceType.findMany({ where }),
      db.addOn.findMany({ where }),
      db.cleaner.findMany({ where }),
      db.recurringSeries.findMany({ where }),
      db.appointment.findMany({ where }),
      db.appointmentCleaner.findMany({ where: { appointment: where } }),
      db.quote.findMany({ where, include: { items: true } }),
      db.bookingRequest.findMany({ where }),
      db.invoice.findMany({ where, include: { items: true } }),
      db.payment.findMany({ where }),
      db.expense.findMany({ where }),
      db.supplyProduct.findMany({ where }),
      db.shoppingListItem.findMany({ where }),
    ]);
  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), version: 1, company, customers, properties, serviceTypes, addOns, cleaners, series, appointments, appointmentCleaners, quotes, bookingRequests, invoices, payments, expenses, supplyProducts, shoppingItems },
    null,
    2,
  );
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="tidybase-backup-${stamp}.json"`, "Cache-Control": "private, no-store" },
  });
}
