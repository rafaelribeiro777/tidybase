"use server";

// Customer-portal administration (ADMIN group only — every action starts with requireCtx()).
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx, type Ctx } from "@/lib/context";
import { CLEANING_AREAS, CLEANING_TYPES, CONDITION_LEVELS, PAYMENT_METHOD_KINDS } from "@/features/portal/portal-constants";
import { parseQuotePricing, type QuotePricing } from "@/features/sales/quote-pricing";
import { parseDiscounts } from "@/features/sales/pricing";
import { fail, parseForm, zBool, zFloatOpt, zOpt, type ActionResult } from "@/lib/validation";
import { parseMoneyToCents } from "@/lib/format";
import { audit, notifyCustomer } from "@/features/messaging/notify";
import { cleanHomeAccess, writeHomeAccess } from "@/features/customers/home-access";
import { notifyAppointmentCancelled, notifyPaymentConfirmed } from "@/features/messaging/customer-notify";

const actor = (ctx: Ctx) => ({ type: "USER" as const, id: ctx.user.id, name: ctx.user.name });

function refresh(customerId?: string) {
  if (customerId) revalidatePath(`/customers/${customerId}`);
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
  revalidatePath("/portal", "layout");
}

// ---------------------------------------------------------------------------------------------
// Portal accounts
// ---------------------------------------------------------------------------------------------

/** Confirms that a portal sign-up really is this existing customer: unlocks their full portal. */
export async function confirmAccountLink(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const acc = await db.customerAccount.findFirst({ where: { customerId: String(fd.get("customerId") || ""), companyId: ctx.companyId } });
  if (!acc) return { ok: false, message: "common.notFound" };
  // Merge addresses the sign-up re-entered that the business already had.
  const mine = await db.property.findMany({ where: { customerId: acc.customerId, createdByAccountId: acc.id, archived: false }, include: { _count: { select: { appointments: true } }, homeAccess: true } });
  const others = await db.property.findMany({ where: { customerId: acc.customerId, archived: false, NOT: { createdByAccountId: acc.id } }, include: { homeAccess: true } });
  const key = (p: { street: string; unit: string | null; zip: string }) => `${p.street.trim().toLowerCase()}|${(p.unit ?? "").trim().toLowerCase()}|${p.zip.trim()}`;
  await db.$transaction(async (tx) => {
    for (const p of mine) {
      const twin = others.find((o) => key(o) === key(p));
      if (!twin || p._count.appointments > 0) continue;
      await tx.quoteRequest.updateMany({ where: { propertyId: p.id }, data: { propertyId: twin.id } });
      if (p.homeAccess && !twin.homeAccess) await tx.homeAccess.update({ where: { id: p.homeAccess.id }, data: { propertyId: twin.id } });
      if (p.isPrimary) await tx.property.update({ where: { id: twin.id }, data: { isPrimary: true } });
      await tx.property.delete({ where: { id: p.id } });
    }
    const primaries = await tx.property.findMany({ where: { customerId: acc.customerId, isPrimary: true, archived: false }, orderBy: { createdAt: "asc" } });
    for (const extra of primaries.slice(1)) await tx.property.update({ where: { id: extra.id }, data: { isPrimary: false } });
    await tx.customerAccount.update({ where: { id: acc.id }, data: { verified: true } });
  });
  await audit(ctx.companyId, actor(ctx), "account.linked", { type: "customer", id: acc.customerId });
  await notifyCustomer(ctx.companyId, acc.customerId, "accountVerified", {}, "/portal");
  refresh(acc.customerId);
  return { ok: true, message: "cadmin.account.linked" };
}

