import Link from "next/link";
import { Bot, ClipboardList, ExternalLink, ImageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { requireCtx } from "@/lib/context";
import { REQUEST_STATUSES, REQUEST_TONES, requestStatus } from "@/features/portal/portal-constants";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Table, cn, td, th } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("requests.nav") };
}

const OPEN = ["NEW", "UNDER_REVIEW", "INFO_REQUIRED", "PRELIM_SENT", "APPROVED", "SENT"];

// Quote Requests submitted through the customer portal (Owner/Manager only).
export default async function QuoteRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: filter = "OPEN" } = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const rows = await db.quoteRequest.findMany({
    where: { companyId: ctx.companyId },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: {
      customer: { select: { name: true } },
      quote: { select: { status: true, expiresAt: true, totalCents: true } },
      estimates: { where: { status: { not: "SUPERSEDED" } }, orderBy: { createdAt: "desc" }, take: 1, select: { totalCents: true, source: true } },
      _count: { select: { photos: true, messages: { where: { author: "CUSTOMER", readAt: null } } } },
    },
  });
  const withStatus = rows.map((r) => ({ ...r, st: requestStatus(r, today) }));
  const shown = withStatus.filter((r) => (filter === "OPEN" ? OPEN.includes(r.st) : filter === "ALL" ? true : r.st === filter));
  const counts = Object.fromEntries(REQUEST_STATUSES.map((s) => [s, withStatus.filter((r) => r.st === s).length]));
  const portalUrl = `${appUrl()}/book/${ctx.company.slug}`;

  return (
    <div>
      <PageHeader title={t("requests.title")} subtitle={t("requests.subtitle")} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900">{t("requests.portalLink")}</p>
            <p className="truncate text-sm text-gray-500">{ctx.company.bookingEnabled ? portalUrl : t("bookings.disabled")}</p>
          </div>
          {ctx.company.bookingEnabled && (
            <div className="flex gap-2">
              <CopyButton value={portalUrl} label={t("bookings.copyLink")} />
              <LinkButton href={`/book/${ctx.company.slug}`} variant="secondary" size="sm" icon={ExternalLink} target="_blank">
                {t("bookings.preview")}
              </LinkButton>
            </div>
          )}
        </div>
      </Card>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {["OPEN", ...REQUEST_STATUSES, "ALL"].map((s) => (
          <Link
            key={s}
            href={`/requests?status=${s}`}
            className={cn("shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition", filter === s ? "border-ink bg-ink text-white shadow-soft" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50")}
          >
            {s === "OPEN" ? t("requests.filterOpen") : s === "ALL" ? t("common.all") : t(`requests.status.${s}`)}
            {s !== "OPEN" && s !== "ALL" && counts[s] > 0 && <span className="ml-1 opacity-70">{counts[s]}</span>}
          </Link>
        ))}
      </div>
      <Card padded={false}>
        {shown.length === 0 ? (
          <EmptyState icon={ClipboardList} title={t("requests.empty")} text={t("requests.emptyText")} />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>#</th>
                <th className={th}>{t("customers.customer")}</th>
                <th className={`${th} hidden md:table-cell`}>{t("requests.what")}</th>
                <th className={`${th} hidden sm:table-cell`}>{t("requests.received")}</th>
                <th className={`${th} text-right`}>{t("requests.price")}</th>
                <th className={`${th} hidden sm:table-cell`}>{t("customers.status")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className={td}>
                    <Link href={`/requests/${r.id}`} className="font-medium text-gray-900 hover:underline">
                      {r.number}
                    </Link>
                  </td>
                  <td className={td}>
                    <Link href={`/requests/${r.id}`} className="font-medium text-gray-900 hover:text-brand-700 hover:underline">
                      {r.contactName}
                    </Link>
                    <span className="ml-2 inline-flex items-center gap-2 text-xs text-gray-500">
                      {r._count.photos > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <ImageIcon className="h-3 w-3" /> {r._count.photos}
                        </span>
                      )}
                      {r._count.messages > 0 && <Badge tone="orange">{t("requests.newReplies", { count: r._count.messages })}</Badge>}
                    </span>
                    <span className="mt-1 block sm:hidden">
                      <Badge tone={REQUEST_TONES[r.st]}>{t(`requests.status.${r.st}`)}</Badge>
                    </span>
                  </td>
                  <td className={`${td} hidden text-gray-600 md:table-cell`}>
                    {t(`portal.cleaningTypes.${r.cleaningType}`)} · {t(`portal.frequencies.${r.frequency}`)}
                  </td>
                  <td className={`${td} hidden whitespace-nowrap text-gray-600 sm:table-cell`}>{fmt.dateTime(r.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>
                    {r.quote ? (
                      fmt.money(r.quote.totalCents)
                    ) : r.estimates[0] ? (
                      <span className="inline-flex items-center gap-1 text-gray-500">
                        {r.estimates[0].source === "AI" && <Bot className="h-3.5 w-3.5 text-brand-600" />}~{fmt.money(r.estimates[0].totalCents)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className={`${td} hidden whitespace-nowrap sm:table-cell`}>
                    <Badge tone={REQUEST_TONES[r.st]}>{t(`requests.status.${r.st}`)}</Badge>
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
