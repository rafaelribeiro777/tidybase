"use client";

import { Save, Trash2 } from "lucide-react";
import type { SupplyProduct } from "@prisma/client";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { RETAILERS, RETAILER_NAMES, SUPPLY_CATEGORIES, UNITS } from "@/features/supplies/supplies";
import { deleteProduct, saveProduct } from "@/features/supplies/supply-actions";
import { ActionButton, ActionForm, Input, Select, SubmitButton } from "@/components/form";
import { Card, Notice } from "@/components/ui";

export function ProductForm({ p, today }: { p?: SupplyProduct; today: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      {p?.source === "DEMO" && <Notice tone="warn">{t("supplies.editingDemo")}</Notice>}
      <ActionForm action={saveProduct} className="space-y-6">
        {p && <input type="hidden" name="id" value={p.id} />}
        <Card title={t("supplies.product")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input name="name" label={t("supplies.productName")} defaultValue={p?.name} required wrapperClass="sm:col-span-2" />
            <Input name="brand" label={t("supplies.brand")} defaultValue={p?.brand ?? ""} />
            <Select name="category" label={t("supplies.category")} defaultValue={p?.category ?? "ALL_PURPOSE"} options={SUPPLY_CATEGORIES.map((c) => ({ value: c, label: t(`supplies.categories.${c}`) }))} />
            <Input name="packageSize" label={t("supplies.packageSize")} inputMode="decimal" defaultValue={p?.packageSize ?? ""} hint={t("supplies.packageSizeHint")} />
            <Select name="unit" label={t("supplies.unit")} defaultValue={p?.unit ?? ""} placeholder="—" options={UNITS.map((u) => ({ value: u, label: t(`supplies.units.${u}`) }))} />
            <Input name="imageUrl" type="url" label={t("supplies.imageUrl")} defaultValue={p?.imageUrl ?? ""} wrapperClass="sm:col-span-2" />
          </div>
        </Card>
        <Card title={t("supplies.whereToBuy")}>
          <p className="mb-4 text-sm text-gray-500">{t("supplies.manualPriceHint")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select name="retailer" label={t("supplies.retailer")} defaultValue={p?.retailer ?? "WALMART"} options={RETAILERS.map((r) => ({ value: r, label: r === "OTHER" ? t("supplies.otherRetailer") : RETAILER_NAMES[r] }))} />
            <Input name="url" type="url" label={t("supplies.productLink")} defaultValue={p?.url ?? ""} />
            <Input name="price" label={t("supplies.price")} inputMode="decimal" defaultValue={centsToInput(p?.priceCents)} />
            <Input name="shipping" label={t("supplies.shipping")} inputMode="decimal" defaultValue={centsToInput(p?.shippingCents)} hint={t("supplies.shippingHint")} />
            <Select
              name="availability"
              label={t("supplies.availabilityLabel")}
              defaultValue={p?.availability ?? "UNKNOWN"}
              options={["UNKNOWN", "IN_STOCK", "OUT_OF_STOCK"].map((a) => ({ value: a, label: t(`supplies.availability.${a}`) }))}
            />
            <Input name="verifiedAt" type="date" label={t("supplies.verifiedAt")} defaultValue={p?.source === "DEMO" ? today : (p?.verifiedAt ?? today)} max={today} />
          </div>
        </Card>
        <div className="flex justify-between gap-2">
          <div />
          <SubmitButton icon={<Save className="h-4 w-4" />}>{t("common.save")}</SubmitButton>
        </div>
      </ActionForm>
      {p && (
        <ActionButton action={deleteProduct} fields={{ id: p.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("supplies.deleteConfirm")}>
          {t("supplies.delete")}
        </ActionButton>
      )}
    </div>
  );
}
