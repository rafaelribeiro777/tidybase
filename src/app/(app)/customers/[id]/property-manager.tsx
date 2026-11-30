"use client";

import { useState } from "react";
import { Home, Pencil, Plus, Trash2 } from "lucide-react";
import type { Property } from "@prisma/client";
import { useT } from "@/lib/i18n/client";
import { deleteProperty, saveProperty } from "@/features/customers/customer-actions";
import { ActionButton, ActionForm, Input, SubmitButton, Textarea } from "@/components/form";
import { AddressFields } from "@/features/customers/address-fields";
import { buttonClass } from "@/components/ui";

function PropertyForm({ customerId, p, geocoding, onDone }: { customerId: string; p?: Property; geocoding: boolean; onDone: () => void }) {
  const t = useT();
  return (
    <ActionForm action={saveProperty} onSuccess={onDone} className="space-y-4 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
      <input type="hidden" name="customerId" value={customerId} />
      {p && <input type="hidden" name="id" value={p.id} />}
      <Input name="np_label" label={t("properties.label")} placeholder={t("properties.labelPlaceholder")} defaultValue={p?.label ?? ""} />
      <AddressFields prefix="np_" geocoding={geocoding} defaults={p ?? undefined} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Input name="np_bedrooms" type="number" min={0} label={t("properties.bedrooms")} defaultValue={p?.bedrooms ?? ""} />
        <Input name="np_bathrooms" type="number" min={0} step="0.5" label={t("properties.bathrooms")} defaultValue={p?.bathrooms ?? ""} />
        <Input name="np_sizeSqft" type="number" min={0} label={t("properties.size")} defaultValue={p?.sizeSqft ?? ""} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Textarea name="np_accessInstructions" label={t("properties.access")} hint={t("properties.accessHint")} defaultValue={p?.accessInstructions ?? ""} rows={2} />
        <Textarea name="np_petsNotes" label={t("properties.pets")} defaultValue={p?.petsNotes ?? ""} rows={2} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={buttonClass("ghost")}>
          {t("common.cancel")}
        </button>
        <SubmitButton>{t("common.save")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PropertyManager({ customerId, properties, geocoding }: { customerId: string; properties: Property[]; geocoding: boolean }) {
  const t = useT();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {properties.length === 0 && editing !== "new" && <p className="text-sm text-gray-500">{t("properties.none")}</p>}
      {properties.map((p) =>
        editing === p.id ? (
          <PropertyForm key={p.id} customerId={customerId} p={p} geocoding={geocoding} onDone={() => setEditing(null)} />
        ) : (
          <div key={p.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 px-4 py-3">
            <div className="flex min-w-0 gap-3">
              <Home className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
              <div className="min-w-0 text-sm">
                {p.label && <p className="font-medium text-gray-900">{p.label}</p>}
                <p className="text-gray-800">
                  {p.street}
                  {p.unit ? `, ${p.unit}` : ""}, {p.city}, {p.state} {p.zip}
                </p>
                <p className="text-xs text-gray-500">
                  {[
                    p.bedrooms != null && t("properties.bedroomsCount", { count: p.bedrooms }),
                    p.bathrooms != null && t("properties.bathroomsCount", { count: p.bathrooms }),
                    p.sizeSqft != null && t("properties.sqftCount", { count: p.sizeSqft }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {p.accessInstructions && (
                  <p className="mt-1 text-xs text-gray-600">
                    <span className="font-medium">{t("properties.access")}:</span> {p.accessInstructions}
                  </p>
                )}
                {p.petsNotes && (
                  <p className="text-xs text-gray-600">
                    <span className="font-medium">{t("properties.pets")}:</span> {p.petsNotes}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setEditing(p.id)} className={buttonClass("ghost", "sm")} aria-label={t("common.edit")}>
                <Pencil className="h-4 w-4" />
              </button>
              <ActionButton action={deleteProperty} fields={{ id: p.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("properties.deleteConfirm")}>
                <span className="sr-only">{t("common.delete")}</span>
              </ActionButton>
            </div>
          </div>
        ),
      )}
      {editing === "new" ? (
        <PropertyForm customerId={customerId} geocoding={geocoding} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={buttonClass("secondary", "sm")}>
          <Plus className="h-4 w-4" /> {t("properties.add")}
        </button>
      )}
    </div>
  );
}
