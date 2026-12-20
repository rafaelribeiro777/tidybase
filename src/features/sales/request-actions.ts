"use server";

// Quote Requests — management side (ADMIN group: Owner and Manager, via requireCtx()).
// Managers review requests, ask for information, prepare preliminary estimates and turn a request
// into an OFFICIAL quote. Only a manager-approved quote is ever presented as an offer.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx, type Ctx } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { createTranslator } from "@/lib/i18n/translate";
import { isLocale } from "@/lib/i18n/config";
import { parseJson, CLEANING_AREAS } from "@/features/portal/portal-constants";
import { quoteFrequency, type EstimateItem } from "@/features/sales/quote-pricing";
import type { ActionResult } from "@/lib/validation";
import { aiBudgetExceeded } from "@/lib/ai-budget";
import { rateLimited } from "@/lib/rate-limit";
import { audit, notifyCustomer } from "@/features/messaging/notify";
import { buildEstimate, sendPreliminary } from "./quote-estimates";
import { quoteAiAvailable, translateTexts } from "./quote-ai";
import { withToast } from "@/lib/action-helpers";
import { messageLang } from "@/features/messaging/language";
import { translateForReaders } from "@/features/messaging/translation";

const actor = (ctx: Ctx) => ({ type: "USER" as const, id: ctx.user.id, name: ctx.user.name });

async function ownRequest(ctx: Ctx, id: string) {
  return db.quoteRequest.findFirst({ where: { id, companyId: ctx.companyId }, include: { quote: true } });
}

function done(id: string) {
  revalidatePath(`/requests/${id}`);
  revalidatePath("/requests");
  revalidatePath("/portal", "layout");
}

const CLOSED = ["ACCEPTED", "REJECTED", "DECLINED"];

export async function markUnderReview(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  if (r.status !== "NEW") return { ok: true };
  await db.quoteRequest.update({ where: { id: r.id }, data: { status: "UNDER_REVIEW", reviewedAt: new Date() } });
  await audit(ctx.companyId, actor(ctx), "quoteRequest.underReview", { type: "quoteRequest", id: r.id });
  done(r.id);
  return { ok: true, message: "requests.markedReview" };
}

/** Message to the customer in the request's conversation; "info" also sets Additional Information Required. */
export async function postRequestMessage(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  const body = String(fd.get("body") || "").trim();
  if (!body) return { ok: false, errors: { body: "validation.required" } };
  if (body.length > 4000) return { ok: false, errors: { body: "validation.tooLong" } };
  const askInfo = fd.get("askInfo") === "true" && !CLOSED.includes(r.status);
  const [msg] = await db.$transaction([
    db.quoteRequestMessage.create({ data: { companyId: ctx.companyId, requestId: r.id, author: "STAFF", authorName: ctx.user.name.split(" ")[0], userId: ctx.user.id, body, lang: messageLang(body) } }),
    db.quoteRequestMessage.updateMany({ where: { requestId: r.id, author: "CUSTOMER", readAt: null }, data: { readAt: new Date() } }),
    ...(askInfo ? [db.quoteRequest.update({ where: { id: r.id }, data: { status: "INFO_REQUIRED", reviewedAt: r.reviewedAt ?? new Date() } })] : []),
  ]);
  translateForReaders("request", (msg as { id: string }).id);
  await notifyCustomer(ctx.companyId, r.customerId, askInfo ? "infoRequired" : "requestMessage", { number: r.number }, `/portal/quotes/${r.id}`, { email: askInfo });
  await audit(ctx.companyId, actor(ctx), askInfo ? "quoteRequest.infoRequested" : "quoteRequest.messaged", { type: "quoteRequest", id: r.id });
  done(r.id);
  return { ok: true, message: askInfo ? "requests.infoRequested" : "requests.messageSent" };
}

export async function saveRequestNotes(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  const notes = String(fd.get("internalNotes") || "").trim();
  if (notes.length > 5000) return { ok: false, errors: { internalNotes: "validation.tooLong" } };
  await db.quoteRequest.update({ where: { id: r.id }, data: { internalNotes: notes || null } });
  done(r.id);
  return { ok: true, message: "settings.saved" };
}

