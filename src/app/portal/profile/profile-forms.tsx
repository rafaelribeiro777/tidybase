"use client";

import { useState } from "react";
import { Home, Pencil, Plus, Save, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { CLEANING_TYPES, HOME_ACCESS_FIELDS, PROPERTY_TYPES, REQUEST_FREQUENCIES, SENSITIVE_ACCESS_FIELDS } from "@/features/portal/portal-constants";
import { changeMyPassword, removeMyProperty, saveMyHomeAccess, saveMyProperty, savePreferences, setPrimaryProperty, updateMyPhoto, updateMyProfile } from "@/features/portal/portal-actions";
import { ActionButton, ActionForm, Checkbox, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { AddressFields } from "@/features/customers/address-fields";
import { PhotoPicker } from "@/features/portal/photo-picker";
import { Badge, buttonClass, cn } from "@/components/ui";

export function PhotoForm({ current }: { current: string | null }) {
  const t = useT();
  const router = useRouter();
  // "Save photo" appears once a new photo is picked (the file input's change event bubbles up to this div).
  const [picked, setPicked] = useState(false);
  return (
    <ActionForm
      action={updateMyPhoto}
      onSuccess={() => {
        setPicked(false);
        router.refresh();
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div onChange={(e) => setPicked(!!(e.target as HTMLInputElement).files?.length)}>
        <PhotoPicker name="photo" label={t("portal.profile.photo")} current={current} />
      </div>
      {picked && (
        <SubmitButton size="sm">
          {t("portal.profile.savePhoto")}
        </SubmitButton>
      )}
      {current && (
        <ActionButton action={updateMyPhoto} fields={{ remove: "true" }} variant="ghost" onSuccess={() => router.refresh()}>
          {t("portal.photos.remove")}
        </ActionButton>
      )}
    </ActionForm>
  );
}

export function PersonalForm({ initial }: { initial: { name: string; phone: string; email: string; locale: string } }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={updateMyProfile} onSuccess={() => router.refresh()} className="grid gap-4 sm:grid-cols-2">
      <Input name="name" label={t("portal.profile.fullName")} defaultValue={initial.name} required wrapperClass="sm:col-span-2" />
      <Input name="phone" type="tel" inputMode="tel" label={t("customers.phone")} defaultValue={initial.phone} required hint={t("portal.auth.phoneHint")} />
      <Input name="email" type="email" label={t("customers.email")} defaultValue={initial.email} />
      <Select name="locale" label={t("portal.profile.language")} defaultValue={initial.locale} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))} />
      <div className="flex items-end sm:justify-end">
        <SubmitButton icon={<Save className="h-4 w-4" />}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type Prop = {
  id: string;
  label: string | null;
  isPrimary: boolean;
  street: string;
  unit: string | null;
  city: string;
  state: string;
  zip: string;
  country: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqft: number | null;
  propertyType: string | null;
  floors: number | null;
};

function PropertyForm({ p, geocoding, onDone }: { p?: Prop; geocoding: boolean; onDone: () => void }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm
      action={saveMyProperty}
      onSuccess={() => {
        onDone();
        router.refresh();
      }}
      className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4"
    >
      {p && <input type="hidden" hidden name="id" value={p.id} />}
      {p && <p className="rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-900">{t("portal.profile.addressChangeWarning")}</p>}
      <Input name="label" label={t("portal.profile.addressLabel")} placeholder={t("portal.profile.addressLabelPlaceholder")} defaultValue={p?.label ?? ""} />
      <AddressFields prefix="a_" geocoding={geocoding} defaults={p ? { street: p.street, unit: p.unit, city: p.city, state: p.state, zip: p.zip, country: p.country } : undefined} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Input name="bedrooms" type="number" min={0} label={t("properties.bedrooms")} defaultValue={p?.bedrooms ?? ""} />
        <Input name="bathrooms" type="number" min={0} step="0.5" label={t("properties.bathrooms")} defaultValue={p?.bathrooms ?? ""} />
        <Input name="sizeSqft" type="number" min={0} label={t("portal.quote.size")} defaultValue={p?.sizeSqft ?? ""} />
        <Input name="floors" type="number" min={1} label={t("portal.quote.floors")} defaultValue={p?.floors ?? ""} />
        <Select name="propertyType" label={t("portal.quote.propertyType")} defaultValue={p?.propertyType ?? ""} placeholder="—" options={PROPERTY_TYPES.map((x) => ({ value: x, label: t(`portal.propertyTypes.${x}`) }))} />
      </div>
      {!p?.isPrimary && <Checkbox name="makePrimary" value="true" label={t("portal.profile.makePrimary")} />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onDone} className={buttonClass("ghost", "md")}>
          {t("common.cancel")}
        </button>
        <SubmitButton icon={<Save className="h-4 w-4" />}>{t("portal.profile.saveAddress")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function AddressManager({ properties, geocoding }: { properties: Prop[]; geocoding: boolean }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {properties.map((p) =>
        editing === p.id ? (
          <PropertyForm key={p.id} p={p} geocoding={geocoding} onDone={() => setEditing(null)} />
        ) : (
          <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-gray-200 p-4">
            <div className="flex min-w-0 items-start gap-3">
              <Home className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-gray-900">
                  {p.label || p.street}
                  {p.isPrimary && <Badge tone="green">{t("portal.profile.primary")}</Badge>}
                </p>
                <p className="text-sm text-gray-600">
                  {[p.street + (p.unit ? `, ${p.unit}` : ""), p.city, `${p.state} ${p.zip}`, t(`countries.${p.country}`)].join(", ")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => setEditing(p.id)} className={buttonClass("secondary", "sm")}>
                <Pencil className="h-3.5 w-3.5" /> {t("common.edit")}
              </button>
              {!p.isPrimary && (
                <>
                  <ActionButton action={setPrimaryProperty} fields={{ id: p.id }} variant="ghost" icon={<Star className="h-3.5 w-3.5" />} onSuccess={() => router.refresh()} confirm={t("portal.profile.makePrimaryConfirm")}>
                    {t("portal.profile.setPrimary")}
                  </ActionButton>
                  <ActionButton action={removeMyProperty} fields={{ id: p.id }} variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onSuccess={() => router.refresh()} confirm={t("portal.profile.removeConfirm")}>
                    {t("portal.profile.remove")}
                  </ActionButton>
                </>
              )}
            </div>
          </div>
        ),
      )}
      {editing === "new" ? (
        <PropertyForm geocoding={geocoding} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={cn(buttonClass("secondary", "md"), "w-full sm:w-auto")}>
          <Plus className="h-4 w-4" /> {t("portal.profile.addAddress")}
        </button>
      )}
    </div>
  );
}

export function HomeAccessForms({ properties, values }: { properties: { id: string; label: string }[]; values: Record<string, Record<string, string>> }) {
  const t = useT();
  const router = useRouter();
  const [pid, setPid] = useState(properties[0]?.id ?? "");
  const v = values[pid] ?? {};
  return (
    <div className="space-y-4">
      {properties.length > 1 && (
        <Select name="pick" label={t("portal.access.forAddress")} value={pid} onChange={(e) => setPid(e.target.value)} options={properties.map((p) => ({ value: p.id, label: p.label }))} />
      )}
      <ActionForm key={pid} action={saveMyHomeAccess} onSuccess={() => router.refresh()} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" hidden name="propertyId" value={pid} />
        {HOME_ACCESS_FIELDS.map((f) => (
          <Textarea
            key={f}
            name={f}
            rows={2}
            label={t(`portal.access.fields.${f}`)}
            placeholder={t(`portal.access.placeholders.${f}`)}
            hint={SENSITIVE_ACCESS_FIELDS.includes(f) ? t("portal.access.sensitiveHint") : undefined}
            defaultValue={v[f] ?? ""}
            wrapperClass={f === "entry" || f === "other" ? "sm:col-span-2" : undefined}
          />
        ))}
        <div className="sm:col-span-2 sm:flex sm:justify-end">
          <SubmitButton icon={<Save className="h-4 w-4" />} className="w-full sm:w-auto">
            {t("portal.access.save")}
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function PreferencesForm({ initial }: { initial: { frequency: string; services: string[]; text: string } }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={savePreferences} onSuccess={() => router.refresh()} className="space-y-4">
      <Select
        name="preferredFrequency"
        label={t("portal.profile.preferredFrequency")}
        defaultValue={initial.frequency}
        placeholder="—"
        options={REQUEST_FREQUENCIES.map((f) => ({ value: f, label: t(`portal.frequencies.${f}`) }))}
      />
      <div>
        <p className="mb-2 text-sm font-medium text-gray-700">{t("portal.profile.preferredServices")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CLEANING_TYPES.filter((c) => c !== "OTHER").map((c) => (
            <Checkbox key={c} name="preferredServices" value={c} defaultChecked={initial.services.includes(c)} label={t(`portal.cleaningTypes.${c}`)} />
          ))}
        </div>
      </div>
      <Textarea name="servicePreferences" label={t("portal.profile.otherPreferences")} defaultValue={initial.text} rows={3} />
      <div className="flex justify-end">
        <SubmitButton icon={<Save className="h-4 w-4" />}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PasswordForm() {
  const t = useT();
  return (
    <ActionForm action={changeMyPassword} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
      <Input name="current" type="password" label={t("settings.currentPassword")} autoComplete="current-password" />
      <Input name="next" type="password" label={t("settings.newPassword")} autoComplete="new-password" />
      <Input name="confirm" type="password" label={t("settings.confirmPassword")} autoComplete="new-password" />
      <div className="sm:col-span-3 sm:flex sm:justify-end">
        <SubmitButton variant="secondary">{t("settings.changePassword")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
