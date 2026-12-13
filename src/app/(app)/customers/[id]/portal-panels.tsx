"use client";

import { useState } from "react";
import { Pencil, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { HOME_ACCESS_FIELDS, SENSITIVE_ACCESS_FIELDS } from "@/features/portal/portal-constants";
import { saveHomeAccessAdmin, setCustomerSupervisor } from "@/features/portal/portal-admin-actions";
import { ActionForm, Select, SubmitButton, Textarea } from "@/components/form";
import { buttonClass } from "@/components/ui";

export function SupervisorSelect({ customerId, current, supervisors }: { customerId: string; current: string | null; supervisors: { id: string; name: string }[] }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={setCustomerSupervisor} onSuccess={() => router.refresh()} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="customerId" value={customerId} />
      <Select
        name="supervisorId"
        label={t("cadmin.supervisor.label")}
        hint={t("cadmin.supervisor.hint")}
        defaultValue={current ?? ""}
        placeholder={t("cadmin.supervisor.auto")}
        options={supervisors.map((s) => ({ value: s.id, label: s.name }))}
        wrapperClass="min-w-[12rem] flex-1"
      />
      <SubmitButton size="sm" variant="secondary">
        {t("common.save")}
      </SubmitButton>
    </ActionForm>
  );
}

/** Shows a property's access instructions to an admin, with an edit form (office updates). */
export function HomeAccessAdmin({ propertyId, label, values, updated }: { propertyId: string; label: string; values: Record<string, string>; updated: string | null }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const filled = HOME_ACCESS_FIELDS.filter((f) => values[f]);
  return (
    <div className="rounded-lg border border-gray-200 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-gray-900">{label}</p>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className={buttonClass("ghost", "sm")}>
            <Pencil className="h-3.5 w-3.5" /> {t("common.edit")}
          </button>
        )}
      </div>
      {editing ? (
        <ActionForm
          action={saveHomeAccessAdmin}
          onSuccess={() => {
            setEditing(false);
            router.refresh();
          }}
          className="space-y-3"
        >
          <input type="hidden" name="propertyId" value={propertyId} />
          {HOME_ACCESS_FIELDS.map((f) => (
            <Textarea key={f} name={f} rows={2} label={t(`portal.access.fields.${f}`)} defaultValue={values[f] ?? ""} />
          ))}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className={buttonClass("ghost", "sm")}>
              {t("common.cancel")}
            </button>
            <SubmitButton size="sm" icon={<Save className="h-4 w-4" />}>
              {t("common.save")}
            </SubmitButton>
          </div>
        </ActionForm>
      ) : filled.length === 0 ? (
        <p className="text-sm text-gray-500">{t("cadmin.access.none")}</p>
      ) : (
        <dl className="space-y-1.5 text-sm">
          {filled.map((f) => (
            <div key={f}>
              <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">
                {t(`portal.access.fields.${f}`)}
                {SENSITIVE_ACCESS_FIELDS.includes(f) && <span className="ml-1 text-orange-700">· {t("cadmin.access.sensitive")}</span>}
              </dt>
              <dd className="whitespace-pre-line text-gray-900">{values[f]}</dd>
            </div>
          ))}
        </dl>
      )}
      {updated && <p className="mt-2 text-xs text-gray-500">{updated}</p>}
    </div>
  );
}
