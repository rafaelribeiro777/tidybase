import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, CheckCheck, Download, Pencil, Send, Trash2, X } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { INVOICE_TONES, invoiceStatus } from "@/lib/status";
import { cancelInvoice, deleteInvoice, deletePayment, markInvoiceSent, sendInvoice } from "@/features/billing/invoice-actions";
import { reviewPaymentSubmission } from "@/features/portal/portal-admin-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, LinkButton, PageHeader, Table, td, th } from "@/components/ui";
import { EmailHistory } from "@/features/documents/email-history";
import { PaymentForm } from "./payment-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.invoices") };
}

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt, today, company } = ctx;
  const inv = await db.invoice.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      customer: { include: { properties: { take: 1, orderBy: { createdAt: "asc" } } } },
      items: { orderBy: { sortOrder: "asc" } },
      payments: { orderBy: { date: "desc" } },
      appointment: { include: { property: true } },
      paymentSubmissions: { where: { status: "PENDING" }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!inv) notFound();
  const st = invoiceStatus(inv, today);
  const balance = inv.totalCents - inv.paidCents;
  const editable = inv.status === "DRAFT" || inv.status === "SENT";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ href: "/invoices", label: t("nav.invoices") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("invoices.invoiceNumber", { number: inv.number })}
            <Badge tone={INVOICE_TONES[st]}>{t(`status.invoice.${st}`)}</Badge>
          </span>
        }
        subtitle={
          <Link href={`/customers/${inv.customerId}`} className="hover:underline">
            {inv.customer.name}
          </Link>
        }
        actions={
          <>
            <LinkButton href={`/api/invoices/${inv.id}/pdf`} variant="secondary" icon={Download} target="_blank">
              {t("common.downloadPdf")}
            </LinkButton>
            {editable && (
              <LinkButton href={`/invoices/${inv.id}/edit`} variant="secondary" icon={Pencil}>
                {t("common.edit")}
              </LinkButton>
            )}
          </>
        }
      />

      {inv.paymentSubmissions.map((s) => (
        <div key={s.id} className="mb-4 rounded-xl border border-orange-300 bg-orange-50 p-4 text-sm text-orange-950">
          <p className="font-semibold">{t("cadmin.payment.title", { amount: fmt.money(s.amountCents), method: s.methodKind === "ZELLE" ? "Zelle" : s.methodLabel })}</p>
          <p className="mt-1">
            {t("cadmin.payment.sentOn", { date: fmt.date(s.sentOn) })}
            {s.reference && ` · ${t("portal.payments.reference")}: ${s.reference}`}
          </p>
          {s.note && <p className="mt-1 whitespace-pre-line">“{s.note}”</p>}
          <p className="mt-1 text-xs text-orange-800">{t("cadmin.payment.checkFirst")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton action={reviewPaymentSubmission} fields={{ id: s.id, decision: "CONFIRM" }} variant="primary" icon={<CheckCheck className="h-4 w-4" />} confirm={t("cadmin.payment.confirmQuestion", { amount: fmt.money(s.amountCents) })}>
              {t("cadmin.payment.confirm")}
            </ActionButton>
            <ActionButton action={reviewPaymentSubmission} fields={{ id: s.id, decision: "REJECT" }} variant="danger" icon={<X className="h-4 w-4" />} confirm={t("cadmin.payment.rejectQuestion")}>
              {t("cadmin.payment.reject")}
            </ActionButton>
          </div>
        </div>
      ))}

      <div className="mb-6 flex flex-wrap items-start gap-2">
        {editable && (
          <ActionButton action={sendInvoice} fields={{ id: inv.id }} variant={inv.status === "DRAFT" ? "primary" : "secondary"} icon={<Send className="h-4 w-4" />} confirm={inv.customer.email ? t("invoices.sendConfirm", { email: inv.customer.email }) : undefined}>
            {inv.status === "DRAFT" ? t("invoices.sendByEmail") : t("invoices.resend")}
          </ActionButton>
        )}
        {inv.status === "DRAFT" && (
          <ActionButton action={markInvoiceSent} fields={{ id: inv.id }} icon={<CheckCheck className="h-4 w-4" />}>
            {t("invoices.markSent")}
          </ActionButton>
        )}
        {editable && balance > 0 && <PaymentForm invoiceId={inv.id} balanceCents={balance} today={today} primary={inv.status !== "DRAFT"} />}
        {editable && inv.paidCents === 0 && (
          <ActionButton action={cancelInvoice} fields={{ id: inv.id }} variant="danger" icon={<Ban className="h-4 w-4" />} confirm={t("invoices.cancelConfirm")}>
            {t("invoices.cancel")}
          </ActionButton>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Invoice preview */}
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-start gap-3">
                {company.logoPath && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${company.logoPath}`} alt="" className="h-12 w-12 rounded object-contain" />
                )}
                <div className="text-sm">
                  <p className="text-base font-semibold text-gray-900">{company.name}</p>
                  {company.street && <p className="text-gray-500">{formatAddress({ street: company.street, unit: company.unit, city: company.city ?? "", state: company.state ?? "", zip: company.zip ?? "" })}</p>}
                  <p className="text-gray-500">{[company.phone, company.email].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
              <div className="text-sm sm:text-right">
                <p className="text-xl font-semibold uppercase tracking-wide text-brand-700">{t("pdf.invoice")}</p>
                <p className="font-medium">#{inv.number}</p>
                <p className="text-gray-500">
                  {t("pdf.issueDate")}: {fmt.date(inv.issueDate)}
                </p>
                <p className="text-gray-500">
                  {t("pdf.dueDate")}: {fmt.date(inv.dueDate)}
                </p>
              </div>
            </div>
            <div className="mt-6 grid gap-4 border-t border-gray-100 pt-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{t("pdf.billTo")}</p>
                <p className="font-medium text-gray-900">{inv.customer.name}</p>
                {inv.customer.properties[0] && <p className="text-gray-600">{formatAddress(inv.customer.properties[0])}</p>}
                <p className="text-gray-600">{[inv.customer.email, inv.customer.phone].filter(Boolean).join(" · ")}</p>
              </div>
              {inv.appointment && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{t("pdf.serviceAddress")}</p>
                  <p className="text-gray-600">{formatAddress(inv.appointment.property)}</p>
                  <Link href={`/schedule/${inv.appointment.id}`} className="text-xs text-brand-700 hover:underline">
                    {t("invoices.linkedJob", { date: fmt.date(inv.appointment.date) })}
                  </Link>
                </div>
              )}
            </div>
            <div className="-mx-5 mt-6">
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
                  {inv.items.map((i) => (
                    <tr key={i.id}>
                      <td className={td}>{i.description}</td>
                      <td className={`${td} text-right tabular-nums`}>{fmt.number(i.quantity, 2)}</td>
                      <td className={`${td} text-right tabular-nums`}>{fmt.money(i.unitPriceCents)}</td>
                      <td className={`${td} text-right tabular-nums`}>{fmt.money(Math.round(i.quantity * i.unitPriceCents))}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <div className="ml-auto mt-4 max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">{t("pdf.subtotal")}</span>
                <span className="tabular-nums">{fmt.money(inv.subtotalCents)}</span>
              </div>
              {inv.discountCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">{t("pdf.discount")}</span>
                  <span className="tabular-nums">−{fmt.money(inv.discountCents)}</span>
                </div>
              )}
              {inv.taxCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">{t("pdf.tax", { rate: fmt.number(inv.taxRatePct, 2) })}</span>
                  <span className="tabular-nums">{fmt.money(inv.taxCents)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base font-semibold">
                <span>{t("pdf.total")}</span>
                <span className="tabular-nums">{fmt.money(inv.totalCents)}</span>
              </div>
              {inv.paidCents > 0 && (
                <>
                  <div className="flex justify-between text-gray-600">
                    <span>{t("pdf.paid")}</span>
                    <span className="tabular-nums">−{fmt.money(inv.paidCents)}</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>{t("pdf.balanceDue")}</span>
                    <span className="tabular-nums">{fmt.money(balance)}</span>
                  </div>
                </>
              )}
            </div>
            {inv.notes && <p className="mt-6 whitespace-pre-line border-t border-gray-100 pt-4 text-sm text-gray-700">{inv.notes}</p>}
            {company.paymentInstructions && (
              <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{t("pdf.paymentInstructions")}</p>
                <p className="whitespace-pre-line text-gray-700">{company.paymentInstructions}</p>
              </div>
            )}
          </Card>
          <EmailHistory companyId={ctx.companyId} relatedType="invoice" relatedId={inv.id} />
        </div>

        <div className="space-y-6">
          <Card title={t("invoices.paymentHistory")}>
            {inv.payments.length === 0 ? (
              <p className="text-sm text-gray-500">{t("invoices.noPayments")}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {inv.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium tabular-nums text-gray-900">{fmt.money(p.amountCents)}</p>
                      <p className="text-xs text-gray-500">
                        {fmt.date(p.date)} · {t(`payments.methods.${p.method}`)} · {t("invoices.recordedManually")}
                      </p>
                      {p.note && <p className="text-xs text-gray-600">{p.note}</p>}
                    </div>
                    <ActionButton action={deletePayment} fields={{ id: p.id }} variant="ghost" icon={<X className="h-4 w-4" />} confirm={t("invoices.removePaymentConfirm")}>
                      <span className="sr-only">{t("common.delete")}</span>
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 border-t border-gray-100 pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">{t("invoices.balance")}</span>
                <span className="font-semibold tabular-nums">{inv.status === "CANCELLED" ? "—" : fmt.money(balance)}</span>
              </div>
            </div>
          </Card>
          <Card title={t("invoices.details")}>
            <p className="text-sm text-gray-600">{t("invoices.documentLanguage", { language: LOCALE_NAMES[toLocale(inv.customer.locale)] })}</p>
            {inv.sentAt && <p className="mt-1 text-sm text-gray-600">{t("invoices.sentOn", { date: fmt.dateTime(inv.sentAt) })}</p>}
            <p className="mt-3 text-xs text-gray-500">{t("invoices.onlinePaymentsNote")}</p>
          </Card>
          {inv.status === "DRAFT" && inv.paidCents === 0 && (
            <ActionButton action={deleteInvoice} fields={{ id: inv.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("invoices.deleteConfirm")}>
              {t("invoices.delete")}
            </ActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
