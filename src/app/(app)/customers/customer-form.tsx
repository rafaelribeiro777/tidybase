"use client";

import { Save } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { centsToInput } from "@/lib/format";
import { saveCustomer } from "@/features/customers/customer-actions";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { AddressFields } from "@/features/customers/address-fields";
import { Card } from "@/components/ui";

export type CustomerInitial = {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  locale?: string;
  serviceTypeId?: string | null;
  standardPriceCents?: number | null;
  notes?: string | null;
};

export function CustomerForm({
  initial,
  serviceTypes,
  geocoding,
  defaultLocale,
}: {
  initial?: CustomerInitial;
  serviceTypes: { id: string; name: string }[];
  geocoding: boolean;
  defaultLocale: string;
}) {
  const { t } = useI18n();
  const isNew = !initial?.id;
  return (
    <ActionForm action={saveCustomer} className="space-y-6">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <Card title={t("customers.personal")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="name" label={t("customers.fullName")} defaultValue={initial?.name} required wrapperClass="sm:col-span-2" autoFocus={isNew} />
          <Input name="email" type="email" label={t("customers.email")} defaultValue={initial?.email ?? ""} />
          <Input name="phone" type="tel" label={t("customers.phone")} defaultValue={initial?.phone ?? ""} />
          <Select
            name="locale"
            label={t("customers.language")}
            hint={t("customers.languageHint")}
            defaultValue={initial?.locale ?? defaultLocale}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))}
          />
        </div>
      </Card>

      {isNew && (
        <Card title={t("customers.firstProperty")}>
          <p className="mb-4 text-sm text-gray-500">{t("customers.firstPropertyHint")}</p>
          <AddressFields prefix="np_" geocoding={geocoding} required={false} />
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Input name="np_bedrooms" type="number" min={0} label={t("properties.bedrooms")} />
            <Input name="np_bathrooms" type="number" min={0} step="0.5" label={t("properties.bathrooms")} />
            <Input name="np_sizeSqft" type="number" min={0} label={t("properties.size")} />
            <Textarea name="np_accessInstructions" label={t("properties.access")} wrapperClass="sm:col-span-2" rows={2} />
            <Textarea name="np_petsNotes" label={t("properties.pets")} rows={2} />
          </div>
        </Card>
      )}

      <Card title={t("customers.business")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            name="serviceTypeId"
            label={t("customers.defaultService")}
            defaultValue={initial?.serviceTypeId ?? ""}
            placeholder={t("common.none")}
            options={serviceTypes.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Input
            name="standardPrice"
            label={t("customers.standardPrice")}
            hint={t("customers.standardPriceHint")}
            inputMode="decimal"
            defaultValue={centsToInput(initial?.standardPriceCents)}
          />
          <Textarea name="notes" label={t("customers.internalNotes")} defaultValue={initial?.notes ?? ""} wrapperClass="sm:col-span-2" />
        </div>
      </Card>

      <div className="flex justify-end">
        <SubmitButton icon={<Save className="h-4 w-4" />} size="lg">
          {isNew ? t("customers.add") : t("common.saveChanges")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
