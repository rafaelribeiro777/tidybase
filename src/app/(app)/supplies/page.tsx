import { ExternalLink, PackagePlus, Search } from "lucide-react";
import { containsText, db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { diffDays } from "@/lib/dates";
import { RETAILERS, RETAILER_NAMES, SUPPLY_CATEGORIES, liveProvidersConfigured, retailerSearchLinks, totalPrice, unitPrice } from "@/features/supplies/supplies";
import { Card, LinkButton, Notice, PageHeader } from "@/components/ui";
import { SupplyTable, type ProductRow } from "./supply-table";
import { ShoppingList } from "./shopping-list";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.supplies") };
}

export default async function SuppliesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today, companyId } = ctx;
  const q = (sp.q ?? "").trim();
  const category = SUPPLY_CATEGORIES.includes(sp.category as never) ? sp.category! : "";
  const retailer = RETAILERS.includes(sp.retailer as never) ? sp.retailer! : "";
  const sort = sp.sort === "total" || sp.sort === "name" ? sp.sort : "unit";
  const saved = sp.saved === "1";

  const [products, list, expenses] = await Promise.all([
    db.supplyProduct.findMany({
      where: {
        companyId,
        ...(category ? { category } : {}),
        ...(retailer ? { retailer } : {}),
        ...(saved ? { favorite: true } : {}),
        ...(q ? { OR: [{ name: containsText(q) }, { brand: containsText(q) }] } : {}),
      },
    }),
    db.shoppingListItem.findMany({ where: { companyId }, include: { product: true }, orderBy: [{ purchased: "asc" }, { createdAt: "asc" }] }),
    db.expense.findMany({ where: { companyId, date: { gte: today.slice(0, 8) + "01" } }, orderBy: { date: "desc" }, take: 10 }),
  ]);

  const rows: ProductRow[] = products.map((p) => {
    const up = unitPrice(p.priceCents, p.packageSize, p.unit);
    return {
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      retailer: p.retailer,
      packageSize: p.packageSize,
      unit: p.unit,
      priceCents: p.priceCents,
      shippingCents: p.shippingCents,
      totalCents: totalPrice(p.priceCents, p.shippingCents),
      unitCents: up?.cents ?? null,
      baseUnit: up?.baseUnit ?? null,
      family: up?.family ?? null,
      availability: p.availability,
      url: p.url,
      imageUrl: p.imageUrl,
      verifiedAt: p.verifiedAt,
      stale: p.verifiedAt ? diffDays(p.verifiedAt, today) > 30 : false,
      source: p.source,
      favorite: p.favorite,
      best: false,
    };
  });
  // "Best value" = lowest unit price within the same category and unit family.
  const bestBy = new Map<string, ProductRow>();
  for (const r of rows) {
    if (r.unitCents == null) continue;
    const key = `${r.category}:${r.family}`;
    const cur = bestBy.get(key);
    if (!cur || r.unitCents < cur.unitCents!) bestBy.set(key, r);
  }
  for (const r of bestBy.values()) if (rows.filter((x) => x.category === r.category && x.family === r.family && x.unitCents != null).length > 1) r.best = true;

  const nullsLast = (a: number | null, b: number | null) => (a == null ? 1 : b == null ? -1 : a - b);
  rows.sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name) : sort === "total" ? nullsLast(a.totalCents, b.totalCents) : a.category === b.category ? nullsLast(a.unitCents, b.unitCents) : a.category.localeCompare(b.category),
  );

  const live = liveProvidersConfigured();
  const searchTerm = q || (category ? t(`supplies.categories.${category}`) : t("supplies.defaultSearch"));
  const monthExpenses = expenses.reduce((s, e) => s + e.amountCents, 0);

  return (
    <div>
      <PageHeader
        title={t("nav.supplies")}
        subtitle={t("supplies.subtitle")}
        actions={
          <LinkButton href="/supplies/new" icon={PackagePlus}>
            {t("supplies.addProduct")}
          </LinkButton>
        }
      />

      <div className="mb-4">
        <Notice tone={live.length ? "success" : "info"}>
          {live.length ? t("supplies.liveConnected", { list: live.map((p) => RETAILER_NAMES[p.retailer]).join(", ") }) : t("supplies.liveNotConnected")}
        </Notice>
      </div>

      <form action="/supplies" className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input name="q" defaultValue={q} placeholder={t("supplies.searchPlaceholder")} className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm shadow-sm" />
        </div>
        <select name="category" defaultValue={category} className="rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm" aria-label={t("supplies.category")}>
          <option value="">{t("supplies.allCategories")}</option>
          {SUPPLY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`supplies.categories.${c}`)}
            </option>
          ))}
        </select>
        <select name="retailer" defaultValue={retailer} className="rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm" aria-label={t("supplies.retailer")}>
          <option value="">{t("supplies.allRetailers")}</option>
          {RETAILERS.map((r) => (
            <option key={r} value={r}>
              {r === "OTHER" ? t("supplies.otherRetailer") : RETAILER_NAMES[r]}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={sort} className="rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-sm" aria-label={t("supplies.sort")}>
          <option value="unit">{t("supplies.sortUnit")}</option>
          <option value="total">{t("supplies.sortTotal")}</option>
          <option value="name">{t("supplies.sortName")}</option>
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
          <input type="checkbox" name="saved" value="1" defaultChecked={saved} className="rounded border-gray-300 text-brand-600" />
          {t("supplies.savedOnly")}
        </label>
        <button className="h-9 rounded-lg bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800">{t("common.search")}</button>
      </form>

      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-gray-500">{t("supplies.checkLive", { term: searchTerm })}</span>
        {retailerSearchLinks(searchTerm).map((l) => (
          <a key={l.retailer} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-3 py-1 text-gray-700 hover:border-brand-500 hover:text-brand-700">
            {l.name} <ExternalLink className="h-3 w-3" />
          </a>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-4">
        <div className="xl:col-span-3">
          <SupplyTable rows={rows} />
        </div>
        <div className="space-y-6">
          <ShoppingList
            items={list.map((i) => ({
              id: i.id,
              name: i.name,
              quantity: i.quantity,
              purchased: i.purchased,
              priceCents: i.product?.priceCents ?? null,
              retailer: i.product?.retailer ?? null,
              url: i.product?.url ?? null,
            }))}
          />
          <Card title={t("supplies.expensesMonth")}>
            <p className="text-2xl font-semibold tabular-nums">{fmt.money(monthExpenses)}</p>
            <p className="mb-3 text-xs text-gray-500">{t("supplies.expensesHint")}</p>
            <ul className="space-y-1.5 text-sm">
              {expenses.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span className="truncate text-gray-600">{e.description}</span>
                  <span className="tabular-nums">{fmt.money(e.amountCents)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
