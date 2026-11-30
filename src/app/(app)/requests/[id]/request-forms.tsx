"use client";

import { useState } from "react";
import { Save, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { declineRequest, saveRequestNotes } from "@/features/sales/request-actions";
import { ActionForm, SubmitButton, Textarea } from "@/components/form";
import { buttonClass } from "@/components/ui";

export function DeclineRequest({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("danger", "sm")}>
        <XCircle className="h-4 w-4" /> {t("requests.decline")}
      </button>
    );
  }
  return (
    <ActionForm
      action={declineRequest}
      onSuccess={() => {
        setOpen(false);
        router.refresh();
      }}
      className="w-full space-y-2 rounded-xl border border-red-200 bg-red-50 p-3"
    >
      <input type="hidden" name="id" value={id} />
      <Textarea name="reason" label={t("requests.declineReason")} hint={t("requests.declineHint")} rows={2} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>
          {t("common.cancel")}
        </button>
        <SubmitButton variant="danger" size="sm">
          {t("requests.declineConfirm")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RequestNotes({ id, value }: { id: string; value: string }) {
  const t = useT();
  return (
    <ActionForm action={saveRequestNotes} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Textarea name="internalNotes" defaultValue={value} rows={4} hint={t("requests.internalHint")} />
      <SubmitButton size="sm" variant="secondary" icon={<Save className="h-4 w-4" />}>
        {t("common.save")}
      </SubmitButton>
    </ActionForm>
  );
}