/** The sign-up is NOT this customer: give it its own customer record (nothing of the original is shared). */
export async function separateAccount(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const acc = await db.customerAccount.findFirst({ where: { customerId: String(fd.get("customerId") || ""), companyId: ctx.companyId, verified: false } });
  if (!acc) return { ok: false, message: "common.notFound" };
  const oldCustomerId = acc.customerId;
  const created = await db.$transaction(async (tx) => {
    const c = await tx.customer.create({ data: { companyId: ctx.companyId, name: acc.name, phone: acc.phone, email: acc.email, locale: acc.locale, status: "LEAD" } });
    await tx.customerAccount.update({ where: { id: acc.id }, data: { customerId: c.id, verified: true } });
    await tx.property.updateMany({ where: { customerId: oldCustomerId, createdByAccountId: acc.id }, data: { customerId: c.id } });
    await tx.quoteRequest.updateMany({ where: { customerId: oldCustomerId, accountId: acc.id }, data: { customerId: c.id } });
    await tx.notification.updateMany({ where: { audience: "CUSTOMER", customerId: oldCustomerId, createdAt: { gte: acc.createdAt } }, data: { customerId: c.id } });
    return c;
  });
  await audit(ctx.companyId, actor(ctx), "account.separated", { type: "customer", id: created.id }, { from: oldCustomerId });
  refresh(oldCustomerId);
  revalidatePath(`/customers/${created.id}`);
  return { ok: true, message: "cadmin.account.separated", data: { customerId: created.id } };
}

export async function setPortalAccess(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const acc = await db.customerAccount.findFirst({ where: { customerId: String(fd.get("customerId") || ""), companyId: ctx.companyId } });
  if (!acc) return { ok: false, message: "common.notFound" };
  const active = fd.get("active") === "true";
  await db.customerAccount.update({ where: { id: acc.id }, data: { active } });
  if (!active) await db.customerSession.deleteMany({ where: { accountId: acc.id } });
  await audit(ctx.companyId, actor(ctx), active ? "account.enabled" : "account.disabled", { type: "customer", id: acc.customerId });
  refresh(acc.customerId);
  return { ok: true, message: active ? "cadmin.account.enabled" : "cadmin.account.disabled" };
}

export async function setCustomerSupervisor(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const customer = await db.customer.findFirst({ where: { id: String(fd.get("customerId") || ""), companyId: ctx.companyId } });
  if (!customer) return { ok: false, message: "common.notFound" };
  const sid = String(fd.get("supervisorId") || "");
  const sup = sid ? await db.cleaner.findFirst({ where: { id: sid, companyId: ctx.companyId, position: "SUPERVISOR" } }) : null;
  if (sid && !sup) return fail({ supervisorId: "validation.required" });
  await db.customer.update({ where: { id: customer.id }, data: { supervisorId: sup?.id ?? null } });
  await audit(ctx.companyId, actor(ctx), "customer.supervisorAssigned", { type: "customer", id: customer.id }, { supervisorId: sup?.id ?? null });
  refresh(customer.id);
  return { ok: true, message: "settings.saved" };
}

// ---------------------------------------------------------------------------------------------
// Address changes, schedule requests, payment submissions
// ---------------------------------------------------------------------------------------------

export async function reviewAddressChange(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const ch = await db.addressChange.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId, status: "PENDING" } });
  if (!ch) return { ok: false, message: "common.notFound" };
  const apply = fd.get("decision") === "APPLY";
  let moved = 0;
  await db.$transaction(async (tx) => {
    if (apply && ch.fromPropertyId && ch.toPropertyId) {
      const res = await tx.appointment.updateMany({
        where: { propertyId: ch.fromPropertyId, date: { gte: ctx.today }, status: "SCHEDULED" },
        data: { propertyId: ch.toPropertyId, addressReview: false },
      });
      moved = res.count;
      await tx.recurringSeries.updateMany({ where: { propertyId: ch.fromPropertyId, active: true }, data: { propertyId: ch.toPropertyId } });
    } else if (ch.fromPropertyId) {
      await tx.appointment.updateMany({ where: { propertyId: ch.fromPropertyId, addressReview: true }, data: { addressReview: false } });
    }
    await tx.addressChange.update({ where: { id: ch.id }, data: { status: apply ? "APPLIED" : "KEPT", reviewedAt: new Date(), reviewedByName: ctx.user.name } });
  });
  await audit(ctx.companyId, actor(ctx), apply ? "address.changeApplied" : "address.changeKept", { type: "customer", id: ch.customerId }, { changeId: ch.id, movedVisits: moved });
  await notifyCustomer(ctx.companyId, ch.customerId, apply ? "addressApplied" : "addressKept", { count: moved }, "/portal/schedule");
  refresh(ch.customerId);
  revalidatePath("/schedule");
  return { ok: true, message: apply ? "cadmin.address.applied" : "cadmin.address.kept", messageVars: { count: moved } };
}

