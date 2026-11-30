import Link from "next/link";
import { notFound } from "next/navigation";
import { Bot, CheckCircle2, Clock, Download, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { formatAddress } from "@/features/customers/geocode";
import { describeRecurrence } from "@/lib/status";
import { estimateItemLabel, parseEstimateItems } from "@/features/sales/estimate-labels";
import { REQUEST_TONES, parseJson, requestStatus } from "@/features/portal/portal-constants";
import { loadMyRequest } from "@/features/portal/portal-data";
import { replyToRequest } from "@/features/portal/portal-actions";
import { Badge, Card, DL, Notice } from "@/components/ui";
import { RequestThread } from "@/features/sales/request-thread";
import { RespondToQuote } from "./respond";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.home.myQuotes") };
}

export default async function MyQuoteRequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ submitted?: string }> }) {
  const { id } = await params;
  const { submitted } = await searchParams;
  const c = await requireCustomer();
  const { t, fmt } = c;
  const r = await loadMyRequest(c, id);
  if (!r) notFound();
  // Opening the request marks the business's messages as read.
  await db.quoteRequestMessage.updateMany({ where: { requestId: r.id, author: { not: "CUSTOMER" }, readAt: null }, data: { readAt: new Date() } });
  const st = requestStatus(r, c.today);
  const q = r.quote;
  const est = r.estimates[0];
  const closed = ["ACCEPTED", "REJECTED", "DECLINED", "EXPIRED"].includes(st);
  const areas = parseJson<string[]>(r.areas, []);
  const areaNotes = parseJson<Record<string, string>>(r.areaNotes, {});
  const company = c.company;

  const timeline = [
    { key: "submitted", done: true },
    { key: "review", done: st !== "NEW" },
    { key: "quote", done: !!q },
    { key: "decision", done: ["ACCEPTED", "REJECTED"].includes(st) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal" className="text-sm text-gray-500 hover:text-gray-800">
          ← {t("portal.nav.home")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.quote.requestNumber", { number: r.number })}</h1>
          <Badge tone={REQUEST_TONES[st]}>{t(`portal.requestStatus.${st}`)}</Badge>
        </div>
        <p className="mt-1 text-sm text-gray-500">{t("portal.quote.sentOn", { date: fmt.dateTime(r.createdAt) })}</p>
      </div>

      <ol className="grid grid-cols-4 gap-2">
        {timeline.map((s) => (
          <li key={s.key} className="text-center">
            <span className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full ${s.done ? "bg-brand-600 text-white" : "bg-gray-200 text-gray-500"}`}>
              {s.done ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
            </span>
            <span className="mt-1 block text-[11px] leading-tight text-gray-600 sm:text-xs">{t(`portal.quote.timeline.${s.key}`)}</span>
          </li>
        ))}
      </ol>

      {/* Right after submitting, the confirmation takes the place of the status note. */}
      {submitted ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold text-emerald-900">{t("portal.quote.submittedTitle")}</p>
              <p className="mt-1 text-sm text-emerald-900">{t("portal.quote.submittedText")}</p>
              <p className="mt-2 text-xs text-emerald-800">{t("portal.quote.submittedNumber", { number: r.number })}</p>
            </div>
          </div>
        </div>
      ) : (
        <Notice>{t(`portal.requestStatusHelp.${st}`, { company: company.name })}</Notice>
      )}

      {/* Official quote (manager-approved) */}
      {q && (
        <Card
          title={
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-600" /> {t("portal.quote.officialQuote", { number: q.number })}
            </span>
          }
          actions={
            <a href={`/api/portal/documents/quote/${q.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
              <Download className="h-4 w-4" /> PDF
            </a>
          }
        >
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">{t("portal.quote.from")}</p>
              <p className="font-medium text-gray-900">{company.name}</p>
              <p className="text-gray-600">{[company.phone, company.email].filter(Boolean).join(" · ")}</p>
              {company.street && <p className="text-gray-600">{[company.street, company.city, company.state, company.zip].filter(Boolean).join(", ")}</p>}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">{t("portal.quote.for")}</p>
              <p className="font-medium text-gray-900">{r.contactName}</p>
              <p className="text-gray-600">{[r.contactPhone, r.contactEmail].filter(Boolean).join(" · ")}</p>
              {(q.property ?? r.property) && <p className="text-gray-600">{formatAddress((q.property ?? r.property)!)}</p>}
            </div>
          </div>
          <table className="mt-5 w-full text-sm">
            <tbody>
              {q.items.map((i) => (
                <tr key={i.id} className="border-b border-gray-100">
                  <td className="py-2 pr-3 text-gray-800">
                    {i.description}
                    {i.quantity !== 1 && ` × ${fmt.number(i.quantity, 2)}`}
                  </td>
                  <td className="py-2 text-right tabular-nums text-gray-900">{fmt.money(Math.round(i.quantity * i.unitPriceCents))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">{t("pdf.subtotal")}</span>
              <span className="tabular-nums">{fmt.money(q.subtotalCents)}</span>
            </div>
            {q.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{t("pdf.discount")}</span>
                <span className="tabular-nums">−{fmt.money(q.discountCents)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-2 text-lg font-semibold text-gray-900">
              <span>{q.frequency !== "ONE_TIME" ? t("portal.quote.pricePerCleaning") : t("pdf.total")}</span>
              <span className="tabular-nums">{fmt.money(q.totalCents)}</span>
            </div>
          </div>
          <div className="mt-5">
            <DL
              items={[
                { label: t("portal.schedule.service"), value: q.serviceType?.name },
                { label: t("portal.quote.frequency"), value: describeRecurrence(t, q) },
                { label: t("qdoc.duration"), value: q.durationMin ? t("common.durationValue", { h: Math.floor(q.durationMin / 60), m: String(q.durationMin % 60).padStart(2, "0") }) : null },
                { label: t("portal.quote.validUntil"), value: fmt.date(q.expiresAt, "long") },
              ]}
            />
          </div>
          {q.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-gray-50 p-3 text-sm text-gray-700">{q.notes}</p>}
          {q.terms && (
            <details className="mt-4 rounded-lg border border-gray-200 p-3 text-sm">
              <summary className="cursor-pointer font-medium text-gray-900">{t("qdoc.terms")}</summary>
              <p className="mt-2 whitespace-pre-line text-gray-700">{q.terms}</p>
            </details>
          )}
          <div className="mt-5">
            {q.status === "SENT" && st !== "EXPIRED" ? (
              <RespondToQuote requestId={r.id} />
            ) : q.status === "APPROVED" || q.status === "CONVERTED" ? (
              <Notice tone="success">{t("portal.quote.youAccepted", { date: q.respondedAt ? fmt.dateTime(q.respondedAt) : "" })}</Notice>
            ) : q.status === "REJECTED" ? (
              <Notice>{t("portal.quote.youDeclined")}</Notice>
            ) : st === "EXPIRED" ? (
              <Notice tone="warn">{t("portal.quote.expiredText", { company: company.name })}</Notice>
            ) : null}
          </div>
        </Card>
      )}

      {/* Preliminary estimate (clearly not final) */}
      {est && !q && (
        <Card
          title={
            <span className="flex items-center gap-2">
              {est.source === "AI" && <Bot className="h-4 w-4 text-violet-600" />} {t("portal.quote.prelimTitle")}
            </span>
          }
        >
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("portal.quote.prelimWarning", { company: company.name })}</p>
          {est.customerMessage && <p className="mb-4 whitespace-pre-line text-sm text-gray-700">{est.customerMessage}</p>}
          <table className="w-full text-sm">
            <tbody>
              {parseEstimateItems(est.items).map((i, k) => (
                <tr key={k} className="border-b border-gray-100">
                  <td className="py-2 pr-3 text-gray-800">{estimateItemLabel(t, i)}</td>
                  <td className="py-2 text-right tabular-nums">{fmt.money(i.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 space-y-1 text-sm">
            {est.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{t("pdf.discount")}</span>
                <span className="tabular-nums">−{fmt.money(est.discountCents)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-semibold">
              <span>{t("portal.quote.prelimTotal")}</span>
              <span className="tabular-nums">{fmt.money(est.totalCents)}</span>
            </div>
          </div>
          {est.source === "AI" && <p className="mt-3 text-xs text-violet-700">{t("portal.quote.prelimAi")}</p>}
        </Card>
      )}

      <Card title={t("portal.quote.conversation", { company: company.name })} padded={false}>
        <RequestThread
          messages={r.messages}
          viewer="customer"
          action={replyToRequest}
          fields={{ requestId: r.id }}
          companyName={company.name}
          closed={closed}
          allowPhotos
        />
      </Card>

      <details className="rounded-xl border border-gray-200 bg-white shadow-soft">
        <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold text-gray-900">{t("portal.quote.yourAnswers")}</summary>
        <div className="space-y-4 border-t border-gray-100 p-5">
          <DL
            items={[
              { label: t("portal.quote.propertyAddress"), value: r.property ? formatAddress(r.property) : null },
              {
                label: t("properties.details"),
                value: [
                  r.bedrooms != null && t("properties.bedroomsCount", { count: r.bedrooms }),
                  r.bathrooms != null && t("properties.bathroomsCount", { count: r.bathrooms }),
                  r.sizeSqft != null && t("properties.sqftCount", { count: r.sizeSqft }),
                  r.floors != null && t("portal.quote.floorsCount", { count: r.floors }),
                  r.propertyType && t(`portal.propertyTypes.${r.propertyType}`),
                ]
                  .filter(Boolean)
                  .join(" · "),
              },
              { label: t("portal.quote.cleaningType"), value: `${t(`portal.cleaningTypes.${r.cleaningType}`)}${r.cleaningTypeOther ? ` — ${r.cleaningTypeOther}` : ""}` },
              { label: t("portal.quote.frequency"), value: `${t(`portal.frequencies.${r.frequency}`)}${r.frequencyCustom ? ` — ${r.frequencyCustom}` : ""}` },
              { label: t("portal.quote.areas"), value: areas.map((a) => t(`portal.areas.${a}`)).join(", ") + (r.otherAreas ? ` (${r.otherAreas})` : "") },
              { label: t("portal.quote.schedulingNotes"), value: r.schedulingNotes },
              { label: t("portal.quote.propertyNotes"), value: r.propertyNotes },
              { label: t("portal.quote.conditionNotes"), value: r.conditionNotes },
              { label: t("portal.quote.areaNotes"), value: Object.entries(areaNotes).map(([a, n]) => `${t(`portal.areas.${a}`)}: ${n}`).join("\n") },
              { label: t("portal.quote.special"), value: r.specialRequirements },
              { label: t("portal.quote.pets"), value: r.pets },
              { label: t("portal.quote.attention"), value: r.attention },
              { label: t("portal.quote.products"), value: r.products },
              { label: t("portal.quote.other"), value: r.otherNotes },
            ]}
          />
          {r.photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {r.photos.map((p) => (
                <a key={p.id} href={`/api/portal/photos/${p.id}`} target="_blank" rel="noopener noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/portal/photos/${p.id}`} alt={p.note ?? ""} className="aspect-square w-full rounded-lg object-cover" />
                  {(p.area || p.note) && <span className="mt-1 block truncate text-[11px] text-gray-500">{[p.area && t(`portal.areas.${p.area}`), p.note].filter(Boolean).join(" · ")}</span>}
                </a>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
