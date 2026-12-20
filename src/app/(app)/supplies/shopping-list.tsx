"use client";

import { Check, Plus, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { RETAILER_NAMES, type Retailer } from "@/features/supplies/supplies";
import { addExpense, addToList, clearPurchased, removeListItem, togglePurchased, updateListItem } from "@/features/supplies/supply-actions";
import { ActionButton, ActionForm, Input } from "@/components/form";
import { Card, buttonClass, cn } from "@/components/ui";

type Item = { id: string; name: string; quantity: number; purchased: boolean; priceCents: number | null; retailer: string | null; url: string | null };

export function ShoppingList({ items }: { items: Item[] }) {
  const { t, fmt } = useI18n();
  const open = items.filter((i) => !i.purchased);
  const estimate = open.reduce((s, i) => s + (i.priceCents ?? 0) * i.quantity, 0);
  const unknown = open.some((i) => i.priceCents == null);
  return (
    <Card title={t("supplies.shoppingList")} actions={items.some((i) => i.purchased) ? <ActionButton action={clearPurchased} variant="ghost">{t("supplies.clearPurchased")}</ActionButton> : undefined}>
      {items.length === 0 && <p className="mb-3 text-sm text-gray-500">{t("supplies.listEmpty")}</p>}
      <ul className="-mx-1 divide-y divide-gray-100">
        {items.map((i) => (
          <li key={i.id} className="flex items-start gap-2.5 px-1 py-2.5 text-sm">
            <ActionButton action={togglePurchased} fields={{ id: i.id }} variant="ghost" className={cn("mt-0.5 !h-5 !w-5 shrink-0 !p-0 rounded border", i.purchased ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600" : "border-gray-300")} icon={i.purchased ? <Check className="h-3.5 w-3.5" /> : null}>
              <span className="sr-only">{t("supplies.markPurchased")}</span>
            </ActionButton>
            <div className="min-w-0 flex-1">
              <p className={cn("break-words font-medium leading-snug text-gray-900", i.purchased && "font-normal text-gray-400 line-through")}>{i.name}</p>
              {/* Store, price and quantity share one line under the name so the name gets the full width. */}
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-gray-500">
                {i.retailer && (
                  <span>
                    {i.url ? (
                      <a href={i.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {RETAILER_NAMES[i.retailer as Retailer] ?? i.retailer}
                      </a>
                    ) : (
                      RETAILER_NAMES[i.retailer as Retailer] ?? i.retailer
                    )}
                    {i.priceCents != null && ` · ${fmt.money(i.priceCents)}`}
                  </span>
                )}
                {!i.purchased && (
                  <ActionForm action={updateListItem} silent className="ml-auto flex items-center gap-1">
                    <input type="hidden" name="id" value={i.id} />
                    <span aria-hidden>×</span>
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      defaultValue={i.quantity}
                      aria-label={t("pdf.qty")}
                      onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                      className="w-11 rounded-md border border-gray-300 px-1 py-0.5 text-right text-sm tabular-nums text-gray-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                  </ActionForm>
                )}
              </div>
            </div>
            <ActionButton action={removeListItem} fields={{ id: i.id }} variant="ghost" className="!px-1.5 text-gray-400 hover:text-red-600" icon={<X className="h-3.5 w-3.5" />}>
              <span className="sr-only">{t("common.delete")}</span>
            </ActionButton>
          </li>
        ))}
      </ul>
      <ActionForm action={addToList} resetOnSuccess className="mt-2 flex gap-2">
        <input name="name" placeholder={t("supplies.addItemPlaceholder")} aria-label={t("supplies.addItemPlaceholder")} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
        <button className={buttonClass("secondary", "sm")} aria-label={t("common.add")}>
          <Plus className="h-4 w-4" />
        </button>
      </ActionForm>
      {open.length > 0 && (
        <p className="mt-3 border-t border-gray-100 pt-3 text-sm">
          {t("supplies.estimatedTotal")}: <span className="font-semibold tabular-nums">{fmt.money(estimate)}</span>
          {unknown && <span className="block text-xs text-gray-500">{t("supplies.someUnknown")}</span>}
        </p>
      )}
      <details className="mt-4 border-t border-gray-100 pt-3">
        <summary className="cursor-pointer text-sm font-medium text-gray-700">{t("supplies.recordPurchase")}</summary>
        <ActionForm action={addExpense} resetOnSuccess className="mt-3 space-y-2">
          <Input name="description" label={t("supplies.purchaseDescription")} required />
          <div className="grid grid-cols-2 gap-2">
            <Input name="amount" label={t("invoices.amount")} inputMode="decimal" required />
            <Input name="date" type="date" label={t("invoices.paymentDate")} />
          </div>
          <button className={buttonClass("secondary", "sm", "w-full")}>{t("common.save")}</button>
        </ActionForm>
      </details>
    </Card>
  );
}
