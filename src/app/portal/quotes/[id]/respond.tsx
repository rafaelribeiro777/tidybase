"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { respondToQuote } from "@/features/portal/portal-actions";
import { ActionForm, SubmitButton, Textarea } from "@/components/form";
import { buttonClass, cn } from "@/components/ui";

/** Accept / decline the official quote. Accepting doesn't book a visit: the company confirms the date. */
export function RespondToQuote({ requestId }: { requestId: string }) {
  const t = useT();
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "ACCEPT" | "DECLINE">("idle");
  if (mode === "idle") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => setMode("ACCEPT")} className={cn(buttonClass("primary", "lg"), "h-12")}>
          <Check className="h-5 w-5" /> {t("portal.quote.accept")}
        </button>
        <button type="button" onClick={() => setMode("DECLINE")} className={cn(buttonClass("secondary", "lg"), "h-12")}>
          <X className="h-5 w-5" /> {t("portal.quote.decline")}
        </button>
      </div>
    );
  }
  const accept = mode === "ACCEPT";
  return (
    <ActionForm action={respondToQuote} onSuccess={() => router.refresh()} className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <input type="hidden" hidden name="requestId" value={requestId} />
      <input type="hidden" hidden name="decision" value={mode} />
      <p className="text-sm font-medium text-gray-900">{accept ? t("portal.quote.acceptConfirm") : t("portal.quote.declineConfirm")}</p>
      {accept && <p className="text-sm text-gray-600">{t("portal.quote.acceptExplain")}</p>}
      <Textarea name="note" label={accept ? t("portal.quote.acceptNote") : t("portal.quote.declineNote")} rows={2} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => setMode("idle")} className={buttonClass("ghost", "lg")}>
          {t("common.cancel")}
        </button>
        <SubmitButton size="lg" variant={accept ? "primary" : "danger"} icon={accept ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}>
          {accept ? t("portal.quote.acceptYes") : t("portal.quote.declineYes")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
