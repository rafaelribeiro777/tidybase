"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ExternalLink, Package, Pencil, ShoppingCart, Star, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { RETAILER_NAMES, type Retailer } from "@/features/supplies/supplies";
import { addToList, toggleFavorite } from "@/features/supplies/supply-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, EmptyState, LinkButton, buttonClass, cn } from "@/components/ui";

export type ProductRow = {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  retailer: string;
  packageSize: number | null;
  unit: string | null;
  priceCents: number | null;
  shippingCents: number | null;
  totalCents: number | null;
  unitCents: number | null;
  baseUnit: string | null;
  family: string | null;
  availability: string | null;
  url: string | null;
  imageUrl: string | null;
  verifiedAt: string | null;
  stale: boolean;
  source: string;
  favorite: boolean;
  best: boolean;
};

export function SupplyTable({ rows }: { rows: ProductRow[] }) {
  const { t, fmt } = useI18n();
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const retailerName = (r: string) => (r === "OTHER" ? t("supplies.otherRetailer") : RETAILER_NAMES[r as Retailer] ?? r);
  const unitPriceLabel = (r: ProductRow) =>
    r.unitCents == null ? "—" : t("supplies.perUnit", { price: fmt.unitMoney(r.unitCents), unit: t(`supplies.units.${r.baseUnit}`) });
  const precise = unitPriceLabel;
  // "1 item" but "3 items": only count-like units have a plural form.
  const pkgUnit = (u: string | null, size?: number | null) =>
    u && size !== 1 && ["count", "rolls", "sheets", "pack"].includes(u) ? t(`supplies.unitsPlural.${u}`) : t(`supplies.units.${u}`);

  if (!rows.length)
    return (
      <Card>
        <EmptyState
          icon={Package}
          title={t("supplies.empty")}
          text={t("supplies.emptyText")}
          action={<LinkButton href="/supplies/new">{t("supplies.addProduct")}</LinkButton>}
        />
      </Card>
    );

  const compareRows = rows.filter((r) => selected.includes(r.id));

  return (
    <div className="space-y-4">
      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-100 bg-brand-50 px-4 py-2 text-sm">
          <span className="text-brand-800">{t("supplies.selectedCount", { count: selected.length })}</span>
          <div className="flex gap-2">
            <button type="button" disabled={selected.length < 2} onClick={() => setComparing(true)} className={buttonClass("primary", "sm")}>
              {t("supplies.compare")}
            </button>
            <button type="button" onClick={() => setSelected([])} className={buttonClass("ghost", "sm")}>
              {t("common.clear")}
            </button>
          </div>
        </div>
      )}

      {comparing && compareRows.length > 1 && (
        <Card title={t("supplies.sideBySide")} actions={<button onClick={() => setComparing(false)} aria-label={t("common.close")} className="text-gray-400 hover:text-gray-700"><X className="h-4 w-4" /></button>}>
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(compareRows.length, 4)}, minmax(0, 1fr))` }}>
            {compareRows.slice(0, 4).map((r) => {
              const lowestTotal = Math.min(...compareRows.filter((x) => x.totalCents != null).map((x) => x.totalCents!));
              const sameFamily = compareRows.filter((x) => x.family === r.family && x.unitCents != null);
              const lowestUnit = Math.min(...sameFamily.map((x) => x.unitCents!));
              return (
                <div key={r.id} className="rounded-lg border border-gray-200 p-3 text-sm">
                  <p className="text-xs font-medium uppercase text-gray-500">{retailerName(r.retailer)}</p>
                  <p className="mt-1 font-medium text-gray-900">{r.name}</p>
                  <dl className="mt-3 space-y-1.5">
                    <div className="flex justify-between gap-2"><dt className="text-gray-500">{t("supplies.price")}</dt><dd className="tabular-nums">{fmt.money(r.priceCents)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-gray-500">{t("supplies.shipping")}</dt><dd className="tabular-nums">{r.shippingCents == null ? t("supplies.unknown") : fmt.money(r.shippingCents)}</dd></div>
                    <div className={cn("flex justify-between gap-2", r.totalCents === lowestTotal && "font-semibold text-emerald-700")}><dt>{t("supplies.total")}</dt><dd className="tabular-nums">{fmt.money(r.totalCents)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-gray-500">{t("supplies.package")}</dt><dd>{r.packageSize ? `${fmt.number(r.packageSize, 2)} ${pkgUnit(r.unit, r.packageSize)}` : "—"}</dd></div>
                    <div className={cn("flex justify-between gap-2", sameFamily.length > 1 && r.unitCents === lowestUnit && "font-semibold text-emerald-700")}><dt>{t("supplies.unitPrice")}</dt><dd className="tabular-nums">{precise(r)}</dd></div>
                  </dl>
                </div>
              );
            })}
          </div>
          {new Set(compareRows.map((r) => r.family)).size > 1 && <p className="mt-3 text-xs text-orange-700">{t("supplies.mixedUnits")}</p>}
        </Card>
      )}

      <Card padded={false}>
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 transition-colors hover:bg-cream/60 sm:flex-nowrap">
              <input
                type="checkbox"
                aria-label={t("supplies.selectToCompare")}
                checked={selected.includes(r.id)}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)))}
                className="mt-1 rounded border-gray-300 text-brand-600"
              />
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
                {r.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.imageUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
                ) : (
                  <Package className="h-5 w-5 text-gray-300" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-gray-900">{r.name}</p>
                  {r.best && <Badge tone="green">{t("supplies.bestValue")}</Badge>}
                  {r.source === "DEMO" && <Badge tone="ink">{t("supplies.demoPrice")}</Badge>}
                </div>
                <p className="text-xs text-gray-500">
                  {[r.brand, t(`supplies.categories.${r.category}`), retailerName(r.retailer), r.packageSize ? `${fmt.number(r.packageSize, 2)} ${pkgUnit(r.unit, r.packageSize)}` : null].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                  {r.availability && r.availability !== "UNKNOWN" && <span className={r.availability === "IN_STOCK" ? "text-emerald-700" : "text-red-600"}>{t(`supplies.availability.${r.availability}`)}</span>}
                  {r.verifiedAt ? (
                    <span className={cn("inline-flex items-center gap-1", r.stale && "text-orange-700")}>
                      {r.stale && <AlertTriangle className="h-3 w-3" />}
                      {t(r.source === "DEMO" ? "supplies.demoNote" : "supplies.checkedOn", { date: fmt.date(r.verifiedAt) })}
                    </span>
                  ) : (
                    <span>{t("supplies.noPrice")}</span>
                  )}
                </p>
              </div>
              <div className="w-full text-right sm:w-36">
                <p className="text-base font-semibold tabular-nums text-gray-900">{fmt.money(r.priceCents)}</p>
                <p className="text-xs text-gray-500">{unitPriceLabel(r)}</p>
                <p className="text-xs text-gray-500">
                  {r.shippingCents == null ? t("supplies.shippingUnknown") : r.shippingCents === 0 ? t("supplies.freeShipping") : t("supplies.plusShipping", { price: fmt.money(r.shippingCents) })}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <ActionButton action={toggleFavorite} fields={{ id: r.id }} variant="ghost" icon={<Star className={cn("h-4 w-4", r.favorite && "fill-brand-500 text-brand-600")} />}>
                  <span className="sr-only">{t("supplies.save")}</span>
                </ActionButton>
                <ActionButton action={addToList} fields={{ productId: r.id }} variant="ghost" icon={<ShoppingCart className="h-4 w-4" />}>
                  <span className="sr-only">{t("supplies.addToList")}</span>
                </ActionButton>
                <Link href={`/supplies/${r.id}/edit`} className={buttonClass("ghost", "sm")} aria-label={t("common.edit")}>
                  <Pencil className="h-4 w-4" />
                </Link>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")} aria-label={t("supplies.buy")}>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <p className="text-xs text-gray-500">{t("supplies.disclaimer")}</p>
    </div>
  );
}

