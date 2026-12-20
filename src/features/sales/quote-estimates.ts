// Preliminary estimates for quote requests (server-only). Builds an estimate from the company's
// pricing rules, refined by Claude when AI-assisted quoting is on and configured, and handles the
// automated customer communication. Nothing here approves a price, confirms a visit or charges.
import { db } from "@/lib/db";
import { aiBudgetExceeded } from "@/lib/ai-budget";
import { createTranslator } from "@/lib/i18n/translate";
import { parseDiscounts } from "@/features/sales/pricing";
import { computeEstimate, parseQuotePricing, type Estimate } from "@/features/sales/quote-pricing";
import { parseJson } from "@/features/portal/portal-constants";
import { quoteAiAvailable, reviewQuoteRequestWithClaude, QUOTE_AI_MODEL } from "./quote-ai";
import { audit, notifyAdmins, notifyCustomer } from "@/features/messaging/notify";

async function loadRequest(requestId: string) {
  return db.quoteRequest.findUnique({
    where: { id: requestId },
    include: { company: true, photos: true, customer: { select: { id: true, locale: true } } },
  });
}

type Req = NonNullable<Awaited<ReturnType<typeof loadRequest>>>;

function hasPets(r: Req) {
  return !!r.pets?.trim();
}

// Claude's text for the customer never carries links (a customer could try to plant one through
// their request's free text; the customer sees this text in the portal).
const stripUrls = (text: string) => text.replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, "").replace(/[ \t]{2,}/g, " ").trim();

