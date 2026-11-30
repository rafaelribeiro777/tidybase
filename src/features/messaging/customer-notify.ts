// Customer notifications for schedule changes made by the business (server-only helper).
// Only customers with a verified portal account get in-app notices (plus email when they have one).
import { db } from "@/lib/db";
import { describeRecurrence } from "@/lib/status";
import { createTranslator } from "@/lib/i18n/translate";
import { notifyCustomer } from "./notify";

async function portalCustomer(customerId: string) {
  const a = await db.customerAccount.findUnique({ where: { customerId }, select: { verified: true, active: true, locale: true } });
  return a && a.verified && a.active ? a : null;
}

export async function notifyAppointmentConfirmed(appointmentId: string) {
  const a = await db.appointment.findUnique({ where: { id: appointmentId }, include: { series: true } });
  if (!a) return;
  const acc = await portalCustomer(a.customerId);
  if (!acc) return;
  const t = createTranslator(acc.locale);
  await notifyCustomer(
    a.companyId,
    a.customerId,
    a.series ? "appointmentConfirmedRecurring" : "appointmentConfirmed",
    { visitDate: a.date, visitTime: a.startTime, frequency: a.series ? describeRecurrence(t, a.series) : "" },
    "/portal/schedule",
    { email: true },
  );
}

export async function notifyAppointmentChanged(before: { id: string; customerId: string; companyId: string; date: string; startTime: string }, after: { date: string; startTime: string }) {
  if (before.date === after.date && before.startTime === after.startTime) return;
  if (!(await portalCustomer(before.customerId))) return;
  await notifyCustomer(before.companyId, before.customerId, "appointmentRescheduled", { oldDate: before.date, oldTime: before.startTime, visitDate: after.date, visitTime: after.startTime }, "/portal/schedule", { email: true });
}

export async function notifyInvoiceIssued(invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, select: { companyId: true, customerId: true, number: true, totalCents: true, paidCents: true, dueDate: true } });
  if (!inv || !(await portalCustomer(inv.customerId))) return;
  await notifyCustomer(inv.companyId, inv.customerId, "invoiceIssued", { number: inv.number, amountCents: inv.totalCents - inv.paidCents, dueDate: inv.dueDate }, "/portal/payments");
}

export async function notifyPaymentConfirmed(companyId: string, customerId: string, number: number, amountCents: number) {
  if (!(await portalCustomer(customerId))) return;
  await notifyCustomer(companyId, customerId, "paymentConfirmed", { number, amountCents }, "/portal/payments", { email: true });
}

export async function notifyAppointmentCancelled(a: { customerId: string; companyId: string; date: string; startTime: string }) {
  if (!(await portalCustomer(a.customerId))) return;
  await notifyCustomer(a.companyId, a.customerId, "appointmentCancelled", { visitDate: a.date, visitTime: a.startTime }, "/portal/schedule", { email: true });
}
