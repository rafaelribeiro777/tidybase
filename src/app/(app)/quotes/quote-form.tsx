"use client";

import { useMemo, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput, parseMoneyToCents } from "@/lib/format";
import { discountPct, servicePriceCents } from "@/features/sales/pricing";
import type { PickerData } from "@/features/customers/picker-data";
import { saveQuote } from "@/features/sales/quote-actions";
import { ActionForm, Checkbox, FieldError, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { CustomerPropertyPicker } from "@/features/customers/customer-picker";
import { Card, buttonClass } from "@/components/ui";

type Item = { kind: "SERVICE" | "ADDON" | "CUSTOM"; description: string; quantity: number; unitPriceCents: number };

export type QuoteInitial = {
  id?: string;
  customerId?: string;
  propertyId?: string | null;
  serviceTypeId?: string | null;
  frequency: string;
  interval?: number;
  intervalUnit?: string;
  bedrooms?: number | null;
  bathrooms?: number | null;
  sizeSqft?: number | null;
  durationMin?: number | null;
  specialRequirements?: string | null;
  notes?: string | null;
  terms?: string | null;
  expiresAt: string;
  discountCents?: number;
  items?: Item[];
};

export function QuoteForm({
  data,
  initial,
  fixedCustomer,
}: {
  data: PickerData;
  initial: QuoteInitial;
  fixedCustomer?: { name: string; properties: { id: string; label: string | null; address: string }[] };
}) {
  const { t, fmt } = useI18n();
  const init = initial.items ?? [];
  const [serviceTypeId, setServiceTypeId] = useState(initial.serviceTypeId ?? data.serviceTypes[0]?.id ?? "");
  const [frequency, setFrequency] = useState(initial.frequency);
  const [beds, setBeds] = useState(initial.bedrooms?.toString() ?? "");
  const [baths, setBaths] = useState(initial.bathrooms?.toString() ?? "");
  const [sqft, setSqft] = useState(initial.sizeSqft?.toString() ?? "");
  const initService = init.find((i) => i.kind === "SERVICE");
  const [servicePrice, setServicePrice] = useState(initService ? centsToInput(initService.unitPriceCents) : "");
  const [serviceTouched, setServiceTouched] = useState(!!initService);
  const [addons, setAddons] = useState<string[]>(
    data.addOns.filter((a) => init.some((i) => i.kind === "ADDON" && i.description === a.name)).map((a) => a.id),
  );
  const [custom, setCustom] = useState<{ description: string; price: string; quantity: string }[]>(
    init.filter((i) => i.kind === "CUSTOM").map((i) => ({ description: i.description, price: centsToInput(i.unitPriceCents), quantity: String(i.quantity) })),
  );
  const [discount, setDiscount] = useState(initial.discountCents ? centsToInput(initial.discountCents) : "");
  const [discountTouched, setDiscountTouched] = useState(!!initial.id);
  const [duration, setDuration] = useState(
    initial.durationMin?.toString() ?? data.serviceTypes.find((s) => s.id === serviceTypeId)?.defaultDurationMin.toString() ?? "",
  );

  const st = data.serviceTypes.find((s) => s.id === serviceTypeId);
  const calcService = st
    ? servicePriceCents(st, { bedrooms: Number(beds) || 0, bathrooms: Number(baths) || 0, sizeSqft: Number(sqft) || 0 })
    : 0;
  const serviceCents = serviceTouched ? parseMoneyToCents(servicePrice) ?? 0 : calcService;

  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    if (st) out.push({ kind: "SERVICE", description: st.name, quantity: 1, unitPriceCents: serviceCents });
    for (const a of data.addOns.filter((x) => addons.includes(x.id))) out.push({ kind: "ADDON", description: a.name, quantity: 1, unitPriceCents: a.priceCents });
    for (const c of custom) {
      if (c.description.trim()) out.push({ kind: "CUSTOM", description: c.description.trim(), quantity: Number(c.quantity) || 1, unitPriceCents: parseMoneyToCents(c.price) ?? 0 });
    }
    return out;
  }, [st, serviceCents, addons, custom, data.addOns]);

  const subtotal = items.reduce((s, i) => s + Math.round(i.quantity * i.unitPriceCents), 0);
  const pct = discountPct(data.discounts, frequency);
  const autoDiscount = Math.round((subtotal * pct) / 100);
  const discountCents = discountTouched ? parseMoneyToCents(discount) ?? 0 : autoDiscount;
  const total = subtotal - Math.min(discountCents, subtotal);

  return (
    <ActionForm action={saveQuote} className="grid gap-6 lg:grid-cols-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <input type="hidden" name="discount" value={centsToInput(discountCents)} />

      <div className="space-y-6 lg:col-span-2">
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
                defaultValue={initial.propertyId ?? ""}
                placeholder={t("common.none")}
                options={fixedCustomer.properties.map((p) => ({ value: p.id, label: p.label ? `${p.label} — ${p.address}` : p.address }))}
              />
            </div>
          ) : (
            <CustomerPropertyPicker
              customers={data.customers}
              geocoding={data.geocoding}
              defaultCustomerId={initial.customerId}
              defaultPropertyId={initial.propertyId ?? undefined}
              requireProperty={false}
              onChange={(c, f) => {
                if (f) {
                  setBeds(f.bedrooms?.toString() ?? "");
                  setBaths(f.bathrooms?.toString() ?? "");
                  setSqft(f.sizeSqft?.toString() ?? "");
                }
                if (c?.serviceTypeId) setServiceTypeId(c.serviceTypeId);
              }}
            />
          )}
        </Card>

        <Card title={t("quotes.serviceDetails")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              name="serviceTypeId"
              label={t("quotes.cleaningType")}
              value={serviceTypeId}
              onChange={(e) => {
                setServiceTypeId(e.target.value);
                setServiceTouched(false);
                const next = data.serviceTypes.find((s) => s.id === e.target.value);
                if (next && !duration) setDuration(String(next.defaultDurationMin));
              }}
              placeholder={t("common.none")}
              options={data.serviceTypes.map((s) => ({ value: s.id, label: s.name }))}
            />
            <Select
              name="frequency"
              label={t("appointments.frequency")}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              options={["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"].map((f) => ({ value: f, label: t(`frequency.${f}`) }))}
            />
            {frequency === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                <Input name="interval" type="number" min={1} max={52} label={t("appointments.every")} defaultValue={String(initial.interval ?? 1)} />
                <Select
                  name="intervalUnit"
                  label={t("appointments.unit")}
                  defaultValue={initial.intervalUnit ?? "WEEK"}
                  options={["DAY", "WEEK", "MONTH"].map((u) => ({ value: u, label: t(`appointments.units.${u}`) }))}
                />
              </div>
            )}
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Input name="bedrooms" type="number" min={0} label={t("properties.bedrooms")} value={beds} onChange={(e) => setBeds(e.target.value)} />
              <Input name="bathrooms" type="number" min={0} step="0.5" label={t("properties.bathrooms")} value={baths} onChange={(e) => setBaths(e.target.value)} />
              <Input name="sizeSqft" type="number" min={0} label={t("properties.size")} value={sqft} onChange={(e) => setSqft(e.target.value)} />
            </div>
          </div>

          {data.addOns.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-medium text-gray-700">{t("quotes.additionalServices")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.addOns.map((a) => (
                  <Checkbox
                    key={a.id}
                    name="_addon"
                    label={
                      <span>
                        {a.name} <span className="text-gray-500">· {fmt.money(a.priceCents)}</span>
                      </span>
                    }
                    checked={addons.includes(a.id)}
                    onChange={(e) => setAddons((x) => (e.target.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-gray-700">{t("quotes.extraCharges")}</p>
            <div className="space-y-2">
              {custom.map((c, i) => (
                <div key={i} className="grid grid-cols-12 gap-2">
                  <input
                    aria-label={t("pdf.description")}
                    placeholder={t("pdf.description")}
                    value={c.description}
                    onChange={(e) => setCustom((x) => x.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)))}
                    className="col-span-6 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <input
                    aria-label={t("pdf.qty")}
                    inputMode="decimal"
                    value={c.quantity}
                    onChange={(e) => setCustom((x) => x.map((y, j) => (j === i ? { ...y, quantity: e.target.value } : y)))}
                    className="col-span-2 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <input
                    aria-label={t("pdf.unitPrice")}
                    placeholder="0.00"
                    inputMode="decimal"
                    value={c.price}
                    onChange={(e) => setCustom((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value } : y)))}
                    className="col-span-3 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <button type="button" onClick={() => setCustom((x) => x.filter((_, j) => j !== i))} className="col-span-1 text-gray-400 hover:text-red-600" aria-label={t("common.delete")}>
                    <Trash2 className="mx-auto h-4 w-4" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setCustom((x) => [...x, { description: "", price: "", quantity: "1" }])} className={buttonClass("secondary", "sm")}>
                <Plus className="h-4 w-4" /> {t("quotes.addCharge")}
              </button>
            </div>
          </div>
        </Card>

        <Card title={t("appointments.notes")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Textarea name="specialRequirements" label={t("quotes.specialRequirements")} defaultValue={initial.specialRequirements ?? ""} />
            <Textarea name="notes" label={t("quotes.notesForCustomer")} defaultValue={initial.notes ?? ""} />
            <Textarea name="terms" label={t("qdoc.terms")} rows={4} wrapperClass="sm:col-span-2" defaultValue={initial.terms ?? ""} />
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card title={t("quotes.estimate")} className="lg:sticky lg:top-6">
          <div className="space-y-3 text-sm">
            {st && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-700">{st.name}</span>
                  <input
                    aria-label={t("quotes.servicePrice")}
                    inputMode="decimal"
                    value={serviceTouched ? servicePrice : centsToInput(calcService)}
                    onChange={(e) => {
                      setServicePrice(e.target.value);
                      setServiceTouched(true);
                    }}
                    className="w-28 rounded-md border border-gray-300 px-2 py-1 text-right text-sm tabular-nums"
                  />
                </div>
                {serviceTouched && calcService !== serviceCents && (
                  <button type="button" onClick={() => setServiceTouched(false)} className="text-xs text-brand-700 hover:underline">
                    {t("quotes.useCalculated", { price: fmt.money(calcService) })}
                  </button>
                )}
                {calcService === 0 && <p className="text-xs text-gray-500">{t("appointments.noRatesYet")}</p>}
              </div>
            )}
            {items
              .filter((i) => i.kind !== "SERVICE")
              .map((i, k) => (
                <div key={k} className="flex justify-between gap-2 text-gray-700">
                  <span>
                    {i.description}
                    {i.quantity !== 1 && ` × ${i.quantity}`}
                  </span>
                  <span className="tabular-nums">{fmt.money(Math.round(i.quantity * i.unitPriceCents))}</span>
                </div>
              ))}
            <div className="flex justify-between border-t border-gray-100 pt-3 font-medium">
              <span>{t("pdf.subtotal")}</span>
              <span className="tabular-nums">{fmt.money(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-700">
                {t("pdf.discount")}
                {pct > 0 && !discountTouched && <span className="text-xs text-gray-500"> ({t("quotes.frequencyDiscount", { pct })})</span>}
              </span>
              <input
                aria-label={t("pdf.discount")}
                inputMode="decimal"
                value={discountTouched ? discount : centsToInput(autoDiscount)}
                onChange={(e) => {
                  setDiscount(e.target.value);
                  setDiscountTouched(true);
                }}
                className="w-28 rounded-md border border-gray-300 px-2 py-1 text-right text-sm tabular-nums"
              />
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-semibold">
              <span>{t("pdf.estimatedTotal")}</span>
              <span className="tabular-nums">{fmt.money(total)}</span>
            </div>
            {frequency !== "ONE_TIME" && <p className="text-xs text-gray-500">{t("pdf.perVisit")}</p>}
            <FieldError name="items" />
          </div>
          <div className="mt-5 grid gap-3 border-t border-gray-100 pt-4">
            <Input name="durationMin" type="number" min={15} step={15} label={t("quotes.estimatedDuration")} value={duration} onChange={(e) => setDuration(e.target.value)} />
            <Input name="expiresAt" type="date" label={t("quotes.expiresAt")} defaultValue={initial.expiresAt} required />
          </div>
          <SubmitButton className="mt-5 w-full" icon={<Save className="h-4 w-4" />}>
            {initial.id ? t("common.saveChanges") : t("quotes.save")}
          </SubmitButton>
        </Card>
      </div>
    </ActionForm>
  );
}
