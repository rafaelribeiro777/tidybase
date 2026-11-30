"use client";

import { CheckCircle2, Eye, RotateCcw, Trash2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { addAdjustment, deletePayrollLine, deleteStatement, generatePayroll, saveStatementNotes, setStatementStatus, updatePayrollLine } from "@/features/team/payroll-actions";
import { ActionButton, ActionForm, Input, SubmitButton, Textarea } from "@/components/form";

export function GeneratePayrollForm({ defaultStart, defaultEnd }: { defaultStart: string; defaultEnd: string }) {
  const { t } = useI18n();
  return (
    <ActionForm action={generatePayroll} className="flex flex-wrap items-end gap-3">
      <Input name="periodStart" type="date" label={t("payroll.periodStart")} defaultValue={defaultStart} required />
      <Input name="periodEnd" type="date" label={t("payroll.periodEnd")} defaultValue={defaultEnd} required />
      <SubmitButton>{t("payroll.generate")}</SubmitButton>
    </ActionForm>
  );
}

export function LineAmount({ id, cents, editable }: { id: string; cents: number; editable: boolean }) {
  const { t, fmt } = useI18n();
  if (!editable) return <span className="tabular-nums">{fmt.money(cents)}</span>;
  return (
    <div className="flex items-center justify-end gap-1">
      <ActionForm action={updatePayrollLine} silent className="flex items-center gap-1">
        <input type="hidden" name="id" value={id} />
        <input
          name="amount"
          inputMode="decimal"
          defaultValue={centsToInput(cents)}
          aria-label={t("invoices.amount")}
          onBlur={(e) => e.currentTarget.form?.requestSubmit()}
          className="w-24 rounded-md border border-gray-300 px-2 py-1 text-right text-sm tabular-nums"
        />
      </ActionForm>
      <ActionButton action={deletePayrollLine} fields={{ id }} variant="ghost" icon={<X className="h-3.5 w-3.5" />} confirm={t("payroll.removeLineConfirm")}>
        <span className="sr-only">{t("common.delete")}</span>
      </ActionButton>
    </div>
  );
}

export function AdjustmentForm({ statementId, today }: { statementId: string; today: string }) {
  const { t } = useI18n();
  return (
    <ActionForm action={addAdjustment} resetOnSuccess className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="statementId" value={statementId} />
      <Input name="description" label={t("payroll.adjustment")} placeholder={t("payroll.adjustmentPlaceholder")} wrapperClass="sm:col-span-2" required />
      <Input name="date" type="date" label={t("appointments.date")} defaultValue={today} required />
      <Input name="amount" label={t("invoices.amount")} hint={t("payroll.adjustmentHint")} inputMode="decimal" required />
      <div className="sm:col-span-4">
        <SubmitButton size="sm" variant="secondary">
          {t("payroll.addAdjustment")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function StatementActions({ id, status }: { id: string; status: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-2">
      {status === "DRAFT" && (
        <>
          <ActionButton action={setStatementStatus} fields={{ id, status: "APPROVED" }} variant="primary" size="md" icon={<CheckCircle2 className="h-4 w-4" />}>
            {t("payroll.approve")}
          </ActionButton>
          <ActionButton action={deleteStatement} fields={{ id }} variant="ghost" size="md" icon={<Trash2 className="h-4 w-4" />} confirm={t("payroll.deleteConfirm")}>
            {t("payroll.delete")}
          </ActionButton>
        </>
      )}
      {status === "APPROVED" && (
        <>
          <ActionButton action={setStatementStatus} fields={{ id, status: "PUBLISHED" }} variant="primary" size="md" icon={<Eye className="h-4 w-4" />} confirm={t("payroll.publishConfirm")}>
            {t("payroll.publish")}
          </ActionButton>
          <ActionButton action={setStatementStatus} fields={{ id, status: "DRAFT" }} size="md" icon={<RotateCcw className="h-4 w-4" />}>
            {t("payroll.backToDraft")}
          </ActionButton>
        </>
      )}
    </div>
  );
}

export function StatementNotes({ id, notes, editable }: { id: string; notes: string | null; editable: boolean }) {
  const { t } = useI18n();
  if (!editable) return notes ? <p className="whitespace-pre-line text-sm text-gray-700">{notes}</p> : <p className="text-sm text-gray-400">—</p>;
  return (
    <ActionForm action={saveStatementNotes} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Textarea name="notes" label={t("payroll.notes")} hint={t("payroll.notesHint")} defaultValue={notes ?? ""} rows={2} />
      <SubmitButton size="sm" variant="secondary">
        {t("common.save")}
      </SubmitButton>
    </ActionForm>
  );
}
