import { CreditCard, Download, FileText, Landmark, Smartphone, Wallet } from "lucide-react";
import { requireCustomer } from "@/features/portal/customer-auth";
import { INVOICE_TONES, invoiceStatus } from "@/lib/status";
import { providerFor } from "@/features/billing/payments";
import { GATEWAY_METHODS, type PaymentMethodKind } from "@/features/portal/portal-constants";
import { listMyInvoices, listMyPayments, listPaymentMethods } from "@/features/portal/portal-data";
import { Badge, Card, EmptyState, Notice, buttonClass } from "@/components/ui";
import { ReportPayment } from "./report-payment";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.payments") };
}

const sectionTitle = "mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500";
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
          <h2 className={sectionTitle}>{t("portal.payments.outstanding")}</h2>
          {outstanding.length === 0 ? (
            <div className="rounded-2xl border border-gray-200/80 bg-white shadow-soft">
              <EmptyState icon={Wallet} title={t("portal.payments.allPaid")} />
            </div>
          ) : (
            <ul className="space-y-3">
              {outstanding.map((inv) => {
                const st = invoiceStatus(inv, c.today);
                const pending = inv.paymentSubmissions.reduce((s, p) => s + p.amountCents, 0);
                const balance = inv.totalCents - inv.paidCents;
                return (
                  <li key={inv.id} className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-soft">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">{t("invoices.invoiceNumber", { number: inv.number })}</p>
                        <p className="mt-0.5 text-sm text-gray-500">
                          {inv.appointment ? `${t("portal.payments.visitOn", { date: fmt.date(inv.appointment.date) })} · ` : ""}
                          {t("invoices.dueOn", { date: fmt.date(inv.dueDate) })}
                        </p>
                      </div>
                      <Badge tone={INVOICE_TONES[st]} className="shrink-0">{t(`portal.payments.invoiceStatus.${st}`)}</Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-gray-100 pt-4">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{t("portal.payments.balanceDue")}</p>
                        <p className="text-2xl font-semibold tabular-nums tracking-tight text-gray-900">{fmt.money(balance)}</p>
                      </div>
                      <a href={`/api/portal/documents/invoice/${inv.id}`} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                        <Download className="h-4 w-4" aria-hidden /> {t("portal.payments.viewInvoice")}
                      </a>
                    </div>
                    {inv.paymentSubmissions.map((p) => (
                      <p key={p.id} className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-900">
                        {t("portal.payments.awaitingConfirmation", { amount: fmt.money(p.amountCents), method: p.methodLabel === "ZELLE" ? "Zelle" : p.methodLabel, date: fmt.date(p.sentOn) })}
                      </p>
                    ))}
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
        <h2 className={sectionTitle}>{t("portal.payments.howToPay")}</h2>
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
                <li key={m.id} className="rounded-2xl border border-gray-200/80 bg-white p-4 shadow-soft">
                  <p className="flex items-center gap-3 font-semibold text-gray-900">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 ring-1 ring-inset ring-brand-100">
                      <Icon className="h-[1.125rem] w-[1.125rem] text-brand-600" aria-hidden />
                    </span>
                    {methodName(m)}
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
          <h2 className={sectionTitle}>{t("portal.payments.history")}</h2>
          {payments.length === 0 ? (
            <p className="rounded-2xl border border-gray-200/80 bg-white px-5 py-4 text-sm text-gray-500 shadow-soft">{t("portal.payments.noHistory")}</p>
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span>
                      <span className="block font-medium text-gray-900">{fmt.date(p.date)}</span>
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
        </section>
      )}

      {c.verified && invoices.some((i) => i.status === "PAID") && (
        <section>
          <h2 className={sectionTitle}>{t("portal.payments.paidInvoices")}</h2>
          <Card padded={false}>
            <ul className="divide-y divide-gray-100">
              {invoices
                .filter((i) => i.status === "PAID")
                .map((i) => (
                  <li key={i.id}>
                    <a
                      href={`/api/portal/documents/invoice/${i.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-gray-50"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <FileText className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                        <span className="truncate font-medium text-gray-900">{t("invoices.invoiceNumber", { number: i.number })}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums text-gray-700">{fmt.money(i.totalCents)}</span>
                        <Download className="h-4 w-4 text-brand-700" aria-label={t("portal.payments.viewInvoice")} />
                      </span>
                    </a>
                  </li>
                ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
