"use client";

import { useState } from "react";
import { CalendarClock, CalendarX2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { requestScheduleChange } from "@/features/portal/portal-actions";
import { ActionForm, Input, SubmitButton, Textarea } from "@/components/form";
import { buttonClass, cn } from "@/components/ui";

/** Ask the company to move or cancel a visit. The company reviews it; nothing changes automatically. */
export function ChangeRequest({ appointmentId, minDate }: { appointmentId: string; minDate: string }) {
  const t = useT();
  const router = useRouter();
  const [kind, setKind] = useState<"" | "RESCHEDULE" | "CANCEL">("");
  if (!kind) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => setKind("RESCHEDULE")} className={cn(buttonClass("secondary", "lg"), "h-12")}>
          <CalendarClock className="h-5 w-5" /> {t("portal.schedule.requestReschedule")}
        </button>
        <button type="button" onClick={() => setKind("CANCEL")} className={cn(buttonClass("danger", "lg"), "h-12")}>
          <CalendarX2 className="h-5 w-5" /> {t("portal.schedule.requestCancel")}
        </button>
      </div>
    );
  }
  return (
    <ActionForm action={requestScheduleChange} onSuccess={() => router.refresh()} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-soft">
      <input type="hidden" hidden name="appointmentId" value={appointmentId} />
      <input type="hidden" hidden name="kind" value={kind} />
      <p className="font-medium text-gray-900">{kind === "RESCHEDULE" ? t("portal.schedule.requestReschedule") : t("portal.schedule.requestCancel")}</p>
      <p className="text-sm text-gray-600">{kind === "RESCHEDULE" ? t("portal.schedule.rescheduleHelp") : t("portal.schedule.cancelHelp")}</p>
      {kind === "RESCHEDULE" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="preferredDate" type="date" min={minDate} label={t("portal.schedule.preferredDate")} />
          <Input name="preferredTime" type="time" label={t("portal.schedule.preferredTime")} />
        </div>
      )}
      <Textarea name="reason" label={kind === "RESCHEDULE" ? t("portal.schedule.rescheduleNote") : t("portal.schedule.cancelReason")} rows={3} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => setKind("")} className={buttonClass("ghost", "lg")}>
          {t("common.cancel")}
        </button>
        <SubmitButton size="lg" icon={<Send className="h-4 w-4" />}>
          {t("portal.schedule.sendRequest")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
