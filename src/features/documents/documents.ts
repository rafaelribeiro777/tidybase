// Customer-facing documents (PDF + email text). Always rendered in the CUSTOMER's preferred
// language, regardless of the owner's interface language.
import { db } from "@/lib/db";
import { formatAddress } from "@/features/customers/geocode";
import { createTranslator } from "@/lib/i18n/translate";
import { makeFormatters } from "@/lib/format";
import { renderDocumentPdf } from "@/features/documents/pdf";
import { describeRecurrence, invoiceStatus, quoteStatus } from "@/lib/status";
import { todayIn } from "@/lib/dates";
import type { Company } from "@prisma/client";

export async function invoicePdf(companyId: string, id: string) {
  const inv = await db.invoice.findFirst({
    where: { id, companyId },
    include: { company: true, customer: { include: { properties: { take: 1, orderBy: { createdAt: "asc" } } } }, items: { orderBy: { sortOrder: "asc" } }, appointment: { include: { property: true } } },
  });
  if (!inv) return null;
  const locale = inv.customer.locale;
  const t = createTranslator(locale);
  const fmt = makeFormatters(locale, inv.company.currency, inv.company.timezone);
  const st = invoiceStatus(inv, todayIn(inv.company.timezone));
  const totals = [{ label: t("pdf.subtotal"), cents: inv.subtotalCents }];
  if (inv.discountCents) totals.push({ label: t("pdf.discount"), cents: -inv.discountCents });
  if (inv.taxCents) totals.push({ label: t("pdf.tax", { rate: fmt.number(inv.taxRatePct, 2) }), cents: inv.taxCents });
  const allTotals: { label: string; cents: number; strong?: boolean }[] = [...totals, { label: t("pdf.total"), cents: inv.totalCents, strong: true }];
  if (inv.paidCents) {
    allTotals.push({ label: t("pdf.paid"), cents: -inv.paidCents });
    allTotals.push({ label: t("pdf.balanceDue"), cents: inv.totalCents - inv.paidCents, strong: true });
  }
  const billAddr = inv.customer.properties[0];
  const bytes = await renderDocumentPdf({
    kind: "invoice",
    locale,
    company: inv.company,
    number: inv.number,
    statusLabel: t(`status.invoice.${st}`),
    meta: [
      { label: t("pdf.issueDate"), value: fmt.date(inv.issueDate) },
      { label: t("pdf.dueDate"), value: fmt.date(inv.dueDate) },
      ...(inv.appointment ? [{ label: t("pdf.serviceDate"), value: fmt.date(inv.appointment.date) }] : []),
    ],
    billTo: { name: inv.customer.name, email: inv.customer.email, phone: inv.customer.phone, address: billAddr ? formatAddress(billAddr) : null },
    serviceAddress: inv.appointment ? formatAddress(inv.appointment.property) : null,
    items: inv.items,
    totals: allTotals,
    notes: inv.notes,
    paymentInstructions: inv.company.paymentInstructions,
  });
  return { bytes, filename: `${t("pdf.invoice")}-${inv.number}.pdf`, invoice: inv };
}

export async function quotePdf(companyId: string, id: string) {
  const q = await db.quote.findFirst({
    where: { id, companyId },
    include: { company: true, customer: true, property: true, serviceType: true, items: { orderBy: { sortOrder: "asc" } } },
  });
  if (!q) return null;
  const locale = q.customer.locale;
  const t = createTranslator(locale);
  const fmt = makeFormatters(locale, q.company.currency, q.company.timezone);
  const st = quoteStatus(q, todayIn(q.company.timezone));
  const totals: { label: string; cents: number; strong?: boolean }[] = [{ label: t("pdf.subtotal"), cents: q.subtotalCents }];
  if (q.discountCents) totals.push({ label: t("pdf.discount"), cents: -q.discountCents });
  totals.push({ label: t("pdf.estimatedTotal"), cents: q.totalCents, strong: true });
  const facts = [
    q.bedrooms != null && t("properties.bedroomsCount", { count: q.bedrooms }),
    q.bathrooms != null && t("properties.bathroomsCount", { count: q.bathrooms }),
    q.sizeSqft != null && t("properties.sqftCount", { count: q.sizeSqft }),
  ].filter(Boolean);
  const notes = [
    `${t("pdf.frequency")}: ${describeRecurrence(t, q)}${q.frequency !== "ONE_TIME" ? ` (${t("pdf.perVisit")})` : ""}`,
    facts.length ? `${t("pdf.property")}: ${facts.join(" · ")}` : "",
    q.durationMin ? `${t("qdoc.duration")}: ${t("common.durationValue", { h: Math.floor(q.durationMin / 60), m: String(q.durationMin % 60).padStart(2, "0") })}` : "",
    q.specialRequirements ? `${t("pdf.specialRequirements")}: ${q.specialRequirements}` : "",
    q.notes ?? "",
    q.terms ? `${t("qdoc.terms")}:\n${q.terms}` : "",
    t("pdf.quoteDisclaimer", { date: fmt.date(q.expiresAt) }),
  ]
    .filter(Boolean)
    .join("\n\n");
  const bytes = await renderDocumentPdf({
    kind: "quote",
    locale,
    company: q.company,
    number: q.number,
    statusLabel: t(`status.quote.${st}`),
    meta: [
      { label: t("pdf.issueDate"), value: fmt.date(q.issueDate) },
      { label: t("pdf.validUntil"), value: fmt.date(q.expiresAt) },
    ],
    billTo: { name: q.customer.name, email: q.customer.email, phone: q.customer.phone },
    serviceAddress: q.property ? formatAddress(q.property) : null,
    items: q.items,
    totals,
    notes,
  });
  return { bytes, filename: `${t("pdf.quote")}-${q.number}.pdf`, quote: q };
}

/** Plain-text email bodies in the recipient's language. */
export function emailText(
  kind: "invoice" | "quote" | "bookingReceived" | "bookingConfirmed" | "bookingDeclined" | "ownerNewBooking",
  locale: string,
  company: Company,
  vars: Record<string, string | number>,
) {
  const t = createTranslator(locale);
  const v = { company: company.name, ...vars };
  const signature = [company.name, company.phone, company.email].filter(Boolean).join("\n");
  return {
    subject: t(`emailTemplates.${kind}.subject`, v),
    text: `${t(`emailTemplates.${kind}.body`, v)}\n\n${signature}`,
  };
}
