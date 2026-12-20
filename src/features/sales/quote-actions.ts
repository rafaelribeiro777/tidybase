"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { sendEmail, emailResult, emailStatusMessage } from "@/lib/email";
import { sumItems } from "@/features/sales/pricing";
import { fail, parseForm, zDate, zFloatOpt, zIntOpt, zMoneyOpt, zOpt, type ActionResult } from "@/lib/validation";
import { ownedServiceTypeId, resolveCustomerProperty, withToast } from "@/lib/action-helpers";
import { parseItems } from "@/features/documents/line-items";
import { emailText, quotePdf } from "@/features/documents/documents";
import { audit, notifyCustomer } from "@/features/messaging/notify";

const quoteSchema = z.object({
  serviceTypeId: zOpt(50),
  frequency: z.enum(["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"]).default("ONE_TIME"),
  interval: zIntOpt(1, 52),
  intervalUnit: z.enum(["DAY", "WEEK", "MONTH"]).default("WEEK"),
  bedrooms: zIntOpt(0, 50),
  bathrooms: zFloatOpt(0, 50),
  sizeSqft: zIntOpt(0, 100000),
  durationMin: zIntOpt(15, 1440),
  specialRequirements: zOpt(3000),
  notes: zOpt(3000),
  terms: zOpt(5000),
  expiresAt: zDate,
  discountCents: zMoneyOpt,
});

export async function saveQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(quoteSchema, { ...raw, discountCents: raw.discount });
  const items = parseItems(fd.get("items"));
  const existing = id ? await db.quote.findFirst({ where: { id, companyId: ctx.companyId } }) : null;
  if (id && !existing) return { ok: false, message: "common.notFound" };

  let who: Awaited<ReturnType<typeof resolveCustomerProperty>> | null = null;
  if (!existing) who = await resolveCustomerProperty(ctx, fd, { requireProperty: false });
  const errors: Record<string, string> = {
    ...(p.success ? {} : p.errors),
    ...(items.ok ? {} : { items: items.error }),
    ...(who && !who.ok ? who.errors : {}),
  };
  if (errors.discountCents) errors.discount = errors.discountCents;
  if (!p.success || !items.ok || (who && !who.ok)) return fail(errors);

  const subtotal = sumItems(items.items);
  // Negative lines are allowed (e.g. a credit), but the quote as a whole can't be worth less than zero.
  if (subtotal < 0) return fail({ items: "validation.positive" });
  const discount = Math.min(p.data.discountCents ?? 0, Math.max(subtotal, 0));
  const data = {
    serviceTypeId: await ownedServiceTypeId(ctx.companyId, p.data.serviceTypeId),
    frequency: p.data.frequency,
    interval: p.data.frequency === "CUSTOM" ? (p.data.interval ?? 1) : 1,
    intervalUnit: p.data.frequency === "CUSTOM" ? p.data.intervalUnit : "WEEK",
    bedrooms: p.data.bedrooms ?? null,
    bathrooms: p.data.bathrooms ?? null,
    sizeSqft: p.data.sizeSqft ?? null,
    durationMin: p.data.durationMin ?? null,
    specialRequirements: p.data.specialRequirements ?? null,
    notes: p.data.notes ?? null,
    terms: p.data.terms ?? null,
    expiresAt: p.data.expiresAt,
    subtotalCents: subtotal,
    discountCents: discount,
    totalCents: subtotal - discount,
  };
  const itemRows = items.items.map((it, i) => ({ ...it, sortOrder: i }));

  if (existing) {
    if (existing.status === "CONVERTED" || (existing.quoteRequestId && ["APPROVED", "REJECTED"].includes(existing.status))) return { ok: false, message: "qdoc.locked" };
    const propertyId = String(fd.get("propertyId") || "") || null;
    const prop = propertyId ? await db.property.findFirst({ where: { id: propertyId, customerId: existing.customerId, companyId: ctx.companyId } }) : null;
    // A portal quote that changes must be approved (and sent) again: the customer only ever sees
    // the version a manager approved.
    const reapprove = !!existing.quoteRequestId && !!existing.approvedAt;
    await db.$transaction([
      db.quoteItem.deleteMany({ where: { quoteId: existing.id } }),
      db.quote.update({
        where: { id: existing.id },
        data: { ...data, propertyId: prop?.id ?? null, items: { create: itemRows }, ...(reapprove ? { approvedAt: null, approvedByName: null, sentAt: null, status: "DRAFT" } : {}) },
      }),
      ...(reapprove && existing.quoteRequestId ? [db.quoteRequest.update({ where: { id: existing.quoteRequestId }, data: { status: "UNDER_REVIEW" } })] : []),
    ]);
    revalidatePath(`/quotes/${existing.id}`);
    redirect(withToast(`/quotes/${existing.id}`, reapprove ? "qdoc.needsReapproval" : "quotes.saved"));
  }

  const ok = who as Extract<typeof who, { ok: true }>;
  const quote = await db.$transaction(async (tx) => {
    // A "new customer" is created only now, together with the quote.
    const { customerId, propertyId } = await ok.commit(tx);
    const company = await tx.company.update({ where: { id: ctx.companyId }, data: { nextQuoteNumber: { increment: 1 } } });
    return tx.quote.create({
      data: {
        ...data,
        companyId: ctx.companyId,
        customerId,
        propertyId,
        number: company.nextQuoteNumber - 1,
        issueDate: ctx.today,
        items: { create: itemRows },
      },
    });
  });
  redirect(withToast(`/quotes/${quote.id}`, "quotes.created"));
}

