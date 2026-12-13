import Link from "next/link";
import { ReceiptText, Search } from "lucide-react";
import { containsText, db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { INVOICE_TONES, invoiceStatus } from "@/lib/status";
import { getFinancials } from "@/features/billing/finance";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Stat, Table, td, th, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.invoices") };
}

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const filter = sp.status ?? "";
  const q = (sp.q ?? "").trim();
  const [invoices, fin] = await Promise.all([
    db.invoice.findMany({
      where: { companyId: ctx.companyId, ...(q ? { customer: { name: containsText(q) } } : {}) },
      include: { customer: { select: { name: true } } },
      orderBy: { number: "desc" },
    }),
    getFinancials(ctx.companyId, today),
  ]);
  const rows = invoices.map((i) => ({ ...i, st: invoiceStatus(i, today) })).filter((i) => !filter || i.st === filter || (filter === "SENT" && i.st === "OVERDUE"));

  return (
    <div>
      <PageHeader
        title={t("nav.invoices")}
        subtitle={t("invoices.subtitle")}
        actions={
          <LinkButton href="/invoices/new" icon={ReceiptText}>
            {t("invoices.create")}
          </LinkButton>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("dashboard.outstanding")} value={fmt.money(fin.outstanding)} hint={t("dashboard.invoicesCount", { count: fin.outstandingCount })} />
        <Stat label={t("status.invoice.OVERDUE")} value={fmt.money(fin.overdueCents)} hint={t("dashboard.invoicesCount", { count: fin.overdueCount })} tone={fin.overdueCount ? "warn" : "default"} />
        <Stat label={t("dashboard.revenueMonth")} value={fmt.money(fin.revenueMonth)} />
        <Stat label={t("dashboard.paidInvoices")} value={fin.paidCount} hint={fmt.money(fin.paidCents)} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["", "DRAFT", "SENT", "OVERDUE", "PAID", "CANCELLED"].map((s) => (
            <Link
              key={s || "all"}
              href={s ? `/invoices?status=${s}` : "/invoices"}
              className={cn("rounded-full border px-3 py-1 text-sm", filter === s ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}
            >
              {s ? t(`status.invoice.${s}`) : t("common.all")}
            </Link>
          ))}
        </div>
        <form action="/invoices" className="relative">
          {filter && <input type="hidden" name="status" value={filter} />}
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input name="q" defaultValue={q} placeholder={t("invoices.searchPlaceholder")} className="w-56 rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm" />
        </form>
      </div>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon={ReceiptText} title={t("invoices.empty")} text={t("invoices.emptyText")} action={<LinkButton href="/invoices/new">{t("invoices.create")}</LinkButton>} />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>#</th>
                <th className={th}>{t("customers.customer")}</th>
                <th className={`${th} hidden sm:table-cell`}>{t("pdf.issueDate")}</th>
                <th className={`${th} hidden md:table-cell`}>{t("pdf.dueDate")}</th>
                <th className={`${th} text-right`}>{t("pdf.total")}</th>
                <th className={`${th} hidden text-right md:table-cell`}>{t("invoices.balance")}</th>
                <th className={th}>{t("customers.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} className="hover:bg-gray-50">
                  <td className={td}>
                    <Link href={`/invoices/${i.id}`} className="font-medium text-gray-900 hover:underline">
                      {i.number}
                    </Link>
                  </td>
                  <td className={td}>
                    <Link href={`/invoices/${i.id}`} className="hover:underline">
                      {i.customer.name}
                    </Link>
                  </td>
                  <td className={`${td} hidden text-gray-600 sm:table-cell`}>{fmt.date(i.issueDate)}</td>
                  <td className={`${td} hidden text-gray-600 md:table-cell`}>{fmt.date(i.dueDate)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmt.money(i.totalCents)}</td>
                  <td className={`${td} hidden text-right tabular-nums md:table-cell`}>
                    {i.st === "CANCELLED" ? "—" : fmt.money(i.totalCents - i.paidCents)}
                  </td>
                  <td className={td}>
                    <Badge tone={INVOICE_TONES[i.st]}>{t(`status.invoice.${i.st}`)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
