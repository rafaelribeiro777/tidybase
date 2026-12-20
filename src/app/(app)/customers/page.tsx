import Link from "next/link";
import { Search, UserPlus, Users } from "lucide-react";
import { containsText, db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { Badge, Card, EmptyState, LinkButton, PageHeader, Table, td, th } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.customers") };
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const q = (sp.q ?? "").trim();
  const archived = sp.show === "archived";
  const serviceTypeId = sp.service || "";

  const [customers, serviceTypes, openInvoices, upcoming] = await Promise.all([
    db.customer.findMany({
      where: {
        companyId: ctx.companyId,
        archived,
        ...(serviceTypeId ? { serviceTypeId } : {}),
        ...(q
          ? {
              OR: [
                { name: containsText(q) },
                { email: containsText(q) },
                { phone: containsText(q) },
                { properties: { some: { OR: [{ street: containsText(q) }, { city: containsText(q) }, { zip: containsText(q) }] } } },
              ],
            }
          : {}),
      },
      include: { properties: { take: 1, orderBy: { createdAt: "asc" } }, serviceType: true, series: { where: { active: true }, select: { id: true } } },
      orderBy: { name: "asc" },
    }),
    db.serviceType.findMany({ where: { companyId: ctx.companyId }, orderBy: { sortOrder: "asc" } }),
    db.invoice.findMany({ where: { companyId: ctx.companyId, status: "SENT" }, select: { customerId: true, totalCents: true, paidCents: true } }),
    db.appointment.findMany({
      where: { companyId: ctx.companyId, date: { gte: today }, status: "SCHEDULED" },
      select: { customerId: true, date: true },
      orderBy: { date: "asc" },
    }),
  ]);
  const balance = new Map<string, number>();
  for (const i of openInvoices) balance.set(i.customerId, (balance.get(i.customerId) ?? 0) + i.totalCents - i.paidCents);
  const nextVisit = new Map<string, string>();
  for (const a of upcoming) if (!nextVisit.has(a.customerId)) nextVisit.set(a.customerId, a.date);

  return (
    <div>
      <PageHeader
        title={t("nav.customers")}
        subtitle={t("customers.subtitle")}
        actions={
          <LinkButton href="/customers/new" icon={UserPlus}>
            {t("customers.add")}
          </LinkButton>
        }
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" action="/customers">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
          <input
            name="q"
            defaultValue={q}
            placeholder={t("customers.searchPlaceholder")}
            className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-sm shadow-soft focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </div>
        <select name="service" defaultValue={serviceTypeId} className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white pl-3 pr-8 text-sm shadow-soft sm:flex-none" aria-label={t("appointments.service")}>
          <option value="">{t("customers.allServices")}</option>
          {serviceTypes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select name="show" defaultValue={archived ? "archived" : ""} className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white pl-3 pr-8 text-sm shadow-soft sm:flex-none" aria-label={t("customers.status")}>
          <option value="">{t("customers.active")}</option>
          <option value="archived">{t("customers.archivedList")}</option>
        </select>
        <button className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-white shadow-soft hover:bg-gray-800">{t("common.search")}</button>
      </form>

      <Card padded={false}>
        {customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={q ? t("customers.noResults") : t("customers.empty")}
            text={q ? undefined : t("customers.emptyText")}
            action={
              !q && (
                <LinkButton href="/customers/new" icon={UserPlus}>
                  {t("customers.add")}
                </LinkButton>
              )
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>{t("customers.name")}</th>
                <th className={`${th} hidden md:table-cell`}>{t("properties.serviceAddress")}</th>
                <th className={`${th} hidden lg:table-cell`}>{t("appointments.service")}</th>
                <th className={`${th} hidden sm:table-cell`}>{t("customers.nextVisit")}</th>
                <th className={`${th} text-right`}>{t("customers.balance")}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800 sm:flex" aria-hidden>
                        {c.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/customers/${c.id}`} className="font-medium text-gray-900 hover:text-brand-700 hover:underline">
                          {c.name}
                        </Link>
                        <p className="text-xs text-gray-500">
                          {[c.phone, c.email].filter(Boolean).join(" · ") || "—"}
                          {c.locale !== ctx.locale && <span className="ml-1">· {LOCALE_NAMES[toLocale(c.locale)]}</span>}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} hidden text-gray-600 md:table-cell`}>{c.properties[0] ? formatAddress(c.properties[0]) : "—"}</td>
                  <td className={`${td} hidden lg:table-cell`}>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-gray-700">{c.serviceType?.name ?? "—"}</span>
                      {c.series.length > 0 && <Badge tone="ink">{t("appointments.recurring")}</Badge>}
                    </span>
                  </td>
                  <td className={`${td} hidden whitespace-nowrap text-gray-600 sm:table-cell`}>{nextVisit.get(c.id) ? fmt.date(nextVisit.get(c.id)!) : "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>
                    {balance.get(c.id) ? <span className="font-medium text-orange-700">{fmt.money(balance.get(c.id))}</span> : <span className="text-gray-400">—</span>}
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