export async function setQuoteStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const status = String(fd.get("status") || "");
  if (!["DRAFT", "SENT", "APPROVED", "REJECTED"].includes(status)) return { ok: false, message: "validation.invalid" };
  const q = await db.quote.findFirst({ where: { id, companyId: ctx.companyId }, select: { status: true, quoteRequestId: true, approvedAt: true } });
  if (!q || q.status === "CONVERTED") return { ok: false, message: "common.notFound" };
  // A portal quote reaches the customer only through approveQuote + sendQuoteToPortal / sendQuote. Here
  // the office may only record the customer's decision on a quote that was sent (as on /quotes/[id]).
  const portal = !!q.quoteRequestId;
  if (portal && !q.approvedAt) return { ok: false, message: "qdoc.approveFirst" };
  if (portal && (q.status !== "SENT" || (status !== "APPROVED" && status !== "REJECTED"))) return { ok: false, message: "qdoc.locked" };
  const res = await db.quote.updateMany({ where: { id, companyId: ctx.companyId, status: portal ? "SENT" : { not: "CONVERTED" } }, data: { status } });
  if (!res.count) return { ok: false, message: "common.notFound" };
  // Keep a portal request in step when the decision is recorded by the office (e.g. by phone).
  if (q.quoteRequestId && (status === "APPROVED" || status === "REJECTED")) {
    await db.quoteRequest.update({ where: { id: q.quoteRequestId }, data: { status: status === "APPROVED" ? "ACCEPTED" : "REJECTED" } });
    await db.quote.update({ where: { id }, data: { respondedAt: new Date() } });
    await audit(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, status === "APPROVED" ? "quote.acceptedRecordedByStaff" : "quote.declinedRecordedByStaff", { type: "quote", id });
  }
  revalidatePath(`/quotes/${id}`);
  return { ok: true, message: `quotes.status.${status}` };
}

/** Manager approval — mandatory before a portal quote can be sent to the customer. */
export async function approveQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const q = await db.quote.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId }, include: { _count: { select: { items: true } } } });
  if (!q || q.status !== "DRAFT") return { ok: false, message: "common.notFound" };
  if (!q._count.items || q.totalCents <= 0) return { ok: false, message: "qdoc.emptyQuote" };
  if (q.expiresAt < ctx.today) return { ok: false, message: "qdoc.expiredDate" };
  // Approve exactly the version checked above: a save, send or second approval in between changes
  // updatedAt (or the status), and then nothing is written.
  const res = await db.quote.updateMany({
    where: { id: q.id, companyId: ctx.companyId, status: "DRAFT", updatedAt: q.updatedAt },
    data: { approvedAt: new Date(), approvedByName: ctx.user.name },
  });
  if (!res.count) return { ok: false, message: "qdoc.locked" };
  if (q.quoteRequestId) await db.quoteRequest.update({ where: { id: q.quoteRequestId }, data: { status: "APPROVED" } });
  await audit(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, "quote.approved", { type: "quote", id: q.id }, { totalCents: q.totalCents });
  revalidatePath(`/quotes/${q.id}`);
  revalidatePath("/requests");
  return { ok: true, message: "qdoc.approvedToast" };
}

/** Sends the approved quote to the customer's portal (and emails them a notice). */
export async function sendQuoteToPortal(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const q = await db.quote.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  if (!q || !q.quoteRequestId) return { ok: false, message: "common.notFound" };
  if (!q.approvedAt) return { ok: false, message: "qdoc.approveFirst" };
  if (!["DRAFT", "SENT"].includes(q.status)) return { ok: false, message: "qdoc.locked" };
  if (q.expiresAt < ctx.today) return { ok: false, message: "qdoc.expiredDate" };
  // Send exactly the approved version checked above: if the quote was edited (approval cleared),
  // decided or converted in the meantime, nothing is written and the customer isn't notified.
  const res = await db.quote.updateMany({
    where: { id: q.id, companyId: ctx.companyId, approvedAt: { not: null }, status: { in: ["DRAFT", "SENT"] }, updatedAt: q.updatedAt },
    data: { status: "SENT", sentAt: new Date() },
  });
  if (!res.count) return { ok: false, message: "qdoc.locked" };
  const r = await db.quoteRequest.update({ where: { id: q.quoteRequestId }, data: { status: "SENT" } });
  await notifyCustomer(ctx.companyId, q.customerId, "quoteReady", { number: q.number, totalCents: q.totalCents, expiresDate: q.expiresAt }, `/portal/quotes/${r.id}`, { email: true });
  await audit(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, "quote.sentToPortal", { type: "quote", id: q.id });
  revalidatePath(`/quotes/${q.id}`);
  revalidatePath("/requests");
  revalidatePath("/portal", "layout");
  return { ok: true, message: "qdoc.sentToast" };
}

