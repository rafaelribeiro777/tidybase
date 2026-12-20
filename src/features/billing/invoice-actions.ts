"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { sendEmail, emailResult, emailStatusMessage } from "@/lib/email";
import { makeFormatters } from "@/lib/format";
import { invoiceTotals, sumItems } from "@/features/sales/pricing";
import { fail, parseForm, zDate, zFloatOpt, zMoneyOpt, zMoneyReq, zOpt, type ActionResult } from "@/lib/validation";
import { parseItems } from "@/features/documents/line-items";
import { emailText, invoicePdf } from "@/features/documents/documents";
import { withToast } from "@/lib/action-helpers";
import { notifyInvoiceIssued, notifyPaymentConfirmed } from "@/features/messaging/customer-notify";
import { audit } from "@/features/messaging/notify";

/** Every invoice change shows on its page, the invoice list (status, stat cards) and the dashboard money cards. */
function refresh(id?: string) {
  if (id) revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

const invoiceSchema = z.object({
  customerId: z.string().min(1, "validation.required"),
  appointmentId: zOpt(50),
  issueDate: zDate,
  dueDate: zDate,
  discountCents: zMoneyOpt,
  taxRatePct: zFloatOpt(0, 100),
  notes: zOpt(3000),
});

export async function saveInvoice(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(invoiceSchema, { ...raw, discountCents: raw.discount });
  const items = parseItems(fd.get("items"));
  const errors: Record<string, string> = { ...(p.success ? {} : p.errors), ...(items.ok ? {} : { items: items.error }) };
  if (errors.discountCents) errors.discount = errors.discountCents;
  if (p.success && p.data.dueDate < p.data.issueDate) errors.dueDate = "validation.dueBeforeIssue";
  if (!p.success || !items.ok || Object.keys(errors).length) return fail(errors);

  const customer = await db.customer.findFirst({ where: { id: p.data.customerId, companyId: ctx.companyId } });
  if (!customer) return fail({ customerId: "validation.required" });
  let appointmentId: string | null = null;
  if (p.data.appointmentId) {
    // A visit is billed on one invoice only (this one, when editing).
    const appt = await db.appointment.findFirst({
      where: { id: p.data.appointmentId, companyId: ctx.companyId, customerId: customer.id, invoices: { none: id ? { id: { not: id } } : {} } },
    });
    appointmentId = appt?.id ?? null;
  }
  // Negative lines are allowed (e.g. a credit), but the invoice as a whole can't be worth less than zero.
  if (sumItems(items.items) < 0) return fail({ items: "validation.positive" });
  const tot = invoiceTotals(items.items, p.data.discountCents ?? 0, p.data.taxRatePct ?? 0);
  const data = {
    customerId: customer.id,
    appointmentId,
    issueDate: p.data.issueDate,
    dueDate: p.data.dueDate,
    notes: p.data.notes ?? null,
    taxRatePct: p.data.taxRatePct ?? 0,
    subtotalCents: tot.subtotal,
    discountCents: tot.discount,
    taxCents: tot.tax,
    totalCents: tot.total,
  };
  const itemRows = items.items.map((it, i) => ({ description: it.description, quantity: it.quantity, unitPriceCents: it.unitPriceCents, sortOrder: i }));

  if (id) {
    const inv = await db.invoice.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!inv) return { ok: false, message: "common.notFound" };
    if (inv.status === "PAID" || inv.status === "CANCELLED") return { ok: false, message: "invoices.locked" };
    if (tot.total < inv.paidCents) return fail({ items: "invoices.totalBelowPaid" });
    // Money already paid, or a customer's payment waiting for review, belongs to this invoice's customer:
    // the invoice can't be moved to someone else.
    const customerChanged = customer.id !== inv.customerId;
    if (customerChanged) {
      const pending = await db.paymentSubmission.count({ where: { invoiceId: id, companyId: ctx.companyId, status: "PENDING" } });
      if (inv.paidCents > 0 || pending > 0) return fail({ customerId: "invoices.locked" });
    }
    // The conditions are re-checked in the write itself, so a payment or cancellation recorded a moment
    // ago is never overruled. It also locks the invoice until its items are replaced.
    const saved = await db.$transaction(async (tx) => {
      const res = await tx.invoice.updateMany({
        where: {
          id,
          companyId: ctx.companyId,
          status: { notIn: ["PAID", "CANCELLED"] },
          paidCents: customerChanged ? 0 : { lte: tot.total },
          ...(customerChanged ? { paymentSubmissions: { none: { status: "PENDING" } } } : {}),
        },
        data,
      });
      if (!res.count) return false;
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoiceItem.createMany({ data: itemRows.map((r) => ({ ...r, invoiceId: id })) });
      return true;
    });
    if (!saved) return { ok: false, message: "invoices.changedMeanwhile" };
    refresh(id);
    redirect(withToast(`/invoices/${id}`, "invoices.saved"));
  }

  const inv = await db.$transaction(async (tx) => {
    const company = await tx.company.update({ where: { id: ctx.companyId }, data: { nextInvoiceNumber: { increment: 1 } } });
    return tx.invoice.create({
      data: { ...data, companyId: ctx.companyId, number: company.nextInvoiceNumber - 1, items: { create: itemRows } },
    });
  });
  refresh();
  redirect(withToast(`/invoices/${inv.id}`, "invoices.created"));
}

