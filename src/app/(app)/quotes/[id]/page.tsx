import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, Check, Copy, Download, Pencil, Send, ShieldCheck, Trash2, X } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { QUOTE_TONES, describeRecurrence, quoteStatus } from "@/lib/status";
import { approveQuote, deleteQuote, duplicateQuote, sendQuote, sendQuoteToPortal, setQuoteStatus } from "@/features/sales/quote-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, DL, LinkButton, Notice, PageHeader, Table, td, th } from "@/components/ui";
import { EmailHistory } from "@/features/documents/email-history";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.quotes") };
}

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const q = await db.quote.findFirst({
    where: { id, companyId: ctx.companyId },
    include: { customer: true, property: true, serviceType: true, items: { orderBy: { sortOrder: "asc" } }, appointment: true, quoteRequest: { select: { id: true, number: true } } },
  });
  if (!q) notFound();
  const st = quoteStatus(q, today);
  const converted = q.status === "CONVERTED";
  // Portal quotes: a manager must approve before the customer can see or receive it.
  const portal = !!q.quoteRequest;
  const needsApproval = portal && !q.approvedAt && q.status === "DRAFT";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ href: "/quotes", label: t("nav.quotes") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("quotes.quoteNumber", { number: q.number })}
            <Badge tone={QUOTE_TONES[st]}>{t(`status.quote.${st}`)}</Badge>
          </span>
        }
        subtitle={
          <Link href={`/customers/${q.customerId}`} className="hover:underline">
            {q.customer.name}
          </Link>
        }
        actions={
          <>
            <LinkButton href={`/api/quotes/${q.id}/pdf`} variant="secondary" icon={Download} target="_blank">
              {t("common.downloadPdf")}
            </LinkButton>
            {!converted && (
              <LinkButton href={`/quotes/${q.id}/edit`} variant="secondary" icon={Pencil}>
                {t("common.edit")}
              </LinkButton>
            )}
          </>
        }
      />

      {portal && (
        <div className="mb-4">
          <Notice tone={needsApproval ? "warn" : q.status === "APPROVED" || converted ? "success" : "info"}>
            <span className="block">
              {t("qdoc.fromRequest")}{" "}
              <Link href={`/requests/${q.quoteRequest!.id}`} className="font-medium underline">
                {t("requests.requestNumber", { number: q.quoteRequest!.number })}
              </Link>
            </span>
            <span className="block">
              {q.approvedAt ? t("qdoc.approvedBy", { name: q.approvedByName ?? "—", date: fmt.dateTime(q.approvedAt) }) : t("qdoc.approvalRequired")}
              {q.sentAt && ` · ${t("qdoc.sentOn", { date: fmt.dateTime(q.sentAt) })}`}
            </span>
            {q.respondedAt && (
              <span className="block font-medium">
                {q.status === "REJECTED" ? t("qdoc.customerDeclined", { date: fmt.dateTime(q.respondedAt) }) : t("qdoc.customerAccepted", { date: fmt.dateTime(q.respondedAt) })}
                {q.responseNote && ` — “${q.responseNote}”`}
              </span>
            )}
          </Notice>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        {needsApproval && (
          <ActionButton action={approveQuote} fields={{ id: q.id }} icon={<ShieldCheck className="h-4 w-4" />} variant="primary" confirm={t("qdoc.approveConfirm", { total: fmt.money(q.totalCents) })}>
            {t("qdoc.approve")}
          </ActionButton>
        )}
        {portal && q.approvedAt && (q.status === "DRAFT" || q.status === "SENT") && (
          <ActionButton action={sendQuoteToPortal} fields={{ id: q.id }} icon={<Send className="h-4 w-4" />} variant="primary" confirm={t("qdoc.sendConfirm")}>
            {q.status === "SENT" ? t("qdoc.resend") : t("qdoc.send")}
          </ActionButton>
        )}
        {!converted && (!portal || q.approvedAt) && (
          <ActionButton action={sendQuote} fields={{ id: q.id }} icon={<Send className="h-4 w-4" />} variant={portal ? "secondary" : "primary"} confirm={q.customer.email ? t("quotes.sendConfirm", { email: q.customer.email }) : undefined}>
            {t("quotes.sendByEmail")}
          </ActionButton>
        )}
        {!converted && q.status !== "APPROVED" && (!portal || q.status === "SENT") && (
          <ActionButton action={setQuoteStatus} fields={{ id: q.id, status: "APPROVED" }} icon={<Check className="h-4 w-4" />}>
            {portal ? t("qdoc.recordAccepted") : t("quotes.markApproved")}
          </ActionButton>
        )}
        {!converted && q.status !== "REJECTED" && (!portal || q.status === "SENT") && (
          <ActionButton action={setQuoteStatus} fields={{ id: q.id, status: "REJECTED" }} icon={<X className="h-4 w-4" />} variant="danger">
            {portal ? t("qdoc.recordDeclined") : t("quotes.markRejected")}
          </ActionButton>
        )}
        {!converted && (!portal || q.status === "APPROVED") && (
          <LinkButton href={`/schedule/new?quoteId=${q.id}`} size="sm" variant={q.status === "APPROVED" ? "primary" : "secondary"} icon={CalendarCheck}>
            {t("quotes.convert")}
          </LinkButton>
        )}
        <ActionButton action={duplicateQuote} fields={{ id: q.id }} icon={<Copy className="h-4 w-4" />} variant="ghost">
          {t("quotes.duplicate")}
        </ActionButton>
      </div>

      {converted && q.appointment && (
        <div className="mb-6">
          <Notice tone="success">
            <Link href={`/schedule/${q.appointment.id}`} className="hover:underline">
              {t("quotes.convertedNotice", { date: fmt.date(q.appointment.date) })}
            </Link>
          </Notice>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card padded={false} title={t("quotes.servicesIncluded")}>
            <Table>
              <thead>
                <tr>
                  <th className={th}>{t("pdf.description")}</th>
                  <th className={`${th} text-right`}>{t("pdf.qty")}</th>
                  <th className={`${th} text-right`}>{t("pdf.unitPrice")}</th>
                  <th className={`${th} text-right`}>{t("pdf.amount")}</th>
                </tr>
              </thead>
              <tbody>
                {q.items.map((i) => (
                  <tr key={i.id}>
                    <td className={td}>
                      {i.description}
                      {i.kind !== "SERVICE" && <span className="ml-2 text-xs text-gray-500">{t(`quotes.kind.${i.kind}`)}</span>}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{fmt.number(i.quantity, 2)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmt.money(i.unitPriceCents)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmt.money(Math.round(i.quantity * i.unitPriceCents))}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="space-y-1.5 px-5 py-4 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">{t("pdf.subtotal")}</span>
                <span className="tabular-nums">{fmt.money(q.subtotalCents)}</span>
              </div>
              {q.discountCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">{t("pdf.discount")}</span>
                  <span className="tabular-nums">−{fmt.money(q.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold">
                <span>{t("pdf.estimatedTotal")}</span>
                <span className="tabular-nums">{fmt.money(q.totalCents)}</span>
              </div>
              {q.frequency !== "ONE_TIME" && <p className="text-right text-xs text-gray-500">{t("pdf.perVisit")}</p>}
            </div>
          </Card>
          <Card title={t("appointments.notes")}>
            <DL
              items={[
                { label: t("quotes.specialRequirements"), value: q.specialRequirements },
                { label: t("quotes.notesForCustomer"), value: q.notes },
              ]}
            />
          </Card>
          <EmailHistory companyId={ctx.companyId} relatedType="quote" relatedId={q.id} />
        </div>
        <div className="space-y-6">
          <Card title={t("quotes.summary")}>
            <DL
              items={[
                { label: t("quotes.cleaningType"), value: q.serviceType?.name },
                { label: t("appointments.frequency"), value: describeRecurrence(t, q) },
                { label: t("properties.serviceAddress"), value: q.property ? formatAddress(q.property) : null },
                {
                  label: t("properties.details"),
                  value: [
                    q.bedrooms != null && t("properties.bedroomsCount", { count: q.bedrooms }),
                    q.bathrooms != null && t("properties.bathroomsCount", { count: q.bathrooms }),
                    q.sizeSqft != null && t("properties.sqftCount", { count: q.sizeSqft }),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                },
                { label: t("qdoc.duration"), value: q.durationMin ? t("common.durationValue", { h: Math.floor(q.durationMin / 60), m: String(q.durationMin % 60).padStart(2, "0") }) : null },
                { label: t("pdf.issueDate"), value: fmt.date(q.issueDate) },
                { label: t("quotes.expiresAt"), value: fmt.date(q.expiresAt) },
                { label: t("quotes.documentLanguage"), value: LOCALE_NAMES[toLocale(q.customer.locale)] },
              ]}
            />
          </Card>
          {!converted && (
            <ActionButton action={deleteQuote} fields={{ id: q.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("quotes.deleteConfirm")}>
              {t("quotes.delete")}
            </ActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