export async function sendQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const doc = await quotePdf(ctx.companyId, id);
  if (!doc) return { ok: false, message: "common.notFound" };
  const q = doc.quote;
  if (q.quoteRequestId && !q.approvedAt) return { ok: false, message: "qdoc.approveFirst" };
  if (q.status !== "DRAFT" && q.status !== "SENT") return { ok: false, message: "qdoc.locked" };
  if (q.expiresAt < ctx.today) return { ok: false, message: "qdoc.expiredDate" };
  if (q.totalCents <= 0) return { ok: false, message: "qdoc.emptyQuote" };
  if (!q.customer.email) return { ok: false, message: "email.noCustomerEmail" };
  const { makeFormatters } = await import("@/lib/format");
  const fmt = makeFormatters(q.customer.locale, q.company.currency, q.company.timezone);
  const mail = emailText("quote", q.customer.locale, q.company, {
    name: q.customer.name,
    number: q.number,
    total: fmt.money(q.totalCents),
    date: fmt.date(q.expiresAt),
  });
  const status = await sendEmail({
    companyId: ctx.companyId,
    to: q.customer.email,
    ...mail,
    replyTo: q.company.email,
    fromName: q.company.name,
    attachments: [{ filename: doc.filename, content: doc.bytes, contentType: "application/pdf" }],
    relatedType: "quote",
    relatedId: q.id,
  });
  if (status === "SENT" && q.status === "DRAFT") {
    const res = await db.quote.updateMany({ where: { id, companyId: ctx.companyId, status: "DRAFT" }, data: { status: "SENT", sentAt: q.sentAt ?? new Date() } });
    // An emailed portal quote is also open for the customer's decision in their portal.
    if (res.count && q.quoteRequestId) await db.quoteRequest.update({ where: { id: q.quoteRequestId }, data: { status: "SENT" } });
  }
  revalidatePath(`/quotes/${id}`);
  return emailResult(status);
}

export async function deleteQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const q = await db.quote.findFirst({ where: { id, companyId: ctx.companyId }, select: { number: true, status: true, quoteRequestId: true, totalCents: true } });
  if (!q) return { ok: false, message: "common.notFound" };
  if (q.status === "CONVERTED") return { ok: false, message: "quotes.cannotDelete" };
  // A portal quote the customer accepted or declined is the record of their decision: keep it.
  if (q.quoteRequestId && (q.status === "APPROVED" || q.status === "REJECTED")) return { ok: false, message: "qdoc.locked" };
  const res = await db.quote.deleteMany({
    where: {
      id,
      companyId: ctx.companyId,
      status: { not: "CONVERTED" },
      NOT: { quoteRequestId: { not: null }, status: { in: ["APPROVED", "REJECTED"] } },
    },
  });
  if (!res.count) return { ok: false, message: "qdoc.locked" };
  await audit(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, "quote.deleted", { type: "quote", id }, { number: q.number, status: q.status, totalCents: q.totalCents });
  redirect(withToast("/quotes", "quotes.deleted"));
}

export async function duplicateQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const q = await db.quote.findFirst({ where: { id, companyId: ctx.companyId }, include: { items: true } });
  if (!q) return { ok: false, message: "common.notFound" };
  const copy = await db.$transaction(async (tx) => {
    const company = await tx.company.update({ where: { id: ctx.companyId }, data: { nextQuoteNumber: { increment: 1 } } });
    // The copy is a fresh office draft: not linked to the original's appointment or portal request
    // (both are unique), and without its approval, sending or customer-decision stamps.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _id, items, appointmentId, quoteRequestId, approvedAt, approvedByName, sentAt, respondedAt, responseNote, createdAt, updatedAt, ...rest } = q;
    return tx.quote.create({
      data: {
        ...rest,
        number: company.nextQuoteNumber - 1,
        status: "DRAFT",
        issueDate: ctx.today,
        expiresAt: addDays(ctx.today, ctx.company.quoteValidityDays),
        items: { create: items.map(({ description, quantity, unitPriceCents, kind, sortOrder }) => ({ description, quantity, unitPriceCents, kind, sortOrder })) },
      },
    });
  });
  redirect(withToast(`/quotes/${copy.id}`, "quotes.duplicated"));
}