export async function sendInvoice(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const doc = await invoicePdf(ctx.companyId, id);
  if (!doc) return { ok: false, message: "common.notFound" };
  const inv = doc.invoice;
  if (inv.status === "CANCELLED") return { ok: false, message: "invoices.locked" };
  if (!inv.customer.email) return { ok: false, message: "email.noCustomerEmail" };
  const fmt = makeFormatters(inv.customer.locale, inv.company.currency, inv.company.timezone);
  const mail = emailText("invoice", inv.customer.locale, inv.company, {
    name: inv.customer.name,
    number: inv.number,
    total: fmt.money(inv.totalCents - inv.paidCents),
    date: fmt.date(inv.dueDate),
    instructions: inv.company.paymentInstructions ?? "",
  });
  const status = await sendEmail({
    companyId: ctx.companyId,
    to: inv.customer.email,
    ...mail,
    replyTo: inv.company.email,
    fromName: inv.company.name,
    attachments: [{ filename: doc.filename, content: doc.bytes, contentType: "application/pdf" }],
    relatedType: "invoice",
    relatedId: inv.id,
  });
  if (status === "SENT" && inv.status === "DRAFT") {
    await db.invoice.update({ where: { id }, data: { status: "SENT", sentAt: new Date() } });
    await notifyInvoiceIssued(id);
  }
  refresh(id);
  return emailResult(status);
}

/** For invoices delivered outside the app (printed, texted…). */
export async function markInvoiceSent(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const res = await db.invoice.updateMany({ where: { id, companyId: ctx.companyId, status: "DRAFT" }, data: { status: "SENT", sentAt: new Date() } });
  if (!res.count) return { ok: false, message: "common.notFound" };
  await notifyInvoiceIssued(id);
  refresh(id);
  return { ok: true, message: "invoices.markedSent" };
}

const paymentSchema = z.object({
  amountCents: zMoneyReq,
  date: zDate,
  method: z.enum(["CASH", "CHECK", "CARD", "BANK_TRANSFER", "ZELLE", "VENMO", "OTHER"], { errorMap: () => ({ message: "validation.required" }) }),
  note: zOpt(500),
});