export async function declineRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r || CLOSED.includes(r.status)) return { ok: false, message: "common.notFound" };
  const reason = String(fd.get("reason") || "").trim().slice(0, 2000);
  const [, msg] = await db.$transaction([
    db.quoteRequest.update({ where: { id: r.id }, data: { status: "DECLINED" } }),
    ...(reason ? [db.quoteRequestMessage.create({ data: { companyId: ctx.companyId, requestId: r.id, author: "STAFF", authorName: ctx.user.name.split(" ")[0], userId: ctx.user.id, body: reason, lang: messageLang(reason) } })] : []),
  ]);
  if (msg) translateForReaders("request", msg.id);
  await notifyCustomer(ctx.companyId, r.customerId, "requestDeclined", { number: r.number }, `/portal/quotes/${r.id}`, { email: true });
  await audit(ctx.companyId, actor(ctx), "quoteRequest.declined", { type: "quoteRequest", id: r.id });
  done(r.id);
  return { ok: true, message: "requests.declined" };
}

/** Prepares a new preliminary estimate (pricing rules, plus Claude's review when enabled). */
export async function generateEstimate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  const useAi = fd.get("ai") === "true" && ctx.company.aiQuoting && quoteAiAvailable();
  // Per-user limit on Claude calls (the company's daily budget is checked in buildEstimate).
  if (useAi && rateLimited(`ai-action:${ctx.user.id}`, 30, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  const built = await buildEstimate(r.id, { useAi });
  if (!built) return { ok: false, message: "common.notFound" };
  if (r.status === "NEW") await db.quoteRequest.update({ where: { id: r.id }, data: { status: "UNDER_REVIEW", reviewedAt: new Date() } });
  done(r.id);
  if (built.row.aiProblem) return { ok: true, message: "requests.estimate.aiFallback", tone: "info" };
  return { ok: true, message: built.est.missingPricing ? "requests.estimate.missingPricing" : "requests.estimate.created", tone: built.est.missingPricing ? "info" : "success" };
}

export async function sendPreliminaryEstimate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const e = await db.quoteEstimate.findFirst({ where: { id: String(fd.get("estimateId") || ""), companyId: ctx.companyId } });
  if (!e) return { ok: false, message: "common.notFound" };
  const ok = await sendPreliminary(e.id, actor(ctx));
  if (!ok) return { ok: false, message: "requests.estimate.cannotSend" };
  done(e.requestId);
  return { ok: true, message: "requests.estimate.sent" };
}

