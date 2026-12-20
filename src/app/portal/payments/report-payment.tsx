"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { submitPayment } from "@/features/portal/portal-actions";
import { ActionForm, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { buttonClass } from "@/components/ui";

/** "I've sent this payment" (Zelle or another manual method). The company confirms it before it counts as paid. */
export function ReportPayment({ invoiceId, maxCents, today, methods }: { invoiceId: string; maxCents: number; today: string; methods: { id: string; label: string }[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("secondary", "md")}>
        {t("portal.payments.iSent")}
      </button>
    );
  }
  return (
    <ActionForm
      action={submitPayment}
      onSuccess={() => {
        setOpen(false);
        router.refresh();
      }}
      className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4"
    >
      <input type="hidden" hidden name="invoiceId" value={invoiceId} />
      <p className="text-sm text-gray-600">{t("portal.payments.iSentHelp")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select name="methodId" label={t("portal.payments.method")} options={methods.map((m) => ({ value: m.id, label: m.label }))} required />
        <Input name="amount" inputMode="decimal" label={t("portal.payments.amount")} defaultValue={centsToInput(maxCents)} required />
        <Input name="sentOn" type="date" max={today} label={t("portal.payments.sentOn")} defaultValue={today} required />
        <Input name="reference" label={t("portal.payments.reference")} />
      </div>
      <Textarea name="note" label={t("portal.payments.note")} rows={2} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "md")}>
          {t("common.cancel")}
        </button>
        <SubmitButton icon={<Send className="h-4 w-4" />}>{t("portal.payments.submit")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
