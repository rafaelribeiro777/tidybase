"use client";

import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput, parseMoneyToCents } from "@/lib/format";
import { invoiceTotals } from "@/features/sales/pricing";
import { saveInvoice } from "@/features/billing/invoice-actions";
import { ActionForm, FieldError, Input, Label, Select, SubmitButton, Textarea } from "@/components/form";
import { Card, buttonClass, cn } from "@/components/ui";

export type InvoiceCustomer = {
  id: string;
  name: string;
  appointments: { id: string; date: string; label: string; priceCents: number }[];
};

type Row = { description: string; quantity: string; price: string };

export type InvoiceInitial = {
  id?: string;
  customerId?: string;
  appointmentId?: string | null;
  issueDate: string;
  dueDate: string;
  discountCents?: number;
  taxRatePct: number;
  notes?: string | null;
  items?: { description: string; quantity: number; unitPriceCents: number }[];
};

export function InvoiceForm({ customers, initial, locked }: { customers: InvoiceCustomer[]; initial: InvoiceInitial; locked?: boolean }) {
  const { t, fmt } = useI18n();
  const [customerId, setCustomerId] = useState(initial.customerId ?? "");
  const [appointmentId, setAppointmentId] = useState(initial.appointmentId ?? "");
  const [rows, setRows] = useState<Row[]>(
    initial.items?.length
      ? initial.items.map((i) => ({ description: i.description, quantity: String(i.quantity), price: centsToInput(i.unitPriceCents) }))
      : [{ description: "", quantity: "1", price: "" }],
  );
  const [discount, setDiscount] = useState(initial.discountCents ? centsToInput(initial.discountCents) : "");
  const [tax, setTax] = useState(String(initial.taxRatePct ?? 0));
  const customer = customers.find((c) => c.id === customerId);

  const items = rows
    .filter((r) => r.description.trim())
    .map((r) => ({ description: r.description.trim(), quantity: Number(r.quantity.replace(",", ".")) || 1, unitPriceCents: parseMoneyToCents(r.price) ?? 0 }));
  const tot = invoiceTotals(items, parseMoneyToCents(discount) ?? 0, Number(tax.replace(",", ".")) || 0);

  function linkAppointment(id: string) {
    setAppointmentId(id);
    const a = customer?.appointments.find((x) => x.id === id);
    if (!a) return;
    const row = { description: a.label, quantity: "1", price: centsToInput(a.priceCents) };
    setRows((r) => (r.length === 1 && !r[0].description.trim() ? [row] : [row, ...r]));
  }

  const setRow = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <ActionForm action={saveInvoice} className="grid gap-6 lg:grid-cols-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="space-y-6 lg:col-span-2">
        <Card title={t("invoices.billTo")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label required>{t("customers.customer")}</Label>
              <select
                name="customerId"
                value={customerId}
                disabled={!!initial.id}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setAppointmentId("");
                }}
                className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm disabled:bg-gray-50"
              >
                <option value="">{t("customers.selectCustomer")}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {initial.id && <input type="hidden" name="customerId" value={customerId} />}
              <FieldError name="customerId" />
            </div>
            <Select
              name="appointmentId"
              label={t("invoices.linkJob")}
              hint={t("invoices.linkJobHint")}
              value={appointmentId}
              onChange={(e) => linkAppointment(e.target.value)}
              placeholder={t("common.none")}
              options={(customer?.appointments ?? []).map((a) => ({ value: a.id, label: `${fmt.date(a.date)} — ${a.label}` }))}
            />
          </div>
        </Card>

        <Card title={t("invoices.services")}>
          <div className="space-y-2">
            <div className="hidden grid-cols-12 gap-2 text-xs font-medium uppercase tracking-wide text-gray-500 sm:grid">
              <span className="col-span-6">{t("pdf.description")}</span>
              <span className="col-span-2">{t("pdf.qty")}</span>
              <span className="col-span-3">{t("pdf.unitPrice")}</span>
            </div>
            {rows.map((r, i) => (
              <div key={i} className={cn("grid grid-cols-12 gap-2", i > 0 && "border-t border-gray-100 pt-3 sm:border-0 sm:pt-0")}>
                <input
                  aria-label={t("pdf.description")}
                  placeholder={t("invoices.itemPlaceholder")}
                  value={r.description}
                  onChange={(e) => setRow(i, { description: e.target.value })}
                  className="col-span-12 rounded-lg border border-gray-300 px-3 py-2 text-sm sm:col-span-6"
                />
                {/* On phones the column headings are hidden, so each number field gets its own small label. */}
                <label className="col-span-3 sm:col-span-2">
                  <span className="mb-1 block text-xs text-gray-500 sm:hidden">{t("pdf.qty")}</span>
                  <input aria-label={t("pdf.qty")} inputMode="decimal" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label>
                <label className="col-span-7 sm:col-span-3">
                  <span className="mb-1 block text-xs text-gray-500 sm:hidden">{t("pdf.unitPrice")}</span>
                  <input aria-label={t("pdf.unitPrice")} inputMode="decimal" placeholder="0.00" value={r.price} onChange={(e) => setRow(i, { price: e.target.value })} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label>
                <button type="button" onClick={() => setRows((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [{ description: "", quantity: "1", price: "" }]))} className="col-span-2 self-end py-2.5 text-gray-400 hover:text-red-600 sm:col-span-1 sm:self-auto sm:py-0" aria-label={t("common.delete")}>
                  <Trash2 className="mx-auto h-4 w-4" />
                </button>
              </div>
            ))}
            <FieldError name="items" />
            <button type="button" onClick={() => setRows((x) => [...x, { description: "", quantity: "1", price: "" }])} className={buttonClass("secondary", "sm")}>
              <Plus className="h-4 w-4" /> {t("invoices.addLine")}
            </button>
          </div>
        </Card>

        <Card title={t("appointments.notes")}>
          <Textarea name="notes" label={t("invoices.notesForCustomer")} defaultValue={initial.notes ?? ""} />
        </Card>
      </div>

      <div>
        <Card title={t("invoices.summary")} className="lg:sticky lg:top-6">
          <div className="grid gap-3">
            <Input name="issueDate" type="date" label={t("pdf.issueDate")} defaultValue={initial.issueDate} required />
            <Input name="dueDate" type="date" label={t("pdf.dueDate")} defaultValue={initial.dueDate} required />
            <Input name="discount" label={t("pdf.discount")} inputMode="decimal" placeholder="0.00" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            <Input name="taxRatePct" label={t("invoices.taxRate")} inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} />
          </div>
          <div className="mt-5 space-y-1.5 border-t border-gray-100 pt-4 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">{t("pdf.subtotal")}</span>
              <span className="tabular-nums">{fmt.money(tot.subtotal)}</span>
            </div>
            {tot.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">{t("pdf.discount")}</span>
                <span className="tabular-nums">−{fmt.money(tot.discount)}</span>
              </div>
            )}
            {tot.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-600">{t("invoices.tax")}</span>
                <span className="tabular-nums">{fmt.money(tot.tax)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-base font-semibold">
              <span>{t("pdf.total")}</span>
              <span className="tabular-nums">{fmt.money(tot.total)}</span>
            </div>
          </div>
          <SubmitButton className="mt-5 w-full" icon={<Save className="h-4 w-4" />}>
            {locked ? t("common.saveChanges") : initial.id ? t("common.saveChanges") : t("invoices.save")}
          </SubmitButton>
        </Card>
      </div>
    </ActionForm>
  );
}