/** Creates the official quote (draft) from the request and its latest estimate, then opens the editor. */
export async function createQuoteFromRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  if (r.quote) redirect(`/quotes/${r.quote.id}`);
  if (CLOSED.includes(r.status)) return { ok: false, message: "requests.closed" };
  let est = await db.quoteEstimate.findFirst({ where: { requestId: r.id, status: { not: "SUPERSEDED" } }, orderBy: { createdAt: "desc" } });
  if (!est) est = (await buildEstimate(r.id, { useAi: false }))?.row ?? null;
  // The quote is written in the customer's language.
  const t = createTranslator(isLocale(r.locale) ? r.locale : "en");
  const items = parseJson<EstimateItem[]>(est?.items, []).map((i, idx) => ({
    kind: i.kind,
    description: (i.label ?? t(i.key, { ...(i.vars ?? {}), ...(i.vars?.area ? { area: t(`portal.areas.${i.vars.area}`) } : {}) })).slice(0, 300),
    quantity: 1,
    unitPriceCents: i.cents,
    sortOrder: idx,
  }));
  const freq = quoteFrequency(r.frequency);
  const areas = parseJson<string[]>(r.areas, []).filter((a) => (CLEANING_AREAS as readonly string[]).includes(a));
  const requirements = [
    `${t("portal.quote.cleaningType")}: ${t(`portal.cleaningTypes.${r.cleaningType}`)}${r.cleaningTypeOther ? ` — ${r.cleaningTypeOther}` : ""}`,
    areas.length ? `${t("portal.quote.areas")}: ${areas.map((a) => t(`portal.areas.${a}`)).join(", ")}${r.otherAreas ? ` (${r.otherAreas})` : ""}` : "",
    r.frequency === "CUSTOM" && r.frequencyCustom ? `${t("portal.quote.frequency")}: ${r.frequencyCustom}` : "",
    r.specialRequirements ?? "",
  ]
    .filter(Boolean)
    .join("\n");
  const quote = await db.$transaction(async (tx) => {
    const company = await tx.company.update({ where: { id: ctx.companyId }, data: { nextQuoteNumber: { increment: 1 } } });
    const subtotal = items.reduce((s, i) => s + i.unitPriceCents, 0);
    const discount = Math.min(est?.discountCents ?? 0, subtotal);
    const q = await tx.quote.create({
      data: {
        companyId: ctx.companyId,
        number: company.nextQuoteNumber - 1,
        customerId: r.customerId,
        propertyId: r.propertyId,
        serviceTypeId: est?.serviceTypeId ?? null,
        ...freq,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        sizeSqft: r.sizeSqft,
        durationMin: est?.durationMin ?? null,
        specialRequirements: requirements.slice(0, 3000) || null,
        terms: ctx.company.quoteTerms,
        subtotalCents: subtotal,
        discountCents: discount,
        totalCents: subtotal - discount,
        issueDate: ctx.today,
        expiresAt: addDays(ctx.today, ctx.company.quoteValidityDays),
        quoteRequestId: r.id,
        items: { create: items },
      },
    });
    await tx.quoteRequest.update({ where: { id: r.id }, data: { status: ["NEW", "INFO_REQUIRED", "PRELIM_SENT"].includes(r.status) ? "UNDER_REVIEW" : r.status, reviewedAt: r.reviewedAt ?? new Date() } });
    return q;
  });
  await audit(ctx.companyId, actor(ctx), "quote.createdFromRequest", { type: "quote", id: quote.id }, { requestId: r.id, estimateId: est?.id ?? null });
  revalidatePath("/requests");
  redirect(withToast(`/quotes/${quote.id}/edit`, "requests.quoteCreated"));
}

/** Manager review aid: shows the customer's free-text answers in the manager's language. */
export async function translateRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const r = await ownRequest(ctx, String(fd.get("id") || ""));
  if (!r) return { ok: false, message: "common.notFound" };
  if (!quoteAiAvailable()) return { ok: false, message: "requests.translateUnavailable" };
  if (rateLimited(`ai-action:${ctx.user.id}`, 30, 3600_000) || aiBudgetExceeded(ctx.companyId)) return { ok: false, message: "bookings.tooMany" };
  const texts: Record<string, string> = {};
  for (const k of ["propertyNotes", "otherAreas", "cleaningTypeOther", "frequencyCustom", "schedulingNotes", "conditionNotes", "specialRequirements", "pets", "attention", "products", "otherNotes"] as const) {
    const v = r[k];
    if (v) texts[k] = v;
  }
  for (const [area, note] of Object.entries(parseJson<Record<string, string>>(r.areaNotes, {}))) texts[`area_${area}`] = note;
  const photos = await db.quoteRequestPhoto.findMany({ where: { requestId: r.id, note: { not: null } }, select: { id: true, note: true } });
  for (const p of photos) texts[`photo_${p.id}`] = p.note!;
  const res = await translateTexts(texts, ctx.locale);
  if (!res.ok) return { ok: false, message: res.reason };
  const all = parseJson<Record<string, Record<string, string>>>(r.translations, {});
  all[ctx.locale] = res.texts;
  await db.quoteRequest.update({ where: { id: r.id }, data: { translations: JSON.stringify(all) } });
  done(r.id);
  return { ok: true, message: "requests.translated" };
}
