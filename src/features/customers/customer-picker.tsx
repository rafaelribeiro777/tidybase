"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import type { PickerData } from "@/features/customers/picker-data";
import { AddressFields } from "./address-fields";
import { FieldError, Input, Label, Select } from "@/components/form";
import { cn } from "@/components/ui";

type Customer = PickerData["customers"][number];
export type PropertyFacts = { bedrooms: number | null; bathrooms: number | null; sizeSqft: number | null };

/**
 * Pick an existing customer + saved property, or enter a new customer/address inline.
 * Emits customerMode/customerId/propertyMode/propertyId plus nc_* / np_* fields.
 */
export function CustomerPropertyPicker({
  customers,
  geocoding,
  defaultCustomerId,
  defaultPropertyId,
  onChange,
  requireProperty = true,
}: {
  customers: Customer[];
  geocoding: boolean;
  defaultCustomerId?: string;
  defaultPropertyId?: string;
  onChange?: (c: Customer | null, facts: PropertyFacts | null) => void;
  requireProperty?: boolean;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"existing" | "new">(customers.length ? "existing" : "new");
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [filter, setFilter] = useState("");
  const customer = customers.find((c) => c.id === customerId) ?? null;
  const [propertyId, setPropertyId] = useState(defaultPropertyId ?? customer?.properties[0]?.id ?? "");
  const [propMode, setPropMode] = useState<"existing" | "new">(customer && customer.properties.length === 0 ? "new" : "existing");

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const list = f ? customers.filter((c) => c.name.toLowerCase().includes(f) || c.email?.toLowerCase().includes(f)) : customers;
    // keep the selected customer visible
    if (customer && !list.includes(customer)) return [customer, ...list];
    return list;
  }, [customers, filter, customer]);

  function selectCustomer(id: string) {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id) ?? null;
    const p = c?.properties[0];
    setPropertyId(p?.id ?? "");
    setPropMode(c && c.properties.length === 0 ? "new" : "existing");
    onChange?.(c, p ? { bedrooms: p.bedrooms, bathrooms: p.bathrooms, sizeSqft: p.sizeSqft } : null);
  }

  function selectProperty(id: string) {
    setPropertyId(id);
    const p = customer?.properties.find((x) => x.id === id);
    onChange?.(customer, p ? { bedrooms: p.bedrooms, bathrooms: p.bathrooms, sizeSqft: p.sizeSqft } : null);
  }

  const tab = (m: "existing" | "new", label: string, current: string, set: (v: "existing" | "new") => void) => (
    <button
      type="button"
      onClick={() => {
        set(m);
        if (m === "new") onChange?.(null, null);
      }}
      className={cn("rounded-md px-3 py-1 text-sm font-medium", current === m ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900")}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div>
        {/* The hidden field sits inside this block: as the wrapper's first child it would pick up space-y margin. */}
        <input type="hidden" name="customerMode" value={mode} />
        <div className="mb-3 inline-flex rounded-lg bg-gray-100 p-1">
          {tab("existing", t("customers.existing"), mode, setMode)}
          {tab("new", t("customers.newCustomer"), mode, setMode)}
        </div>
        {/* Distinct keys so React never reuses the controlled search box as the uncontrolled name field. */}
        {mode === "existing" ? (
          <div key="existing-customer" className="grid gap-3 sm:grid-cols-2">
            <Input name="_customerFilter" label={t("common.search")} placeholder={t("customers.searchPlaceholder")} value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div>
              <Label required>{t("customers.customer")}</Label>
              <select
                name="customerId"
                value={customerId}
                onChange={(e) => selectCustomer(e.target.value)}
                className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              >
                <option value="">{t("customers.selectCustomer")}</option>
                {filtered.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.email ? ` · ${c.email}` : ""}
                  </option>
                ))}
              </select>
              <FieldError name="customerId" />
            </div>
          </div>
        ) : (
          <div key="new-customer" className="grid gap-4 sm:grid-cols-2">
            <Input name="nc_name" label={t("customers.fullName")} required wrapperClass="sm:col-span-2" />
            <Input name="nc_email" type="email" label={t("customers.email")} />
            <Input name="nc_phone" type="tel" label={t("customers.phone")} />
            <Select
              name="nc_locale"
              label={t("customers.language")}
              hint={t("customers.languageHint")}
              options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))}
            />
          </div>
        )}
      </div>

      {(mode === "new" || customer) && (
        <div className="border-t border-gray-100 pt-5">
          <input type="hidden" name="propertyMode" value={mode === "new" ? "new" : propMode} />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">
              {t("properties.serviceAddress")}
              {requireProperty && <span className="ml-0.5 text-red-600">*</span>}
            </h3>
            {mode === "existing" && customer && customer.properties.length > 0 && (
              <div className="inline-flex rounded-lg bg-gray-100 p-1">
                {tab("existing", t("properties.savedAddresses"), propMode, setPropMode)}
                {tab("new", t("properties.newAddress"), propMode, setPropMode)}
              </div>
            )}
          </div>
          {mode === "existing" && propMode === "existing" && customer ? (
            <div key="saved-address" className="space-y-2">
              {customer.properties.map((p) => (
                <label
                  key={p.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm",
                    propertyId === p.id ? "border-brand-500 bg-brand-50/50" : "border-gray-200 hover:bg-gray-50",
                  )}
                >
                  <input type="radio" name="propertyId" value={p.id} checked={propertyId === p.id} onChange={() => selectProperty(p.id)} className="mt-0.5 text-brand-600" />
                  <span>
                    {p.label && <span className="block font-medium text-gray-900">{p.label}</span>}
                    <span className="text-gray-700">{p.address}</span>
                    {(p.bedrooms != null || p.bathrooms != null || p.sizeSqft != null) && (
                      <span className="block text-xs text-gray-500">
                        {[
                          p.bedrooms != null && t("properties.bedroomsCount", { count: p.bedrooms }),
                          p.bathrooms != null && t("properties.bathroomsCount", { count: p.bathrooms }),
                          p.sizeSqft != null && t("properties.sqftCount", { count: p.sizeSqft }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                </label>
              ))}
              <FieldError name="propertyId" />
            </div>
          ) : (
            <div key="new-address" className="space-y-4">
              <AddressFields prefix="np_" geocoding={geocoding} required={requireProperty} />
              <div className="grid grid-cols-3 gap-4">
                <Input name="np_bedrooms" type="number" min={0} label={t("properties.bedrooms")} />
                <Input name="np_bathrooms" type="number" min={0} step="0.5" label={t("properties.bathrooms")} />
                <Input name="np_sizeSqft" type="number" min={0} label={t("properties.size")} />
              </div>
              <Input name="np_accessInstructions" label={t("properties.access")} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