export async function resolveScheduleRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await db.scheduleRequest.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId, status: "PENDING" }, include: { appointment: true } });
  if (!r) return { ok: false, message: "common.notFound" };
  const decision = String(fd.get("decision") || "");
  const response = String(fd.get("response") || "").trim().slice(0, 1000) || null;
  if (decision === "CANCEL_VISIT") {
    if (r.kind !== "CANCEL") return { ok: false, message: "validation.invalid" };
    const a = r.appointment;
    await db.appointment.update({ where: { id: a.id }, data: { status: "CANCELLED", isException: a.isException || !!a.seriesId } });
    await notifyAppointmentCancelled(a);
  } else if (decision !== "DONE" && decision !== "DECLINED") return { ok: false, message: "validation.invalid" };
  await db.scheduleRequest.update({ where: { id: r.id }, data: { status: decision === "DECLINED" ? "DECLINED" : "DONE", response, reviewedAt: new Date(), reviewedByName: ctx.user.name } });
  if (decision !== "CANCEL_VISIT") {
    await notifyCustomer(ctx.companyId, r.customerId, decision === "DECLINED" ? "scheduleRequestDeclined" : "scheduleRequestDone", { visitDate: r.appointment.date, response: response ?? "" }, "/portal/schedule", { email: decision === "DECLINED" });
  }
  await audit(ctx.companyId, actor(ctx), `schedule.request${decision === "DECLINED" ? "Declined" : "Resolved"}`, { type: "appointment", id: r.appointmentId }, { requestId: r.id, decision });
  revalidatePath(`/schedule/${r.appointmentId}`);
  revalidatePath("/schedule");
  refresh(r.customerId);
  return { ok: true, message: "cadmin.schedule.resolved" };
}

export async function reviewPaymentSubmission(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const s = await db.paymentSubmission.findFirst({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId, status: "PENDING" }, include: { invoice: true } });
  if (!s) return { ok: false, message: "common.notFound" };
  const confirm = fd.get("decision") === "CONFIRM";
  if (confirm) {
    const inv = s.invoice;
    if (inv.status === "CANCELLED") return { ok: false, message: "invoices.locked" };
    if (inv.totalCents - inv.paidCents <= 0) return { ok: false, message: "invoices.overpayment" };
    let amount: number;
    try {
      amount = await db.$transaction(async (tx) => {
        // Claim the submission first: a second confirmation (another admin, a double click) finds it
        // no longer PENDING and changes nothing.
        const claimed = await tx.paymentSubmission.updateMany({
          where: { id: s.id, status: "PENDING" },
          data: { status: "CONFIRMED", reviewedAt: new Date(), reviewedByName: ctx.user.name },
        });
        if (!claimed.count) throw new ReviewRefused("common.notFound");
        // Cap at the balance as it is now (inside the transaction), then increment atomically.
        const cur = await tx.invoice.findUniqueOrThrow({ where: { id: inv.id } });
        if (cur.status === "CANCELLED") throw new ReviewRefused("invoices.locked");
        const capped = Math.min(s.amountCents, cur.totalCents - cur.paidCents);
        if (capped <= 0) throw new ReviewRefused("invoices.overpayment");
        const after = await tx.invoice.update({ where: { id: inv.id }, data: { paidCents: { increment: capped } } });
        if (after.paidCents > after.totalCents) throw new ReviewRefused("invoices.overpayment");
        const full = after.paidCents >= after.totalCents;
        await tx.invoice.update({ where: { id: inv.id }, data: { status: full ? "PAID" : after.status, paidAt: full ? s.sentOn : null } });
        const pay = await tx.payment.create({
          data: {
            companyId: ctx.companyId,
            invoiceId: inv.id,
            amountCents: capped,
            date: s.sentOn,
            method: s.methodKind === "ZELLE" ? "ZELLE" : "OTHER",
            note: [s.methodKind === "OTHER" ? s.methodLabel : null, s.reference ? `Ref ${s.reference}` : null].filter(Boolean).join(" · ") || null,
            source: "MANUAL",
          },
        });
        await tx.paymentSubmission.update({ where: { id: s.id }, data: { paymentId: pay.id } });
        return capped;
      });
    } catch (e) {
      if (e instanceof ReviewRefused) return { ok: false, message: e.key };
      throw e;
    }
    await notifyPaymentConfirmed(ctx.companyId, s.customerId, inv.number, amount);
  } else {
    const res = await db.paymentSubmission.updateMany({ where: { id: s.id, status: "PENDING" }, data: { status: "REJECTED", reviewedAt: new Date(), reviewedByName: ctx.user.name } });
    if (!res.count) return { ok: false, message: "common.notFound" };
    await notifyCustomer(ctx.companyId, s.customerId, "paymentNotReceived", { number: s.invoice.number, amountCents: s.amountCents }, "/portal/payments", { email: true });
  }
  await audit(ctx.companyId, actor(ctx), confirm ? "payment.confirmed" : "payment.notReceived", { type: "invoice", id: s.invoiceId }, { submissionId: s.id, amountCents: s.amountCents });
  revalidatePath(`/invoices/${s.invoiceId}`);
  revalidatePath("/invoices");
  refresh(s.customerId);
  return { ok: true, message: confirm ? "cadmin.payment.confirmed" : "cadmin.payment.rejected" };
}