/** Records a payment the owner received outside the app (this is not an online charge). */
export async function recordPayment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("invoiceId") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(paymentSchema, { ...raw, amountCents: raw.amount });
  if (!p.success) return fail({ ...p.errors, ...(p.errors.amountCents ? { amount: p.errors.amountCents } : {}) });
  const inv = await db.invoice.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!inv) return { ok: false, message: "common.notFound" };
  if (inv.status === "CANCELLED") return { ok: false, message: "invoices.locked" };
  const balance = inv.totalCents - inv.paidCents;
  if (p.data.amountCents <= 0) return fail({ amount: "validation.positive" });
  if (p.data.amountCents > balance) return fail({ amount: "invoices.overpayment" });
  // Atomic: paidCents is incremented (never written from the read above) and the balance is re-checked
  // on the row as it is after the increment, so two payments at once can't overwrite or overpay.
  let full: boolean;
  try {
    full = await db.$transaction(async (tx) => {
      const cur = await tx.invoice.update({ where: { id }, data: { paidCents: { increment: p.data.amountCents } } });
      if (cur.status === "CANCELLED") throw new PaymentRefused("invoices.locked");
      if (cur.paidCents > cur.totalCents) throw new PaymentRefused("invoices.overpayment");
      const paidInFull = cur.paidCents >= cur.totalCents;
      await tx.invoice.update({
        where: { id },
        data: {
          status: paidInFull ? "PAID" : cur.status === "DRAFT" ? "SENT" : cur.status,
          paidAt: paidInFull ? p.data.date : null,
          sentAt: cur.sentAt ?? new Date(),
        },
      });
      await tx.payment.create({
        data: { companyId: ctx.companyId, invoiceId: id, amountCents: p.data.amountCents, date: p.data.date, method: p.data.method, note: p.data.note, source: "MANUAL" },
      });
      return paidInFull;
    });
  } catch (e) {
    if (e instanceof PaymentRefused) return e.key === "invoices.locked" ? { ok: false, message: e.key } : fail({ amount: e.key });
    throw e;
  }
  await notifyPaymentConfirmed(ctx.companyId, inv.customerId, inv.number, p.data.amountCents);
  refresh(id);
  return { ok: true, message: full ? "invoices.paidInFull" : "invoices.paymentRecorded" };
}

/** Thrown inside a payment transaction to roll it back; `key` is the i18n message. */
class PaymentRefused extends Error {
  constructor(readonly key: string) {
    super(key);
  }
}

export async function deletePayment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const pay = await db.payment.findFirst({ where: { id, companyId: ctx.companyId }, include: { invoice: true } });
  if (!pay) return { ok: false, message: "common.notFound" };
  await db.$transaction([
    db.payment.delete({ where: { id } }),
    // A customer's portal payment that this payment confirmed goes back to the review queue.
    db.paymentSubmission.updateMany({
      where: { companyId: ctx.companyId, paymentId: id },
      data: { status: "PENDING", paymentId: null, reviewedAt: null, reviewedByName: null },
    }),
    db.invoice.update({
      where: { id: pay.invoiceId },
      // Atomic decrement, like recordPayment's increment (never an absolute value from an earlier read).
      data: { paidCents: { decrement: pay.amountCents }, status: pay.invoice.status === "PAID" ? "SENT" : pay.invoice.status, paidAt: null },
    }),
  ]);
  await audit(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, "payment.deleted", { type: "invoice", id: pay.invoiceId }, { paymentId: id, amountCents: pay.amountCents, method: pay.method, date: pay.date });
  refresh(pay.invoiceId);
  revalidatePath("/portal", "layout");
  return { ok: true, message: "invoices.paymentRemoved" };
}

export async function cancelInvoice(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const inv = await db.invoice.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!inv) return { ok: false, message: "common.notFound" };
  if (inv.paidCents > 0) return { ok: false, message: "invoices.hasPayments" };
  // Re-checked in the write: a payment recorded at the same moment wins.
  const res = await db.invoice.updateMany({ where: { id, companyId: ctx.companyId, paidCents: 0 }, data: { status: "CANCELLED" } });
  if (!res.count) return { ok: false, message: "invoices.hasPayments" };
  refresh(id);
  return { ok: true, message: "invoices.cancelled" };
}

export async function deleteInvoice(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const res = await db.invoice.deleteMany({ where: { id, companyId: ctx.companyId, status: "DRAFT", paidCents: 0 } });
  if (!res.count) return { ok: false, message: "invoices.cannotDelete" };
  refresh();
  redirect(withToast("/invoices", "invoices.deleted"));
}

