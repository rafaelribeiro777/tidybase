import Link from "next/link";
import { ExternalLink, FilePlus2, FileText, Inbox } from "lucide-react";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { requireCtx } from "@/lib/context";
import { BOOKING_TONES, QUOTE_TONES, describeRecurrence, quoteStatus } from "@/lib/status";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Table, Tabs, td, th, cn } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.quotes") };
}

export default async function QuotesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const tab = sp.tab === "requests" ? "requests" : "quotes";
  const pendingCount = await db.bookingRequest.count({ where: { companyId: ctx.companyId, status: "PENDING" } });
  // Booking requests came from the earlier anonymous booking form; new requests arrive under Quote Requests.
  const hasBookings = tab === "requests" || (await db.bookingRequest.count({ where: { companyId: ctx.companyId } })) > 0;
  const bookingUrl = `${appUrl()}/book/${ctx.company.slug}`;

  return (
    <div>
      <PageHeader
        title={t("nav.quotes")}
        subtitle={t("quotes.subtitle")}
        actions={
          <LinkButton href="/quotes/new" icon={FilePlus2}>
            {t("quotes.create")}
          </LinkButton>
        }
      />
      {hasBookings && <Tabs
        active={tab}
        tabs={[
          { key: "quotes", href: "/quotes", label: t("quotes.tab") },
          {
            key: "requests",
            href: "/quotes?tab=requests",
            label: (
              <span className="flex items-center gap-2">
                {t("bookings.tab")}
                {pendingCount > 0 && <span className="rounded-full bg-orange-100 px-1.5 text-xs font-semibold text-orange-800">{pendingCount}</span>}
              </span>
            ),
          },
        ]}
      />}
      {tab === "quotes" ? <QuotesList sp={sp} /> : <RequestsList sp={sp} bookingUrl={bookingUrl} enabled={ctx.company.bookingEnabled} />}
    </div>
  );

  async function QuotesList({ sp }: { sp: Record<string, string | undefined> }) {
    const filter = sp.status ?? "";
    const quotes = await db.quote.findMany({
      where: { companyId: ctx.companyId },
      include: { customer: { select: { name: true } }, serviceType: { select: { name: true } } },
      orderBy: { number: "desc" },
    });
    const rows = quotes.map((q) => ({ ...q, st: quoteStatus(q, today) })).filter((q) => !filter || q.st === filter);
    const statuses = ["DRAFT", "SENT", "APPROVED", "REJECTED", "CONVERTED", "EXPIRED"];
    return (
      <>
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {["", ...statuses].map((s) => (
            <Link
              key={s || "all"}
              href={s ? `/quotes?status=${s}` : "/quotes"}
              className={cn("shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition", filter === s ? "border-ink bg-ink text-white shadow-soft" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50")}
            >
              {s ? t(`status.quote.${s}`) : t("common.all")}
            </Link>
          ))}
        </div>
        <Card padded={false}>
          {rows.length === 0 ? (
            <EmptyState icon={FileText} title={t("quotes.empty")} text={t("quotes.emptyText")} action={<LinkButton href="/quotes/new" icon={FilePlus2}>{t("quotes.create")}</LinkButton>} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>{t("customers.customer")}</th>
                  <th className={`${th} hidden md:table-cell`}>{t("quotes.cleaningType")}</th>
                  <th className={`${th} hidden sm:table-cell`}>{t("quotes.expiresAt")}</th>
                  <th className={`${th} text-right`}>{t("pdf.total")}</th>
                  <th className={th}>{t("customers.status")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((q) => (
                  <tr key={q.id} className="hover:bg-gray-50">
                    <td className={td}>
                      <Link href={`/quotes/${q.id}`} className="font-medium text-gray-900 hover:underline">
                        {q.number}
                      </Link>
                    </td>
                    <td className={td}>
                      <Link href={`/quotes/${q.id}`} className="font-medium text-gray-900 hover:text-brand-700 hover:underline">
                        {q.customer.name}
                      </Link>
                    </td>
                    <td className={`${td} hidden text-gray-600 md:table-cell`}>
                      {q.serviceType?.name ?? "—"} · {describeRecurrence(t, q)}
                    </td>
                    <td className={`${td} hidden whitespace-nowrap text-gray-600 sm:table-cell`}>{fmt.date(q.expiresAt)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmt.money(q.totalCents)}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      <Badge tone={QUOTE_TONES[q.st]}>{t(`status.quote.${q.st}`)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </>
    );
  }

  async function RequestsList({ sp, bookingUrl, enabled }: { sp: Record<string, string | undefined>; bookingUrl: string; enabled: boolean }) {
    const filter = sp.status ?? "PENDING";
    const requests = await db.bookingRequest.findMany({
      where: { companyId: ctx.companyId, ...(filter !== "ALL" ? { status: filter } : {}) },
      include: { serviceType: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return (
      <>
        <Card className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">{t("bookings.yourLink")}</p>
              <p className="truncate text-sm text-gray-500">{enabled ? bookingUrl : t("bookings.disabled")}</p>
            </div>
            {enabled && (
              <div className="flex gap-2">
                <CopyButton value={bookingUrl} label={t("bookings.copyLink")} />
                <LinkButton href={`/book/${ctx.company.slug}`} variant="secondary" size="sm" icon={ExternalLink} target="_blank">
                  {t("bookings.preview")}
                </LinkButton>
              </div>
            )}
          </div>
        </Card>
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {["PENDING", "APPROVED", "DECLINED", "ALL"].map((s) => (
            <Link
              key={s}
              href={`/quotes?tab=requests&status=${s}`}
              className={cn("shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition", filter === s ? "border-ink bg-ink text-white shadow-soft" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50")}
            >
              {s === "ALL" ? t("common.all") : t(`status.booking.${s}`)}
            </Link>
          ))}
        </div>
        <Card padded={false}>
          {requests.length === 0 ? (
            <EmptyState icon={Inbox} title={t("bookings.empty")} text={t("bookings.emptyText")} />
          ) : (
            <ul className="divide-y divide-gray-100">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link href={`/quotes/requests/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-gray-50">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{r.name}</p>
                      <p className="truncate text-sm text-gray-500">
                        {r.serviceType?.name ?? "—"} · {t(`frequency.${r.frequency}`)} · {r.street}, {r.city}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-gray-600">{t("bookings.prefers", { date: fmt.date(r.preferredDate) })}</span>
                      <Badge tone={BOOKING_TONES[r.status]}>{t(`status.booking.${r.status}`)}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </>
    );
  }
}
