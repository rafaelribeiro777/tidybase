import Link from "next/link";
import { notFound } from "next/navigation";
import { Bot, Calculator, Eye, FilePlus2, FileText, Languages, Send } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { QUOTE_TONES, quoteStatus } from "@/lib/status";
import { estimateItemLabel, parseEstimateItems } from "@/features/sales/estimate-labels";
import { REQUEST_TONES, parseJson, requestStatus } from "@/features/portal/portal-constants";
import { createQuoteFromRequest, generateEstimate, markUnderReview, postRequestMessage, sendPreliminaryEstimate, translateRequest } from "@/features/sales/request-actions";
import { quoteAiAvailable } from "@/features/sales/quote-ai";
import { ActionButton } from "@/components/form";
import { Badge, Card, DL, LinkButton, Notice, PageHeader } from "@/components/ui";
import { RequestThread } from "@/features/sales/request-thread";
import { localizeMessages } from "@/features/messaging/translation";
import { DeclineRequest, RequestNotes } from "./request-forms";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("requests.nav") };
}

export default async function QuoteRequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const r = await db.quoteRequest.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true, locale: true, status: true, account: { select: { verified: true, active: true } } } },
      property: true,
      photos: { orderBy: { createdAt: "asc" } },
      estimates: { where: { status: { not: "SUPERSEDED" } }, orderBy: { createdAt: "desc" }, take: 1 },
      messages: { orderBy: { createdAt: "asc" } },
      quote: true,
    },
  });
  if (!r) notFound();
  await db.quoteRequestMessage.updateMany({ where: { requestId: r.id, author: "CUSTOMER", readAt: null }, data: { readAt: new Date() } });
  const st = requestStatus(r, today);
  const closed = ["ACCEPTED", "REJECTED", "DECLINED"].includes(r.status);
  const est = r.estimates[0];
  const areas = parseJson<string[]>(r.areas, []);
  const areaNotes = parseJson<Record<string, string>>(r.areaNotes, {});
  const tr = parseJson<Record<string, Record<string, string>>>(r.translations, {})[ctx.locale] ?? {};
  const aiOn = ctx.company.aiQuoting && quoteAiAvailable();
  const otherLanguage = toLocale(r.locale) !== ctx.locale;
  const addOns = est ? await db.addOn.findMany({ where: { companyId: ctx.companyId, id: { in: parseJson<string[]>(est.addOnIds, []) } }, select: { name: true } }) : [];

  // Original text, plus the manager-language translation when one was made.
  const tx = (k: string, v: string | null | undefined) =>
    v ? (
      <span>
        {v}
        {tr[k] && tr[k] !== v && <span className="mt-1 block text-gray-500 italic">↳ {tr[k]}</span>}
      </span>
    ) : null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        back={{ href: "/requests", label: t("requests.nav") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("requests.requestNumber", { number: r.number })}
            <Badge tone={REQUEST_TONES[st]}>{t(`requests.status.${st}`)}</Badge>
          </span>
        }
        subtitle={t("requests.receivedOn", { date: fmt.dateTime(r.createdAt), language: LOCALE_NAMES[toLocale(r.locale)] })}
      />

      <div className="mb-6 flex flex-wrap gap-2">
        {r.status === "NEW" && (
          <ActionButton action={markUnderReview} fields={{ id: r.id }} icon={<Eye className="h-4 w-4" />}>
            {t("requests.markReview")}
          </ActionButton>
        )}
        {r.quote ? (
          <LinkButton href={`/quotes/${r.quote.id}`} size="sm" icon={FileText}>
            {t("requests.openQuote", { number: r.quote.number })}
          </LinkButton>
        ) : (
          !closed && (
            <ActionButton action={createQuoteFromRequest} fields={{ id: r.id }} variant="primary" icon={<FilePlus2 className="h-4 w-4" />}>
              {t("requests.createQuote")}
            </ActionButton>
          )
        )}
        {!closed && !r.quote && (
          <>
            <ActionButton action={generateEstimate} fields={{ id: r.id, ai: "false" }} icon={<Calculator className="h-4 w-4" />}>
              {t("requests.estimate.fromRules")}
            </ActionButton>
            {aiOn && (
              <ActionButton action={generateEstimate} fields={{ id: r.id, ai: "true" }} icon={<Bot className="h-4 w-4" />}>
                {t("requests.estimate.withAi")}
              </ActionButton>
            )}
          </>
        )}
        {!closed && <DeclineRequest id={r.id} />}
      </div>

      {r.quote && (
        <div className="mb-6">
          <Notice tone={r.quote.status === "APPROVED" || r.quote.status === "CONVERTED" ? "success" : "info"}>
            <span className="flex flex-wrap items-center gap-2">
              <Link href={`/quotes/${r.quote.id}`} className="font-medium hover:underline">
                {t("quotes.quoteNumber", { number: r.quote.number })} · {fmt.money(r.quote.totalCents)}
              </Link>
              <Badge tone={QUOTE_TONES[quoteStatus(r.quote, today)]}>{t(`status.quote.${quoteStatus(r.quote, today)}`)}</Badge>
              {r.quote.approvedAt ? <span>{t("qdoc.approvedBy", { name: r.quote.approvedByName ?? "—", date: fmt.dateTime(r.quote.approvedAt) })}</span> : <span>{t("qdoc.notApproved")}</span>}
            </span>
            {r.status === "ACCEPTED" && !r.quote.appointmentId && (
              <span className="mt-2 block">
                <Link href={`/schedule/new?quoteId=${r.quote.id}`} className="font-medium underline">
                  {t("requests.scheduleFirst")}
                </Link>
              </span>
            )}
          </Notice>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t("requests.cleaning")}>
            <DL
              items={[
                { label: t("portal.quote.cleaningType"), value: tx("cleaningTypeOther", `${t(`portal.cleaningTypes.${r.cleaningType}`)}${r.cleaningTypeOther ? ` — ${r.cleaningTypeOther}` : ""}`) },
                { label: t("portal.quote.frequency"), value: tx("frequencyCustom", `${t(`portal.frequencies.${r.frequency}`)}${r.frequencyCustom ? ` — ${r.frequencyCustom}` : ""}`) },
                { label: t("portal.quote.areas"), value: tx("otherAreas", areas.map((a) => t(`portal.areas.${a}`)).join(", ") + (r.otherAreas ? ` (${r.otherAreas})` : "")) },
                { label: t("portal.quote.schedulingNotes"), value: tx("schedulingNotes", r.schedulingNotes) },
              ]}
            />
          </Card>

          <Card title={t("requests.photos", { count: r.photos.length })}>
            {r.photos.length === 0 ? (
              <p className="text-sm text-gray-500">{t("portal.photos.none")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {r.photos.map((p) => (
                  <a key={p.id} href={`/api/portal/photos/${p.id}`} target="_blank" rel="noopener noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/portal/photos/${p.id}`} alt={p.note ?? ""} className="aspect-[4/3] w-full rounded-lg object-cover" />
                    <span className="mt-1 block text-xs text-gray-600">
                      {p.area && <span className="font-medium">{t(`portal.areas.${p.area}`)}</span>}
                      {p.note && tx(`photo_${p.id}`, `${p.area ? " · " : ""}${p.note}`)}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </Card>

          <Card
            title={t("requests.notes")}
            actions={
              otherLanguage ? (
                quoteAiAvailable() ? (
                  <ActionButton action={translateRequest} fields={{ id: r.id }} variant="ghost" icon={<Languages className="h-4 w-4" />}>
                    {t("requests.translate", { language: LOCALE_NAMES[ctx.locale] })}
                  </ActionButton>
                ) : (
                  <span className="text-xs text-gray-500">{t("requests.originalLanguage", { language: LOCALE_NAMES[toLocale(r.locale)] })}</span>
                )
              ) : undefined
            }
          >
            <DL
              items={[
                { label: t("portal.quote.propertyNotes"), value: tx("propertyNotes", r.propertyNotes) },
                { label: t("portal.quote.conditionNotes"), value: tx("conditionNotes", r.conditionNotes) },
                {
                  label: t("portal.quote.areaNotes"),
                  value: Object.keys(areaNotes).length ? (
                    <span className="space-y-1">
                      {Object.entries(areaNotes).map(([a, n]) => (
                        <span key={a} className="block">
                          <span className="font-medium">{t(`portal.areas.${a}`)}:</span> {tx(`area_${a}`, n)}
                        </span>
                      ))}
                    </span>
                  ) : null,
                },
                { label: t("portal.quote.special"), value: tx("specialRequirements", r.specialRequirements) },
                { label: t("portal.quote.pets"), value: tx("pets", r.pets) },
                { label: t("portal.quote.attention"), value: tx("attention", r.attention) },
                { label: t("portal.quote.products"), value: tx("products", r.products) },
                { label: t("portal.quote.other"), value: tx("otherNotes", r.otherNotes) },
              ]}
            />
          </Card>

          <Card title={t("requests.conversation")} padded={false}>
            <RequestThread
              // In this manager's language; only messages they wrote themselves stay as written (older
              // rows have no userId, so the author's first name is the fallback).
              messages={localizeMessages("request", r.messages, ctx.locale, (m) =>
                m.userId ? m.userId === ctx.user.id : m.author === "STAFF" && m.authorName === ctx.user.name.split(" ")[0],
              )}
              viewer="staff"
              action={postRequestMessage}
              fields={{ id: r.id }}
              companyName={ctx.company.name}
              closed={closed}
              allowAskInfo={!closed}
            />
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t("customers.customer")}>
            <DL
              items={[
                { label: t("portal.profile.fullName"), value: <Link href={`/customers/${r.customer.id}`} className="text-brand-700 hover:underline">{r.contactName}</Link> },
                { label: t("customers.phone"), value: r.contactPhone },
                { label: t("customers.email"), value: r.contactEmail },
                { label: t("customers.language"), value: LOCALE_NAMES[toLocale(r.locale)] },
                {
                  label: t("cadmin.account.title"),
                  value: r.customer.account ? (r.customer.account.verified ? t("cadmin.account.verified") : t("cadmin.account.pendingShort")) : "—",
                },
              ]}
            />
          </Card>

          <Card title={t("properties.serviceAddress")}>
            <p className="text-sm text-gray-900">{r.property ? formatAddress(r.property) : "—"}</p>
            <p className="mt-2 text-sm text-gray-600">
              {[
                r.bedrooms != null && t("properties.bedroomsCount", { count: r.bedrooms }),
                r.bathrooms != null && t("properties.bathroomsCount", { count: r.bathrooms }),
                r.sizeSqft != null && t("properties.sqftCount", { count: r.sizeSqft }),
                r.floors != null && t("portal.quote.floorsCount", { count: r.floors }),
                r.propertyType && t(`portal.propertyTypes.${r.propertyType}`),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </Card>

          <Card
            title={
              <span className="flex items-center gap-2">
                {t("requests.estimate.title")}
                {est && (est.source === "AI" ? <Badge tone="violet">{t("requests.estimate.ai")}</Badge> : <Badge>{t("requests.estimate.rules")}</Badge>)}
              </span>
            }
          >
            {!est ? (
              <p className="text-sm text-gray-500">{ctx.company.aiQuoting ? t("requests.estimate.noneYetAuto") : t("requests.estimate.noneYet")}</p>
            ) : (
              <div className="space-y-3 text-sm">
                {est.aiProblem && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t("requests.estimate.aiProblem", { reason: t(est.aiProblem) })}</p>}
                <ul className="space-y-1">
                  {parseEstimateItems(est.items).map((i, k) => (
                    <li key={k} className="flex justify-between gap-2">
                      <span className="text-gray-700">{estimateItemLabel(t, i)}</span>
                      <span className="tabular-nums">{fmt.money(i.cents)}</span>
                    </li>
                  ))}
                  {est.discountCents > 0 && (
                    <li className="flex justify-between gap-2 text-emerald-700">
                      <span>{t("pdf.discount")}</span>
                      <span className="tabular-nums">−{fmt.money(est.discountCents)}</span>
                    </li>
                  )}
                </ul>
                <div className="flex justify-between border-t border-gray-200 pt-2 font-semibold">
                  <span>{t("requests.estimate.total")}</span>
                  <span className="tabular-nums">{fmt.money(est.totalCents)}</span>
                </div>
                <DL
                  items={[
                    { label: t("requests.estimate.condition"), value: est.conditionLevel ? t(`requests.condition.${est.conditionLevel}`) : null },
                    { label: t("qdoc.duration"), value: est.durationMin ? t("common.durationValue", { h: Math.floor(est.durationMin / 60), m: String(est.durationMin % 60).padStart(2, "0") }) : null },
                    { label: t("requests.estimate.addOns"), value: addOns.map((a) => a.name).join(", ") },
                  ]}
                />
                {est.internalNotes && (
                  <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-900">
                    <span className="font-medium">{t("requests.estimate.aiNotes")}:</span> {est.internalNotes}
                  </p>
                )}
                {parseJson<string[]>(est.followUps, []).length > 0 && (
                  <div className="text-xs text-gray-600">
                    <p className="font-medium">{t("requests.estimate.followUps")}</p>
                    <ul className="list-disc pl-4">
                      {parseJson<string[]>(est.followUps, []).map((q, k) => (
                        <li key={k}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-xs text-gray-500">
                  {est.status === "SENT" ? t("requests.estimate.sentOn", { date: est.sentAt ? fmt.dateTime(est.sentAt) : "" }) : t("requests.estimate.internalOnly")}
                </p>
                {est.status === "DRAFT" && !closed && !r.quote && (
                  <ActionButton action={sendPreliminaryEstimate} fields={{ estimateId: est.id }} icon={<Send className="h-4 w-4" />} confirm={t("requests.estimate.sendConfirm")}>
                    {t("requests.estimate.send")}
                  </ActionButton>
                )}
                <p className="text-[11px] text-gray-400">{t("requests.estimate.rulesNote")}</p>
              </div>
            )}
          </Card>

          <Card title={t("requests.internalNotes")}>
            <RequestNotes id={r.id} value={r.internalNotes ?? ""} />
          </Card>
        </div>
      </div>
    </div>
  );
}
