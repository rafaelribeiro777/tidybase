"use client";

import { useMemo, useState } from "react";
import { Save } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { discountPct, servicePriceCents } from "@/features/sales/pricing";
import type { PickerData } from "@/features/customers/picker-data";
import { createAppointment, updateAppointment } from "@/features/scheduling/appointment-actions";
import { ActionForm, Input, Label, Select, SubmitButton, Textarea } from "@/components/form";
import { CustomerPropertyPicker, type PropertyFacts } from "@/features/customers/customer-picker";
import { Card, cn } from "@/components/ui";

export type AppointmentInitial = {
  id?: string;
  customerId?: string;
  propertyId?: string;
  serviceTypeId?: string | null;
  date: string;
  startTime: string;
  durationMin: number;
  priceCents?: number | null;
  cleanerIds: string[];
  instructions?: string | null;
  internalNotes?: string | null;
  frequency: string;
  interval: number;
  intervalUnit: string;
  endDate?: string | null;
  quoteId?: string;
  bookingId?: string;
};

const DURATIONS = Array.from({ length: 20 }, (_, i) => (i + 1) * 30);

export function AppointmentForm({
  data,
  initial,
  mode,
  isSeries,
  fixedCustomer,
}: {
  data: PickerData;
  initial: AppointmentInitial;
  mode: "create" | "edit";
  isSeries?: boolean;
  fixedCustomer?: { name: string; properties: { id: string; label: string | null; address: string }[] };
}) {
  const { t, fmt } = useI18n();
  // Pre-fill from a pre-selected customer/property (e.g. "Schedule cleaning" on a customer profile).
  const initCustomer = data.customers.find((c) => c.id === initial.customerId);
  const initProp = initCustomer?.properties.find((p) => p.id === initial.propertyId) ?? initCustomer?.properties[0];
  const initFacts: PropertyFacts | null = initProp ? { bedrooms: initProp.bedrooms, bathrooms: initProp.bathrooms, sizeSqft: initProp.sizeSqft } : null;
  const initSt = initial.serviceTypeId ?? initCustomer?.serviceTypeId ?? data.serviceTypes[0]?.id ?? "";
  const initSuggested = (() => {
    if (initial.priceCents != null) return initial.priceCents;
    if (initCustomer?.standardPriceCents != null) return initCustomer.standardPriceCents;
    const s = data.serviceTypes.find((x) => x.id === initSt);
    if (!s) return null;
    const v = Math.round(servicePriceCents(s, initFacts ?? {}) * (1 - discountPct(data.discounts, initial.frequency) / 100));
    return v > 0 ? v : null;
  })();
  const [serviceTypeId, setServiceTypeId] = useState(initSt);
  const [facts, setFacts] = useState<PropertyFacts | null>(initFacts);
  const [customerStd, setCustomerStd] = useState<number | null>(initCustomer?.standardPriceCents ?? null);
  const [price, setPrice] = useState(initSuggested != null ? centsToInput(initSuggested) : "");
  const [priceTouched, setPriceTouched] = useState(initial.priceCents != null);
  const [duration, setDuration] = useState(initial.durationMin);
  const [frequency, setFrequency] = useState(initial.frequency);
  const [scope, setScope] = useState<"THIS" | "FUTURE" | "ALL">("THIS");

  const st = data.serviceTypes.find((s) => s.id === serviceTypeId);
  const suggested = useMemo(() => {
    if (customerStd != null) return customerStd;
    if (!st) return null;
    const base = servicePriceCents(st, facts ?? {});
    const pct = discountPct(data.discounts, frequency);
    return Math.round(base * (1 - pct / 100));
  }, [st, facts, customerStd, frequency, data.discounts]);

  function maybeAutofill(next: number | null) {
    if (!priceTouched && next != null && next > 0) setPrice(centsToInput(next));
  }

  const showRecurrence = mode === "create" || (isSeries && scope !== "THIS");
  const action = mode === "create" ? createAppointment : updateAppointment;

  return (
    <ActionForm action={action} className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.quoteId && <input type="hidden" name="quoteId" value={initial.quoteId} />}
      {initial.bookingId && <input type="hidden" name="bookingId" value={initial.bookingId} />}

      {mode === "edit" && isSeries && (
        <Card title={t("appointments.editWhich")}>
          <input type="hidden" name="scope" value={scope} />
          <div className="grid gap-2 sm:grid-cols-3">
            {(["THIS", "FUTURE", "ALL"] as const).map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setScope(s)}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-left text-sm",
                  scope === s ? "border-brand-500 bg-brand-50 text-brand-800" : "border-gray-200 text-gray-700 hover:bg-gray-50",
                )}
              >
                <span className="block font-medium">{t(`appointments.scope.${s}`)}</span>
                <span className="text-xs text-gray-500">{t(`appointments.scopeHint.${s}`)}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card title={t("appointments.customerAndAddress")}>
        {fixedCustomer ? (
          <div className="space-y-4">
            <p className="text-sm">
              <span className="text-gray-500">{t("customers.customer")}: </span>
              <span className="font-medium text-gray-900">{fixedCustomer.name}</span>
            </p>
            <Select
              name="propertyId"
              label={t("properties.serviceAddress")}
              defaultValue={initial.propertyId}
              options={fixedCustomer.properties.map((p) => ({ value: p.id, label: p.label ? `${p.label} — ${p.address}` : p.address }))}
            />
          </div>
        ) : (
          <CustomerPropertyPicker
            customers={data.customers}
            geocoding={data.geocoding}
            defaultCustomerId={initial.customerId}
            defaultPropertyId={initial.propertyId}
            onChange={(c, f) => {
              setFacts(f);
              setCustomerStd(c?.standardPriceCents ?? null);
              if (c?.serviceTypeId) setServiceTypeId(c.serviceTypeId);
              const std = c?.standardPriceCents ?? null;
              if (std != null) maybeAutofill(std);
              else if (st) maybeAutofill(Math.round(servicePriceCents(st, f ?? {}) * (1 - discountPct(data.discounts, frequency) / 100)));
            }}
          />
        )}
      </Card>

      <Card title={t("appointments.details")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            name="serviceTypeId"
            label={t("appointments.service")}
            value={serviceTypeId}
            wrapperClass="sm:col-span-2"
            onChange={(e) => {
              setServiceTypeId(e.target.value);
              const next = data.serviceTypes.find((s) => s.id === e.target.value);
              if (next) {
                if (mode === "create") setDuration(next.defaultDurationMin);
                if (customerStd == null) maybeAutofill(Math.round(servicePriceCents(next, facts ?? {}) * (1 - discountPct(data.discounts, frequency) / 100)));
              }
            }}
            placeholder={t("common.none")}
            options={data.serviceTypes.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Input name="date" type="date" label={t("appointments.date")} defaultValue={initial.date} required />
          <Input name="startTime" type="time" label={t("appointments.startTime")} defaultValue={initial.startTime} required step={900} />
          <Select
            name="durationMin"
            label={t("appointments.duration")}
            value={String(duration)}
            onChange={(e) => setDuration(Number(e.target.value))}
            options={Array.from(new Set([...DURATIONS, duration]))
              .sort((a, b) => a - b)
              .map((m) => ({ value: String(m), label: t("common.durationValue", { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") }) }))}
          />
          <div>
            <Input
              name="price"
              label={t("appointments.price")}
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setPriceTouched(true);
              }}
              required
            />
            {suggested != null && suggested > 0 && centsToInput(suggested) !== price && (
              <button type="button" onClick={() => setPrice(centsToInput(suggested))} className="mt-1 text-xs text-brand-700 hover:underline">
                {t("appointments.useSuggested", { price: fmt.money(suggested) })}
              </button>
            )}
            {st && suggested === 0 && <p className="mt-1 text-xs text-gray-500">{t("appointments.noRatesYet")}</p>}
          </div>
        </div>

        <div className="mt-5">
          <Label>{t("appointments.cleaners")}</Label>
          {data.cleaners.length === 0 ? (
            <p className="text-sm text-gray-500">
              {t("appointments.noCleaners")}{" "}
              <a href="/team"className="text-brand-700 hover:underline">
                {t("appointments.addCleaners")}
              </a>
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {data.cleaners.map((c) => (
                <label key={c.id} className="cursor-pointer">
                  <input type="checkbox" name="cleanerIds" value={c.id} defaultChecked={initial.cleanerIds.includes(c.id)} className="peer sr-only" />
                  <span className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 peer-checked:border-brand-500 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.name}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      </Card>

      {showRecurrence ? (
        <Card title={t("appointments.repeat")}>
          <div className="grid gap-4 sm:grid-cols-4">
            <Select
              name="frequency"
              label={t("appointments.frequency")}
              value={frequency}
              onChange={(e) => {
                setFrequency(e.target.value);
                if (customerStd == null && st) maybeAutofill(Math.round(servicePriceCents(st, facts ?? {}) * (1 - discountPct(data.discounts, e.target.value) / 100)));
              }}
              options={(mode === "create" ? ["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"] : ["WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"]).map((f) => ({
                value: f,
                label: t(`frequency.${f}`),
              }))}
            />
            {frequency === "CUSTOM" && (
              <>
                <Input name="interval" type="number" min={1} max={52} label={t("appointments.every")} defaultValue={initial.interval || 1} />
                <Select
                  name="intervalUnit"
                  label={t("appointments.unit")}
                  defaultValue={initial.intervalUnit || "WEEK"}
                  options={["DAY", "WEEK", "MONTH"].map((u) => ({ value: u, label: t(`appointments.units.${u}`) }))}
                />
              </>
            )}
            {frequency !== "ONE_TIME" && (
              <Input name="endDate" type="date" label={t("appointments.endDate")} hint={t("appointments.endDateHint")} defaultValue={initial.endDate ?? ""} />
            )}
          </div>
          {frequency !== "ONE_TIME" && <p className="mt-3 text-xs text-gray-500">{t("appointments.recurringHint")}</p>}
        </Card>
      ) : (
        <input type="hidden" name="frequency" value="ONE_TIME" />
      )}

      <Card title={t("appointments.notes")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Textarea name="instructions" label={t("appointments.instructions")} hint={t("appointments.instructionsHint")} defaultValue={initial.instructions ?? ""} />
          <Textarea name="internalNotes" label={t("appointments.internalNotes")} hint={t("appointments.internalNotesHint")} defaultValue={initial.internalNotes ?? ""} />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <SubmitButton icon={<Save className="h-4 w-4" />} size="lg">
          {mode === "create" ? t("appointments.create") : t("common.saveChanges")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