/** Builds (and stores) a new estimate. `useAi` asks Claude to review when the company allows it. */
export async function buildEstimate(requestId: string, opts: { useAi: boolean }) {
  const r = await loadRequest(requestId);
  if (!r) return null;
  const [serviceTypes, addOns] = await Promise.all([
    db.serviceType.findMany({ where: { companyId: r.companyId, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.addOn.findMany({ where: { companyId: r.companyId, active: true }, orderBy: { name: "asc" } }),
  ]);
  const rules = parseQuotePricing(r.company.quotePricing);
  const discounts = parseDiscounts(r.company.frequencyDiscounts) as Record<string, number>;
  const input = {
    cleaningType: r.cleaningType,
    frequency: r.frequency,
    bedrooms: r.bedrooms,
    bathrooms: r.bathrooms,
    sizeSqft: r.sizeSqft,
    floors: r.floors,
    areas: parseJson<string[]>(r.areas, []),
    hasPets: hasPets(r),
  };

  let source: "AI" | "RULES" = "RULES";
  let aiProblem: string | null = null;
  let review: { conditionLevel: Estimate["conditionLevel"]; addOnIds: string[]; customerMessage: string; managerNotes: string; followUps: string[] } | null = null;
  // The company's daily AI budget used up: the pricing rules alone make the estimate.
  const aiAllowed = opts.useAi && r.company.aiQuoting && quoteAiAvailable();
  if (aiAllowed && aiBudgetExceeded(r.companyId)) aiProblem = "routes.ai.rateLimited";
  else if (aiAllowed) {
    const res = await reviewQuoteRequestWithClaude({
      customerLocale: r.locale,
      managerLocale: r.company.defaultLocale,
      addOns: addOns.map((a) => ({ id: a.id, name: a.name })),
      photos: r.photos,
      facts: {
        cleaning_type: r.cleaningType,
        cleaning_type_other: r.cleaningTypeOther,
        areas: input.areas,
        other_areas: r.otherAreas,
        frequency: r.frequency,
        frequency_custom: r.frequencyCustom,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        size_sqft: r.sizeSqft,
        property_type: r.propertyType,
        floors: r.floors,
        property_notes: r.propertyNotes,
        condition_notes: r.conditionNotes,
        area_notes: parseJson<Record<string, string>>(r.areaNotes, {}),
        special_requirements: r.specialRequirements,
        pets: r.pets,
        extra_attention: r.attention,
        preferred_products: r.products,
        other_notes: r.otherNotes,
      },
    });
    if (res.ok) {
      source = "AI";
      review = { ...res, customerMessage: stripUrls(res.customerMessage), followUps: res.followUps.map(stripUrls).filter(Boolean) };
    } else aiProblem = res.reason;
  }

  const chosenAddOns = review ? addOns.filter((a) => review!.addOnIds.includes(a.id)) : [];
  const est = computeEstimate(input, rules, serviceTypes, discounts, { conditionLevel: review?.conditionLevel ?? "NORMAL", addOns: chosenAddOns });
  // Previous drafts are replaced; an estimate already shown to the customer stays on record.
  await db.quoteEstimate.updateMany({ where: { requestId, status: "DRAFT" }, data: { status: "SUPERSEDED" } });
  const row = await db.quoteEstimate.create({
    data: {
      companyId: r.companyId,
      requestId,
      source,
      model: source === "AI" ? QUOTE_AI_MODEL : null,
      serviceTypeId: est.serviceTypeId,
      items: JSON.stringify(est.items),
      subtotalCents: est.subtotalCents,
      discountCents: est.discountCents,
      totalCents: est.totalCents,
      durationMin: est.durationMin,
      conditionLevel: est.conditionLevel,
      addOnIds: JSON.stringify(chosenAddOns.map((a) => a.id)),
      customerMessage: review?.customerMessage ?? null,
      internalNotes: review?.managerNotes ?? null,
      followUps: JSON.stringify(review?.followUps ?? []),
      aiProblem,
    },
  });
  await audit(r.companyId, { type: source === "AI" ? "AI" : "SYSTEM", name: source === "AI" ? QUOTE_AI_MODEL : null }, "quoteEstimate.created", { type: "quoteRequest", id: requestId }, { estimateId: row.id, source, totalCents: est.totalCents, missingPricing: est.missingPricing });
  return { row, est, review };
}

/** Shows a preliminary estimate to the customer (clearly labeled as not final). */
export async function sendPreliminary(estimateId: string, actor: { type: "USER" | "SYSTEM"; id?: string; name?: string }) {
  const e = await db.quoteEstimate.findUnique({ where: { id: estimateId }, include: { request: true } });
  if (!e || e.status === "SUPERSEDED") return false;
  const r = e.request;
  if (["ACCEPTED", "REJECTED", "DECLINED", "SENT", "APPROVED"].includes(r.status)) return false;
  await db.$transaction([
    db.quoteEstimate.updateMany({ where: { requestId: r.id, status: "SENT", id: { not: e.id } }, data: { status: "SUPERSEDED" } }),
    db.quoteEstimate.update({ where: { id: e.id }, data: { status: "SENT", sentAt: new Date() } }),
    db.quoteRequest.update({ where: { id: r.id }, data: { status: "PRELIM_SENT" } }),
  ]);
  const t = createTranslator(r.locale);
  await db.quoteRequestMessage.create({
    // Written in the customer's language (lang), so staff readers get it translated.
    data: { companyId: r.companyId, requestId: r.id, author: e.source === "AI" ? "AI" : "SYSTEM", lang: r.locale, body: `${e.customerMessage ? `${e.customerMessage}\n\n` : ""}${t("estimate.prelimMessage")}` },
  });
  await notifyCustomer(r.companyId, r.customerId, "prelimEstimate", { number: r.number, totalCents: e.totalCents }, `/portal/quotes/${r.id}`, { email: true });
  await audit(r.companyId, actor, "quoteEstimate.sent", { type: "quoteRequest", id: r.id }, { estimateId: e.id });
  return true;
}

/** Automatic steps right after a customer submits a request (run after the response is sent). */
export async function processNewRequest(requestId: string) {
  const r = await loadRequest(requestId);
  if (!r) return;
  const c = r.company;
  const t = createTranslator(r.locale);
  if (c.aiQuoting && c.aiFollowUps) {
    await db.quoteRequestMessage.create({ data: { companyId: r.companyId, requestId, author: "SYSTEM", lang: r.locale, body: t("estimate.ackMessage", { company: c.name }) } });
  }
  if (!(c.aiQuoting && c.aiAutoEstimate)) return;
  const built = await buildEstimate(requestId, { useAi: true });
  if (!built) return;
  if (c.aiFollowUps) {
    const questions = built.review?.followUps.length ? built.review.followUps : ruleFollowUps(r).map((k) => t(k));
    if (questions.length) {
      await db.quoteRequestMessage.create({
        data: { companyId: r.companyId, requestId, author: built.review ? "AI" : "SYSTEM", lang: r.locale, body: `${t("estimate.followUpIntro")}\n${questions.map((q) => `• ${q}`).join("\n")}` },
      });
      await notifyCustomer(r.companyId, r.customerId, "followUp", { number: r.number }, `/portal/quotes/${r.id}`);
    }
  }
  if (!c.aiReviewFirst && !built.est.missingPricing) await sendPreliminary(built.row.id, { type: "SYSTEM" });
  else await notifyAdmins(r.companyId, "estimateReady", { number: r.number }, `/requests/${r.id}`);
}

/** Follow-up questions from simple rules (used when Claude isn't available). Returns i18n keys. */
function ruleFollowUps(r: Req) {
  const out: string[] = [];
  if (r.bedrooms == null || r.bathrooms == null) out.push("estimate.followUps.rooms");
  if (r.sizeSqft == null) out.push("estimate.followUps.size");
  if (!r.photos.length) out.push("estimate.followUps.photos");
  if (r.cleaningType === "OTHER" && !r.cleaningTypeOther?.trim()) out.push("estimate.followUps.type");
  return out.slice(0, 3);
}
