"use client";

import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { formatMinutes } from "@/features/team/payroll";
import { setCrewPay } from "@/features/jobs/job-actions";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card } from "@/components/ui";

export type CrewPayRow = {
  cleanerId: string;
  name: string;
  position: string;
  color: string;
  cents: number;
  minutes: number;
  basis: string;
  overrideCents: number | null;
};

/** Admin-only: what each assigned worker earns for this job, with an optional fixed amount. */
export function CrewPay({ appointmentId, rows }: { appointmentId: string; rows: CrewPayRow[] }) {
  const { t, fmt } = useI18n();
  if (!rows.length) return null;
  return (
    <Card title={t("jobs.crewPay")}>
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.cleanerId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium text-gray-900">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                {r.name}
                <span className="text-xs font-normal text-gray-500">{t(`roles.${r.position}`)}</span>
              </p>
              <p className="text-xs text-gray-500">
                {fmt.money(r.cents)} · {formatMinutes(r.minutes)} h · {t(`jobs.basis.${r.basis}`)}
              </p>
            </div>
            <ActionForm action={setCrewPay} className="flex items-center gap-2">
              <input type="hidden" name="appointmentId" value={appointmentId} />
              <input type="hidden" name="cleanerId" value={r.cleanerId} />
              <input
                name="amount"
                inputMode="decimal"
                defaultValue={centsToInput(r.overrideCents)}
                placeholder={t("jobs.automatic")}
                aria-label={t("jobs.fixedPay")}
                className="w-24 rounded-md border border-gray-300 px-2 py-1 text-right text-sm"
              />
              <SubmitButton size="sm" variant="secondary">
                {t("common.save")}
              </SubmitButton>
            </ActionForm>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">{t("jobs.crewPayHint")}</p>
    </Card>
  );
}
