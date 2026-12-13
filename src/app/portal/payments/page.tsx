import { CreditCard, Download, Landmark, Smartphone, Wallet } from "lucide-react";
import { requireCustomer } from "@/features/portal/customer-auth";
import { INVOICE_TONES, invoiceStatus } from "@/lib/status";
import { providerFor } from "@/features/billing/payments";
import { GATEWAY_METHODS, type PaymentMethodKind } from "@/features/portal/portal-constants";
import { listMyInvoices, listMyPayments, listPaymentMethods } from "@/features/portal/portal-data";
import { Badge, Card, EmptyState, Notice } from "@/components/ui";
import { ReportPayment } from "./report-payment";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.payments") };
}

const ICONS = { ZELLE: Landmark, CARD: CreditCard, APPLE_PAY: Smartphone, IN_APP: Wallet, OTHER: Wallet } as const;

export default async function MyPaymentsPage() {
  const c = await requireCustomer();
  const { t, fmt } = c;
  const [methods, invoices, payments] = await Promise.all([listPaymentMethods(c.companyId), listMyInvoices(c), listMyPayments(c)]);
  const manual = methods.filter((m) => m.kind === "ZELLE" || m.kind === "OTHER");
  const outstanding = invoices.filter((i) => i.status === "SENT" && i.totalCents > i.paidCents);
  const methodName = (m: { kind: string; label: string | null }) => (m.kind === "OTHER" ? (m.label ?? t("portal.payments.methods.OTHER")) : t(`portal.payments.methods.${m.kind}`));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.payments")}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("portal.payments.subtitle")}</p>
      </div>

      {!c.verified && <Notice tone="warn">{t("portal.pending.payments", { company: c.company.name })}</Notice>}

      {c.verified && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.payments.outstanding")}</h2>
          {outstanding.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white">
              <EmptyState icon={Wallet} title={t("portal.payments.allPaid")} />
            </div>
          ) : (
            <ul className="space-y-3">
              {outstanding.map((inv) => {
                const st = invoiceStatus(inv, c.today);
                const pending = inv.paymentSubmissions.reduce((s, p) => s + p.amountCents, 0);
                const balance = inv.totalCents - inv.paidCents;
                return (
                  <li key={inv.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-soft">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-gray-900">{t("invoices.invoiceNumber", { number: inv.number })}</p>
                        <p className="text-sm text-gray-500">
                          {inv.appointment ? `${t("portal.payments.visitOn", { date: fmt.date(inv.appointment.date) })} · ` : ""}
                          {t("invoices.dueOn", { date: fmt.date(inv.dueDate) })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-semibold tabular-nums text-gray-900">{fmt.money(balance)}</p>
                        <Badge tone={INVOICE_TONES[st]}>{t(`portal.payments.invoiceStatus.${st}`)}</Badge>
                      </div>
                    </div>
                    {inv.paymentSubmissions.map((p) => (
                      <p key={p.id} className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-900">
                        {t("portal.payments.awaitingConfirmation", { amount: fmt.money(p.amountCents), method: p.methodLabel === "ZELLE" ? "Zelle" : p.methodLabel, date: fmt.date(p.sentOn) })}
                      </p>
                    ))}
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <a href={`/api/portal/documents/invoice/${inv.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                        <Download className="h-4 w-4" /> {t("portal.payments.viewInvoice")}
                      </a>
                    </div>
                    {manual.length > 0 && balance - pending > 0 && (
                      <div className="mt-3">
                        <ReportPayment invoiceId={inv.id} maxCents={balance - pending} today={c.today} methods={manual.map((m) => ({ id: m.id, label: methodName(m) }))} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.payments.howToPay")}</h2>
        {methods.length === 0 ? (
          <Card>
            <p className="text-sm text-gray-600">{c.company.paymentInstructions || t("portal.payments.noMethods", { company: c.company.name })}</p>
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {methods.map((m) => {
              const Icon = ICONS[m.kind as keyof typeof ICONS] ?? Wallet;
              const gateway = GATEWAY_METHODS.includes(m.kind as PaymentMethodKind);
              const online = gateway && providerFor(m.kind as PaymentMethodKind);
              return (
                <li key={m.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-soft">
                  <p className="flex items-center gap-2 font-medium text-gray-900">
                    <Icon className="h-5 w-5 text-brand-600" /> {methodName(m)}
                  </p>
                  {gateway ? (
                    <p className="mt-2 text-sm text-gray-600">{online ? t("portal.payments.onlineReady") : t("portal.payments.notOnlineYet", { company: c.company.name })}</p>
                  ) : (
                    <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{m.instructions}</p>
                  )}
                  {m.instructions && gateway && <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{m.instructions}</p>}
                </li>
              );
            })}
          </ul>
        )}
        {c.company.paymentInstructions && methods.length > 0 && <p className="mt-3 whitespace-pre-line text-sm text-gray-600">{c.company.paymentInstructions}</p>}
        <p className="mt-3 text-xs text-gray-500">{t("portal.payments.manualNote")}</p>
      </section>

      {c.verified && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.payments.history")}</h2>
          {payments.length === 0 ? (
            <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-500">{t("portal.payments.noHistory")}</p>
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span>
                      <span className="block text-gray-900">{fmt.date(p.date)}</span>
                      <span className="block text-xs text-gray-500">
                        {t(`payments.methods.${p.method}`)} · {t("invoices.invoiceNumber", { number: p.invoice.number })}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-gray-900">{fmt.money(p.amountCents)}</span>
                      <Badge tone="green">{t("portal.payments.confirmed")}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {invoices.some((i) => i.status === "PAID") && (
            <ul className="mt-3 space-y-1 text-sm">
              {invoices
                .filter((i) => i.status === "PAID")
                .map((i) => (
                  <li key={i.id}>
                    <a href={`/api/portal/documents/invoice/${i.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                      <Download className="h-3.5 w-3.5" /> {t("invoices.invoiceNumber", { number: i.number })} · {fmt.money(i.totalCents)} · {t("portal.payments.invoiceStatus.PAID")}
                    </a>
                  </li>
                ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