/** Thrown inside the confirmation transaction to roll it back; `key` is the i18n message. */
class ReviewRefused extends Error {
  constructor(readonly key: string) {
    super(key);
  }
}

/** Office edits to a property's access instructions (e.g. given over the phone). */
export async function saveHomeAccessAdmin(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const prop = await db.property.findFirst({ where: { id: String(fd.get("propertyId") || ""), companyId: ctx.companyId } });
  if (!prop) return { ok: false, message: "common.notFound" };
  const raw = Object.fromEntries(fd) as Record<string, string>;
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v.length > 1000) return fail({ [k]: "validation.tooLong" });
  await writeHomeAccess(ctx.companyId, prop.id, cleanHomeAccess(raw), { type: "USER", name: ctx.user.name });
  await audit(ctx.companyId, actor(ctx), "homeAccess.updated", { type: "property", id: prop.id });
  refresh(prop.customerId);
  return { ok: true, message: "portal.access.saved" };
}

// ---------------------------------------------------------------------------------------------
// Settings: quotes & AI, pricing rules, payment methods
// ---------------------------------------------------------------------------------------------

export async function saveQuoteSettings(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(
    z.object({ aiQuoting: zBool, aiAutoEstimate: zBool, aiReviewFirst: zBool, aiFollowUps: zBool, customerAttachments: zBool, quoteTerms: zOpt(5000) }),
    Object.fromEntries(fd),
  );
  if (!p.success) return fail(p.errors);
  const d = p.data;
  await db.company.update({
    where: { id: ctx.companyId },
    data: { aiQuoting: d.aiQuoting, aiAutoEstimate: d.aiAutoEstimate, aiReviewFirst: d.aiReviewFirst, aiFollowUps: d.aiFollowUps, customerAttachments: d.customerAttachments, quoteTerms: d.quoteTerms ?? null },
  });
  await audit(ctx.companyId, actor(ctx), "config.quotesAi", { type: "company", id: ctx.companyId }, { aiQuoting: d.aiQuoting, aiAutoEstimate: d.aiAutoEstimate, aiReviewFirst: d.aiReviewFirst, aiFollowUps: d.aiFollowUps });
  revalidatePath("/settings");
  return { ok: true, message: "settings.saved" };
}

