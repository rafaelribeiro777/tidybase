"use client";

import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import type { AddOn, Company, ServiceType } from "@prisma/client";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { centsToInput } from "@/lib/format";
import { CURRENCIES, TIMEZONES } from "@/features/company/constants";
import { WEEKDAY_KEYS } from "@/lib/dates";
import {
  changePassword,
  deleteAddOn,
  deleteServiceType,
  saveAccount,
  saveAddOn,
  saveBusiness,
  saveDiscounts,
  saveLanguageSettings,
  saveScheduling,
  saveServiceType,
  signOutEverywhere,
} from "@/features/company/settings-actions";
import { ActionButton, ActionForm, Checkbox, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { Card, buttonClass } from "@/components/ui";

const saveIcon = <Save className="h-4 w-4" />;

export function BusinessForm({ company }: { company: Company }) {
  const { t } = useI18n();
  const [removeLogo, setRemoveLogo] = useState(false);
  return (
    <ActionForm action={saveBusiness} className="space-y-6">
      <Card title={t("settings.businessProfile")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="name" label={t("auth.businessName")} defaultValue={company.name} required wrapperClass="sm:col-span-2" />
          <Input name="email" type="email" label={t("customers.email")} defaultValue={company.email ?? ""} />
          <Input name="phone" type="tel" label={t("customers.phone")} defaultValue={company.phone ?? ""} />
          <Input name="website" label={t("settings.website")} defaultValue={company.website ?? ""} wrapperClass="sm:col-span-2" />
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium text-gray-700">{t("settings.logo")}</p>
            <div className="flex flex-wrap items-center gap-4">
              {company.logoPath && !removeLogo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/${company.logoPath}`} alt="" className="h-14 w-14 rounded-lg border border-gray-200 object-contain" />
              )}
              <Input name="logo" type="file" accept="image/png,image/jpeg" hint={t("settings.logoHint")} wrapperClass="flex-1" className="cursor-pointer text-gray-600 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-1 file:text-sm file:font-medium file:text-cream hover:file:bg-gray-800" />
              {company.logoPath && (
                <Checkbox name="removeLogoCheck" label={t("settings.removeLogo")} checked={removeLogo} onChange={(e) => setRemoveLogo(e.target.checked)} />
              )}
              <input type="hidden" name="removeLogo" value={removeLogo ? "true" : "false"} />
            </div>
          </div>
        </div>
      </Card>
      <Card title={t("settings.businessAddress")}>
        <div className="grid gap-4 sm:grid-cols-6">
          <Input name="street" label={t("address.street")} defaultValue={company.street ?? ""} wrapperClass="sm:col-span-4" />
          <Input name="unit" label={t("address.unit")} defaultValue={company.unit ?? ""} wrapperClass="sm:col-span-2" />
          <Input name="city" label={t("address.city")} defaultValue={company.city ?? ""} wrapperClass="sm:col-span-2" />
          <Input name="state" label={t("address.state")} defaultValue={company.state ?? ""} wrapperClass="sm:col-span-1" />
          <Input name="zip" label={t("address.zip")} defaultValue={company.zip ?? ""} wrapperClass="sm:col-span-1" />
          <Select name="country" label={t("address.country")} defaultValue={company.country} wrapperClass="sm:col-span-2" options={["US", "CA", "MX", "BR", "PT", "ES", "GB"].map((c) => ({ value: c, label: t(`countries.${c}`) }))} />
        </div>
      </Card>
      <Card title={t("settings.money")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select name="currency" label={t("settings.currency")} defaultValue={company.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          <Select name="timezone" label={t("settings.timezone")} defaultValue={company.timezone} options={Array.from(new Set([company.timezone, ...TIMEZONES])).map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} />
          <Input name="taxRatePct" label={t("settings.taxRate")} inputMode="decimal" defaultValue={company.taxRatePct} hint={t("settings.taxRateHint")} />
          <Input name="paymentTerms" type="number" min={0} label={t("settings.paymentTerms")} defaultValue={company.paymentTerms} />
          <Input name="quoteValidityDays" type="number" min={1} label={t("settings.quoteValidity")} defaultValue={company.quoteValidityDays} />
          <Textarea name="paymentInstructions" label={t("pdf.paymentInstructions")} defaultValue={company.paymentInstructions ?? ""} hint={t("settings.paymentInstructionsHint")} wrapperClass="sm:col-span-3" />
        </div>
      </Card>
      <div className="flex justify-end">
        <SubmitButton icon={saveIcon}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function ServiceTypeRow({ s, onDone }: { s?: ServiceType; onDone?: () => void }) {
  const { t } = useI18n();
  return (
    <ActionForm action={saveServiceType} onSuccess={onDone} className="rounded-lg border border-gray-200 p-4">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
        <Input name="name" label={t("settings.serviceName")} defaultValue={s?.name} required wrapperClass="col-span-2" />
        <Input name="basePrice" label={t("settings.basePrice")} inputMode="decimal" defaultValue={centsToInput(s?.basePriceCents)} />
        <Input name="defaultDurationMin" type="number" min={15} step={15} label={t("settings.durationMin")} defaultValue={s?.defaultDurationMin ?? 120} />
        <Input name="perBedroom" label={t("settings.perBedroom")} inputMode="decimal" defaultValue={centsToInput(s?.perBedroomCents)} />
        <Input name="perBathroom" label={t("settings.perBathroom")} inputMode="decimal" defaultValue={centsToInput(s?.perBathroomCents)} />
        <Input name="perSqft" label={t("settings.perSqft")} inputMode="decimal" defaultValue={s ? (s.perSqftCents / 100).toString() : ""} />
        <Input name="minPrice" label={t("settings.minPrice")} inputMode="decimal" defaultValue={centsToInput(s?.minPriceCents)} />
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium text-gray-700">{t("settings.checklistTemplate")}</summary>
        <Textarea name="checklist" hint={t("settings.checklistTemplateHint")} defaultValue={s?.checklist ?? ""} rows={5} wrapperClass="mt-2" aria-label={t("settings.checklistTemplate")} />
      </details>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {s ? <Checkbox name="active" label={t("settings.active")} defaultChecked={s.active} /> : <span />}
        <div className="flex gap-2">
          {s && (
            <ActionButton action={deleteServiceType} fields={{ id: s.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("settings.deleteConfirm")}>
              {t("common.delete")}
            </ActionButton>
          )}
          {!s && onDone && (
            <button type="button" onClick={onDone} className={buttonClass("ghost", "sm")}>
              {t("common.cancel")}
            </button>
          )}
          <SubmitButton size="sm" icon={saveIcon}>
            {t("common.save")}
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}

export function PricingForms({ serviceTypes, addOns, discounts }: { serviceTypes: ServiceType[]; addOns: AddOn[]; discounts: Record<string, number> }) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [addingAddon, setAddingAddon] = useState(false);
  return (
    <div className="space-y-6">
      <Card title={t("settings.serviceTypes")}>
        <p className="mb-4 text-sm text-gray-500">{t("settings.pricingHint")}</p>
        <div className="space-y-3">
          {serviceTypes.map((s) => (
            <ServiceTypeRow key={s.id} s={s} />
          ))}
          {adding ? (
            <ServiceTypeRow onDone={() => setAdding(false)} />
          ) : (
            <button type="button" onClick={() => setAdding(true)} className={buttonClass("secondary", "sm")}>
              <Plus className="h-4 w-4" /> {t("settings.addService")}
            </button>
          )}
        </div>
      </Card>

      <Card title={t("settings.addOns")}>
        <p className="mb-4 text-sm text-gray-500">{t("settings.addOnsHint")}</p>
        <div className="space-y-2">
          {addOns.map((a, i) => (
            <ActionForm key={a.id} action={saveAddOn} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={a.id} />
              {/* Column labels are shown once, above the first row; the other rows keep them for screen readers. */}
              <Input name="name" label={i === 0 ? t("settings.addOnName") : undefined} aria-label={t("settings.addOnName")} defaultValue={a.name} wrapperClass="flex-1 min-w-[10rem]" />
              <Input name="price" label={i === 0 ? t("supplies.price") : undefined} aria-label={t("supplies.price")} inputMode="decimal" defaultValue={centsToInput(a.priceCents)} wrapperClass="w-32" />
              <SubmitButton size="sm" variant="secondary" icon={saveIcon}>
                {t("common.save")}
              </SubmitButton>
              <ActionButton action={deleteAddOn} fields={{ id: a.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("settings.deleteConfirm")}>
                <span className="sr-only">{t("common.delete")}</span>
              </ActionButton>
            </ActionForm>
          ))}
          {addingAddon ? (
            <ActionForm action={saveAddOn} onSuccess={() => setAddingAddon(false)} className="flex flex-wrap items-end gap-2">
              <Input name="name" label={t("settings.addOnName")} wrapperClass="flex-1 min-w-[10rem]" autoFocus />
              <Input name="price" label={t("supplies.price")} inputMode="decimal" wrapperClass="w-32" />
              <SubmitButton size="sm" icon={saveIcon}>
                {t("common.save")}
              </SubmitButton>
            </ActionForm>
          ) : (
            <button type="button" onClick={() => setAddingAddon(true)} className={buttonClass("secondary", "sm")}>
              <Plus className="h-4 w-4" /> {t("settings.addAddOn")}
            </button>
          )}
        </div>
      </Card>

      <Card title={t("settings.frequencyDiscounts")}>
        <ActionForm action={saveDiscounts}>
          <p className="mb-4 text-sm text-gray-500">{t("settings.discountsHint")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["WEEKLY", "BIWEEKLY", "MONTHLY"] as const).map((f) => (
              <Input key={f} name={f} label={`${t(`frequency.${f}`)} (%)`} inputMode="decimal" defaultValue={discounts[f] ?? 0} />
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <SubmitButton size="sm" icon={saveIcon}>
              {t("common.save")}
            </SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}

export function SchedulingForm({ company, hours, builtInChecklist }: { company: Company; hours: Record<string, [string, string]>; builtInChecklist: string }) {
  const { t } = useI18n();
  return (
    <ActionForm action={saveScheduling} className="space-y-6">
      <Card title={t("settings.workingHours")}>
        <p className="mb-4 text-sm text-gray-500">{t("settings.workingHoursHint")}</p>
        <div className="space-y-2">
          {WEEKDAY_KEYS.map((d) => (
            // Times of a closed day are dimmed (CSS only: the row "has" a checked box when the day is open).
            <div key={d} className="group grid grid-cols-12 items-center gap-3">
              <div className="col-span-12 sm:col-span-4">
                <Checkbox name={`open_${d}`} label={t(`weekdays.${d}`)} defaultChecked={!!hours[d]} />
              </div>
              <Input name={`from_${d}`} type="time" defaultValue={hours[d]?.[0] ?? "08:00"} aria-label={t("settings.opens")} wrapperClass="col-span-6 opacity-40 transition-opacity group-has-[:checked]:opacity-100 sm:col-span-4" />
              <Input name={`to_${d}`} type="time" defaultValue={hours[d]?.[1] ?? "17:00"} aria-label={t("settings.closes")} wrapperClass="col-span-6 opacity-40 transition-opacity group-has-[:checked]:opacity-100 sm:col-span-4" />
            </div>
          ))}
        </div>
      </Card>
      <Card title={t("settings.appointments")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input name="defaultDurationMin" type="number" min={15} step={15} label={t("settings.defaultDuration")} defaultValue={company.defaultDurationMin} />
          <Input name="recurringHorizonDays" type="number" min={30} max={730} label={t("settings.horizon")} hint={t("settings.horizonHint")} defaultValue={company.recurringHorizonDays} />
        </div>
      </Card>
      <Card title={t("settings.defaultChecklist")}>
        <Textarea name="defaultChecklist" hint={t("settings.defaultChecklistHint")} defaultValue={company.defaultChecklist ?? builtInChecklist} rows={8} aria-label={t("settings.defaultChecklist")} />
      </Card>
      <div className="flex justify-end">
        <SubmitButton icon={saveIcon}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function LanguageForm({ userLocale, company }: { userLocale: string; company: Company }) {
  const { t } = useI18n();
  const opts = LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }));
  return (
    <ActionForm action={saveLanguageSettings} className="space-y-6">
      <Card title={t("settings.language")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select name="locale" label={t("settings.appLanguage")} hint={t("settings.appLanguageHint")} defaultValue={userLocale} options={opts} />
          <Select name="defaultLocale" label={t("settings.customerLanguage")} hint={t("settings.customerLanguageHint")} defaultValue={company.defaultLocale} options={opts} />
        </div>
        <p className="mt-4 text-sm text-gray-500">{t("settings.supportedLanguages", { list: LOCALES.map((l) => LOCALE_NAMES[l]).join(", ") })}</p>
      </Card>
      <Card title={t("settings.onlineBooking")}>
        <Checkbox name="bookingEnabled" label={t("settings.bookingEnabled")} hint={t("settings.bookingEnabledHint")} defaultChecked={company.bookingEnabled} />
      </Card>
      <div className="flex justify-end">
        <SubmitButton icon={saveIcon}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function AccountForms({ name, email }: { name: string; email: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-6">
      <Card title={t("settings.ownerProfile")}>
        <ActionForm action={saveAccount} className="grid gap-4 sm:grid-cols-2">
          <Input name="name" label={t("auth.yourName")} defaultValue={name} required />
          <Input name="email" type="email" label={t("settings.loginEmail")} defaultValue={email} required />
          {/* Checked only when the email changes: a borrowed session can't redirect password resets. */}
          <Input name="current" type="password" label={t("settings.currentPassword")} autoComplete="current-password" />
          <div className="flex justify-end sm:col-span-2">
            <SubmitButton size="sm" icon={saveIcon}>
              {t("common.save")}
            </SubmitButton>
          </div>
        </ActionForm>
      </Card>
      <Card title={t("settings.changePassword")}>
        <ActionForm action={changePassword} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
          <Input name="current" type="password" label={t("settings.currentPassword")} autoComplete="current-password" required />
          <Input name="next" type="password" label={t("settings.newPassword")} hint={t("auth.passwordHint")} autoComplete="new-password" required />
          <Input name="confirm" type="password" label={t("settings.confirmPassword")} autoComplete="new-password" required />
          <div className="flex justify-end sm:col-span-3">
            <SubmitButton size="sm">{t("settings.updatePassword")}</SubmitButton>
          </div>
        </ActionForm>
      </Card>
      <Card title={t("settings.security")}>
        <p className="mb-3 text-sm text-gray-500">{t("settings.signOutEverywhereHint")}</p>
        <ActionButton action={async () => signOutEverywhere()} variant="danger" confirm={t("settings.signOutEverywhereConfirm")}>
          {t("settings.signOutEverywhere")}
        </ActionButton>
      </Card>
    </div>
  );
}
