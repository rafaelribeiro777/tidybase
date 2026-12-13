"use client";

import { useState } from "react";
import { CalendarX2, Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { resolveScheduleRequest } from "@/features/portal/portal-admin-actions";
import { ActionButton, ActionForm, SubmitButton, Textarea } from "@/components/form";
import { buttonClass } from "@/components/ui";

type Req = { id: string; kind: string; preferredDate: string | null; preferredTime: string | null; reason: string | null; createdAt: Date | string };

/** A customer's reschedule / cancellation request on this visit. Managers decide; nothing changes automatically. */
export function ScheduleRequestPanel({ req, editHref }: { req: Req; editHref: string }) {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const [declining, setDeclining] = useState(false);
  return (
    <div className="rounded-xl border border-orange-300 bg-orange-50 p-4 text-sm text-orange-950">
      <p className="font-semibold">{t(`cadmin.schedule.kind.${req.kind}`)}</p>
      <p className="text-xs text-orange-800">{fmt.dateTime(new Date(req.createdAt))}</p>
      {req.preferredDate && (
        <p className="mt-2">
          {t("portal.schedule.preferred")}: <strong>{fmt.date(req.preferredDate, "full")}</strong>
          {req.preferredTime ? ` · ${fmt.time(req.preferredTime)}` : ""}
        </p>
      )}
      {req.reason && <p className="mt-1 whitespace-pre-line">“{req.reason}”</p>}
      {declining ? (
        <ActionForm action={resolveScheduleRequest} onSuccess={() => router.refresh()} className="mt-3 space-y-2">
          <input type="hidden" name="id" value={req.id} />
          <input type="hidden" name="decision" value="DECLINED" />
          <Textarea name="response" label={t("cadmin.schedule.responseLabel")} rows={2} />
          <div className="flex gap-2">
            <SubmitButton size="sm" variant="danger">
              {t("cadmin.schedule.decline")}
            </SubmitButton>
            <button type="button" onClick={() => setDeclining(false)} className={buttonClass("ghost", "sm")}>
              {t("common.cancel")}
            </button>
          </div>
        </ActionForm>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {req.kind === "CANCEL" ? (
            <ActionButton action={resolveScheduleRequest} fields={{ id: req.id, decision: "CANCEL_VISIT" }} variant="primary" icon={<CalendarX2 className="h-4 w-4" />} confirm={t("cadmin.schedule.cancelConfirm")} onSuccess={() => router.refresh()}>
              {t("cadmin.schedule.cancelVisit")}
            </ActionButton>
          ) : (
            <>
              <a href={editHref} className={buttonClass("primary", "sm")}>
                {t("cadmin.schedule.reschedule")}
              </a>
              <ActionButton action={resolveScheduleRequest} fields={{ id: req.id, decision: "DONE" }} icon={<Check className="h-4 w-4" />} onSuccess={() => router.refresh()}>
                {t("cadmin.schedule.markDone")}
              </ActionButton>
            </>
          )}
          <button type="button" onClick={() => setDeclining(true)} className={buttonClass("ghost", "sm")}>
            <X className="h-4 w-4" /> {t("cadmin.schedule.decline")}
          </button>
        </div>
      )}
    </div>
  );
}