export async function saveQuotePricing(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const errors: Record<string, string> = {};
  const money = (name: string) => {
    const v = String(fd.get(name) ?? "").trim();
    if (!v) return 0;
    const c = parseMoneyToCents(v);
    if (c == null || c < 0) errors[name] = "validation.money";
    return c ?? 0;
  };
  const pct = (name: string, max = 300) => {
    const r = zFloatOpt(0, max).safeParse(fd.get(name));
    if (!r.success) errors[name] = "validation.number";
    return r.success ? (r.data ?? 0) : 0;
  };
  const rules: QuotePricing = {
    serviceMap: {},
    typeSurchargePct: {},
    areaCents: {},
    perExtraFloorCents: money("perExtraFloor"),
    petCents: money("pets"),
    conditionPct: Object.fromEntries(CONDITION_LEVELS.map((l) => [l, pct(`cond_${l}`)])) as QuotePricing["conditionPct"],
    maxDiscountPct: pct("maxDiscountPct", 100),
    maxSurchargePct: pct("maxSurchargePct"),
    roundToCents: Math.max(1, money("roundTo") || 1),
  };
  const services = await db.serviceType.findMany({ where: { companyId: ctx.companyId }, select: { id: true } });
  for (const k of CLEANING_TYPES) {
    const sid = String(fd.get(`svc_${k}`) || "");
    if (sid && services.some((s) => s.id === sid)) rules.serviceMap[k] = sid;
    rules.typeSurchargePct[k] = pct(`type_${k}`);
  }
  for (const a of CLEANING_AREAS) {
    const c = money(`area_${a}`);
    if (c > 0) rules.areaCents[a] = c;
  }
  const tri = zFloatOpt(0, 100).safeParse(fd.get("TRIWEEKLY"));
  if (!tri.success) errors.TRIWEEKLY = "validation.number";
  if (Object.keys(errors).length) return fail(errors);
  // Tolerant parse (a damaged stored value must not crash the save; it is rewritten below).
  const discounts = parseDiscounts(ctx.company.frequencyDiscounts);
  await db.company.update({
    where: { id: ctx.companyId },
    data: { quotePricing: JSON.stringify(parseQuotePricing(JSON.stringify(rules))), frequencyDiscounts: JSON.stringify({ ...discounts, TRIWEEKLY: tri.success ? (tri.data ?? 0) : 0 }) },
  });
  await audit(ctx.companyId, actor(ctx), "config.quotePricing", { type: "company", id: ctx.companyId });
  revalidatePath("/settings");
  return { ok: true, message: "settings.saved" };
}

const methodSchema = z.object({ enabled: zBool, label: zOpt(60), instructions: zOpt(2000) });

/** Saves the payment methods the business accepts (one form row per method). */
export async function savePaymentMethod(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const kind = String(fd.get("kind") || "");
  if (!(PAYMENT_METHOD_KINDS as readonly string[]).includes(kind)) return { ok: false, message: "validation.invalid" };
  const p = parseForm(methodSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  if (kind === "OTHER" && !p.data.label) return fail({ label: "validation.required" });
  if ((kind === "ZELLE" || kind === "OTHER") && p.data.enabled && !p.data.instructions) return fail({ instructions: "pset.payments.instructionsRequired" });
  const data = { enabled: p.data.enabled, label: kind === "OTHER" ? (p.data.label ?? null) : null, instructions: p.data.instructions ?? null };
  if (id) {
    const res = await db.companyPaymentMethod.updateMany({ where: { id, companyId: ctx.companyId }, data });
    if (!res.count) return { ok: false, message: "common.notFound" };
  } else {
    const count = await db.companyPaymentMethod.count({ where: { companyId: ctx.companyId } });
    await db.companyPaymentMethod.create({ data: { ...data, companyId: ctx.companyId, kind, sortOrder: count } });
  }
  await audit(ctx.companyId, actor(ctx), "config.paymentMethod", { type: "company", id: ctx.companyId }, { kind, enabled: data.enabled });
  revalidatePath("/settings");
  return { ok: true, message: "settings.saved" };
}

export async function deletePaymentMethod(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.companyPaymentMethod.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId, kind: "OTHER" } });
  revalidatePath("/settings");
  return { ok: true, message: "settings.deleted" };
}
