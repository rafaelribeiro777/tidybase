"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { recordPayment } from "@/features/billing/invoice-actions";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { buttonClass } from "@/components/ui";

export const METHODS = ["CASH", "CHECK", "CARD", "BANK_TRANSFER", "ZELLE", "VENMO", "OTHER"];

export function PaymentForm({ invoiceId, balanceCents, today, primary = true }: { invoiceId: string; balanceCents: number; today: string; primary?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(primary ? "primary" : "secondary", "sm")}>
        <Wallet className="h-4 w-4" /> {t("invoices.recordPayment")}
      </button>
    );
  return (
    <ActionForm action={recordPayment} onSuccess={() => setOpen(false)} className="w-full space-y-3 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <p className="text-xs text-gray-600">{t("invoices.recordPaymentHint")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="amount" label={t("invoices.amount")} inputMode="decimal" defaultValue={centsToInput(balanceCents)} required />
        <Input name="date" type="date" label={t("invoices.paymentDate")} defaultValue={today} required />
        <Select name="method" label={t("invoices.method")} options={METHODS.map((m) => ({ value: m, label: t(`payments.methods.${m}`) }))} />
      </div>
      <Textarea name="note" label={t("invoices.paymentNote")} rows={2} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>
          {t("common.cancel")}
        </button>
        <SubmitButton size="sm">{t("invoices.savePayment")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
