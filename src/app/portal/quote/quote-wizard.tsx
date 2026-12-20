"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import {
  Bath,
  BedDouble,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CookingPot,
  DoorOpen,
  Footprints,
  ImagePlus,
  Info,
  Laptop,
  Loader2,
  PackageOpen,
  PencilLine,
  Plus,
  RefreshCw,
  Send,
  Sofa,
  Sparkles,
  SprayCan,
  Trash2,
  Truck,
  UtensilsCrossed,
  WashingMachine,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { CLEANING_AREAS, CLEANING_TYPES, PROPERTY_TYPES, REQUEST_FREQUENCIES } from "@/features/portal/portal-constants";
import { submitQuoteRequest } from "@/features/portal/portal-actions";
import { FieldError, FormErrors, Input, Label, Select, Textarea } from "@/components/form";
import { AddressFields } from "@/features/customers/address-fields";
import { useToast } from "@/components/toast";
import { buttonClass, cn } from "@/components/ui";
import { downscaleImage } from "@/features/portal/image-utils";

type Prop = {
  id: string;
  address: string;
  label: string | null;
  isPrimary: boolean;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqft: number | null;
  propertyType: string | null;
  floors: number | null;
  pets: string | null;
};
type Photo = { id: string; file: File; url: string; area: string; note: string };

const STEPS = ["contact", "property", "cleaning", "frequency", "photos", "notes", "review"] as const;
const MAX_PHOTOS = 12;

const AREA_ICONS: Record<string, LucideIcon> = {
  KITCHEN: CookingPot,
  LIVING: Sofa,
  DINING: UtensilsCrossed,
  BEDROOMS: BedDouble,
  BATHROOMS: Bath,
  HALLWAYS: DoorOpen,
  STAIRS: Footprints,
  LAUNDRY: WashingMachine,
  OFFICE: Laptop,
  OTHER: Plus,
};
const TYPE_ICONS: Record<string, LucideIcon> = { STANDARD: Sparkles, DEEP: SprayCan, MOVE_IN: PackageOpen, MOVE_OUT: Truck, OTHER: PencilLine };

function stepFor(field: string) {
  if (field.startsWith("a_") || ["contactName", "contactPhone", "contactEmail", "propertyId", "locale"].includes(field)) return 0;
  if (["bedrooms", "bathrooms", "sizeSqft", "propertyType", "floors", "propertyNotes"].includes(field)) return 1;
  if (["areas", "otherAreas", "cleaningType", "cleaningTypeOther"].includes(field)) return 2;
  if (["frequency", "frequencyCustom", "schedulingNotes"].includes(field)) return 3;
  if (field === "photos" || field === "conditionNotes" || field.startsWith("areaNote_")) return 4;
  return 5;
}

const str = (v: number | null | undefined) => (v == null ? "" : String(v));

function Tile({
  type,
  name,
  value,
  checked,
  onChange,
  label,
  icon: Icon,
}: {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  icon?: LucideIcon;
}) {
  return (
    <label
      className={cn(
        "relative flex min-h-[3.25rem] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium transition",
        checked ? "border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-600" : "border-gray-200 bg-white text-gray-800 hover:border-brand-300 hover:bg-gray-50",
        "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600",
      )}
    >
      <input type={type} name={name} value={value} checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
      {Icon && <Icon className={cn("h-5 w-5 shrink-0", checked ? "text-brand-700" : "text-gray-400")} aria-hidden />}
      <span className="flex-1">{label}</span>
      {checked && <Check className="h-4 w-4 text-brand-700" aria-hidden />}
    </label>
  );
}

export function QuoteWizard({ geocoding, locale, contact, properties }: { geocoding: boolean; locale: string; contact: { name: string; phone: string; email: string }; properties: Prop[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [state, action, pending] = useActionState(submitQuoteRequest, null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [propertyMode, setPropertyMode] = useState<"existing" | "new">(properties.length ? "existing" : "new");
  const [propertyId, setPropertyId] = useState(properties.find((p) => p.isPrimary)?.id ?? properties[0]?.id ?? "");
  const initial = properties.find((p) => p.id === propertyId);
  const [facts, setFacts] = useState({
    bedrooms: str(initial?.bedrooms),
    bathrooms: str(initial?.bathrooms),
    sizeSqft: str(initial?.sizeSqft),
    propertyType: initial?.propertyType ?? "",
    floors: str(initial?.floors),
  });
  const [factsTouched, setFactsTouched] = useState(false);
  const [areas, setAreas] = useState<string[]>([]);
  const [cleaningType, setCleaningType] = useState("");
  const [frequency, setFrequency] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [snap, setSnap] = useState<Record<string, string>>({});
  const [busyPhotos, setBusyPhotos] = useState(false);

  // Free photo previews when leaving the page.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  useEffect(() => {
    if (!state) return;
    if (state.message) toast(t(state.message, state.messageVars), state.ok ? "success" : "error");
    if (state.errors && Object.keys(state.errors).length) {
      setErrors(state.errors);
      setStep(Math.min(...Object.keys(state.errors).map(stepFor)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Bring the new step into view when it changes (not on first load, so the page title stays visible).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);

  function pickProperty(id: string) {
    setPropertyId(id);
    const p = properties.find((x) => x.id === id);
    if (p && !factsTouched) setFacts({ bedrooms: str(p.bedrooms), bathrooms: str(p.bathrooms), sizeSqft: str(p.sizeSqft), propertyType: p.propertyType ?? "", floors: str(p.floors) });
  }
  const setFact = (k: keyof typeof facts, v: string) => {
    setFactsTouched(true);
    setFacts((f) => ({ ...f, [k]: v }));
  };

  function current(): Record<string, string> {
    const fd = new FormData(formRef.current!);
    const out: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (typeof v === "string" && k !== "areas") out[k] = v;
    return out;
  }

  function validate(i: number, v: Record<string, string>) {
    const e: Record<string, string> = {};
    const req = (k: string) => {
      if (!v[k]?.trim()) e[k] = "validation.required";
    };
    if (i === 0) {
      req("contactName");
      req("contactPhone");
      if (v.contactPhone && !/^[+()\-.\s\d]{7,25}$/.test(v.contactPhone.trim())) e.contactPhone = "validation.phone";
      if (v.contactEmail && !/^\S+@\S+\.\S+$/.test(v.contactEmail.trim())) e.contactEmail = "validation.email";
      if (propertyMode === "existing") req("propertyId");
      else ["a_street", "a_city", "a_state", "a_zip"].forEach(req);
    }
    if (i === 1) {
      req("bedrooms");
      req("bathrooms");
    }
    if (i === 2) {
      if (!areas.length) e.areas = "portal.quote.errors.areas";
      if (!cleaningType) e.cleaningType = "validation.required";
      if (cleaningType === "OTHER") req("cleaningTypeOther");
    }
    if (i === 3) {
      if (!frequency) e.frequency = "validation.required";
      if (frequency === "CUSTOM") req("frequencyCustom");
    }
    return e;
  }

  function next() {
    const v = current();
    const e = validate(step, v);
    setErrors(e);
    if (Object.keys(e).length) {
      formRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(Object.keys(e)[0])}"]`)?.focus();
      return;
    }
    setSnap(v);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
  }

  function submit() {
    if (pending) return;
    const v = current();
    for (let i = 0; i < 4; i++) {
      const e = validate(i, v);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    const fd = new FormData(formRef.current!);
    fd.delete("photoPicker");
    photos.forEach((p, i) => {
      fd.append("photos", p.file);
      fd.append(`photoArea_${i}`, p.area);
      fd.append(`photoNote_${i}`, p.note);
    });
    startTransition(() => action(fd));
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusyPhotos(true);
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) toast(t("portal.quote.errors.tooManyPhotos"), "error");
    const added: Photo[] = [];
    for (const f of list) {
      const small = await downscaleImage(f);
      added.push({ id: crypto.randomUUID(), file: small, url: URL.createObjectURL(small), area: "", note: "" });
    }
    setPhotos((p) => [...p, ...added]);
    setBusyPhotos(false);
  }

  async function replacePhoto(id: string, files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    const small = await downscaleImage(f);
    setPhotos((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        URL.revokeObjectURL(p.url);
        return { ...p, file: small, url: URL.createObjectURL(small) };
      }),
    );
  }

  function removePhoto(id: string) {
    setPhotos((list) => {
      const p = list.find((x) => x.id === id);
      if (p) URL.revokeObjectURL(p.url);
      return list.filter((x) => x.id !== id);
    });
  }

  const areaLabel = (a: string) => t(`portal.areas.${a}`);
  const hidden = (i: number) => (step === i ? "" : "hidden");
  const reviewAddress =
    propertyMode === "existing"
      ? (properties.find((p) => p.id === snap.propertyId)?.address ?? "—")
      : [snap.a_street, snap.a_unit, snap.a_city, snap.a_state, snap.a_zip].filter(Boolean).join(", ");

  const Section = ({ i, title, rows }: { i: number; title: string; rows: [string, string | undefined | null][] }) => (
    <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        <button type="button" onClick={() => setStep(i)} className="text-sm font-medium text-brand-700 hover:underline">
          {t("common.edit")}
        </button>
      </div>
      <dl className="space-y-2.5 text-sm sm:space-y-1.5">
        {rows
          .filter(([, v]) => v && String(v).trim())
          .map(([k, v]) => (
            <div key={k} className="grid gap-0.5 sm:grid-cols-[minmax(0,11rem)_1fr] sm:gap-3">
              <dt className="text-xs text-gray-500 sm:text-sm">{k}</dt>
              <dd className="whitespace-pre-line text-gray-900 [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ))}
      </dl>
    </div>
  );

  return (
    <FormErrors errors={errors} pending={pending}>
      <div ref={topRef} className="scroll-mt-28" />
      {/* Progress */}
      <div className="mb-4">
        <div className="mb-2.5 flex items-end justify-between gap-3">
          <h2 className="text-lg font-semibold leading-tight text-gray-900">{t(`portal.quote.steps.${STEPS[step]}`)}</h2>
          <span className="shrink-0 text-xs font-medium tabular-nums text-gray-500">{t("portal.quote.stepOf", { n: step + 1, total: STEPS.length })}</span>
        </div>
        <div className="flex gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", i < step ? "bg-brand-500" : i === step ? "bg-brand-400" : "bg-gray-200")} />
          ))}
        </div>
      </div>

      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) next();
          else submit();
        }}
        className="rounded-2xl border border-gray-200/80 bg-white p-5 shadow-lift sm:p-7"
      >
        {/* STEP 1 — personal information */}
        <div className={cn("space-y-5", hidden(0))}>
          <p className="text-sm text-gray-600">{t("portal.quote.contactIntro")}</p>
          <Input name="contactName" label={t("portal.profile.fullName")} defaultValue={contact.name} autoComplete="name" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input name="contactPhone" type="tel" inputMode="tel" label={t("customers.phone")} defaultValue={contact.phone} autoComplete="tel" required />
            <Input name="contactEmail" type="email" label={`${t("customers.email")} (${t("portal.optional")})`} defaultValue={contact.email} autoComplete="email" />
          </div>
          <div>
            <Label required>{t("portal.quote.propertyAddress")}</Label>
            <div className="space-y-2">
              {properties.map((p) => (
                <Tile
                  key={p.id}
                  type="radio"
                  name="propertyId"
                  value={p.id}
                  checked={propertyMode === "existing" && propertyId === p.id}
                  onChange={() => {
                    setPropertyMode("existing");
                    pickProperty(p.id);
                  }}
                  label={p.label ? `${p.label} — ${p.address}` : p.address}
                />
              ))}
              <Tile type="radio" name="propertyChoice" value="new" checked={propertyMode === "new"} onChange={() => setPropertyMode("new")} label={t("portal.quote.newAddress")} icon={Plus} />
            </div>
            <input type="hidden" hidden name="propertyMode" value={propertyMode} />
            <FieldError name="propertyId" />
            {propertyMode === "new" && (
              <div className="mt-4 rounded-xl bg-gray-50 p-4">
                <AddressFields prefix="a_" geocoding={geocoding} />
              </div>
            )}
          </div>
          <Select name="locale" label={t("portal.profile.language")} defaultValue={locale} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))} />
        </div>

        {/* STEP 2 — property information */}
        <div className={cn("space-y-5", hidden(1))}>
          <div className="grid grid-cols-2 gap-4">
            <Input name="bedrooms" type="number" inputMode="numeric" min={0} label={t("properties.bedrooms")} value={facts.bedrooms} onChange={(e) => setFact("bedrooms", e.target.value)} required />
            <Input name="bathrooms" type="number" inputMode="decimal" min={0} step="0.5" label={t("properties.bathrooms")} value={facts.bathrooms} onChange={(e) => setFact("bathrooms", e.target.value)} required />
            <Input name="sizeSqft" type="number" inputMode="numeric" min={0} label={t("portal.quote.size")} hint={t("portal.quote.sizeHint")} value={facts.sizeSqft} onChange={(e) => setFact("sizeSqft", e.target.value)} />
            <Input name="floors" type="number" inputMode="numeric" min={1} label={t("portal.quote.floors")} value={facts.floors} onChange={(e) => setFact("floors", e.target.value)} />
          </div>
          <div>
            <Label>{t("portal.quote.propertyType")}</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PROPERTY_TYPES.map((p) => (
                <Tile key={p} type="radio" name="propertyType" value={p} checked={facts.propertyType === p} onChange={() => setFact("propertyType", p)} label={t(`portal.propertyTypes.${p}`)} />
              ))}
            </div>
          </div>
          <Textarea name="propertyNotes" label={t("portal.quote.propertyNotes")} hint={t("portal.quote.propertyNotesHint")} rows={3} />
        </div>

        {/* STEP 3 — cleaning requirements */}
        <div className={cn("space-y-6", hidden(2))}>
          <div>
            <Label required>{t("portal.quote.areasQuestion")}</Label>
            <p className="mb-3 text-xs text-gray-500">{t("portal.quote.areasHint")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CLEANING_AREAS.map((a) => (
                <Tile
                  key={a}
                  type="checkbox"
                  name="areas"
                  value={a}
                  checked={areas.includes(a)}
                  onChange={(on) => setAreas((list) => (on ? [...list, a] : list.filter((x) => x !== a)))}
                  label={areaLabel(a)}
                  icon={AREA_ICONS[a]}
                />
              ))}
            </div>
            <FieldError name="areas" />
            {areas.includes("OTHER") && <Input name="otherAreas" wrapperClass="mt-3" label={t("portal.quote.otherAreas")} />}
          </div>
          <div>
            <Label required>{t("portal.quote.typeQuestion")}</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {CLEANING_TYPES.map((c) => (
                <Tile key={c} type="radio" name="cleaningType" value={c} checked={cleaningType === c} onChange={() => setCleaningType(c)} label={t(`portal.cleaningTypes.${c}`)} icon={TYPE_ICONS[c]} />
              ))}
            </div>
            <FieldError name="cleaningType" />
            {cleaningType && <p className="mt-2 text-xs text-gray-500">{t(`portal.cleaningTypeHints.${cleaningType}`)}</p>}
            {cleaningType === "OTHER" && <Input name="cleaningTypeOther" wrapperClass="mt-3" label={t("portal.quote.typeOther")} required />}
          </div>
        </div>

        {/* STEP 4 — frequency */}
        <div className={cn("space-y-5", hidden(3))}>
          <div>
            <Label required>{t("portal.quote.frequencyQuestion")}</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {REQUEST_FREQUENCIES.map((f) => (
                <Tile key={f} type="radio" name="frequency" value={f} checked={frequency === f} onChange={() => setFrequency(f)} label={t(`portal.frequencies.${f}`)} />
              ))}
            </div>
            <FieldError name="frequency" />
            {frequency === "CUSTOM" && <Input name="frequencyCustom" wrapperClass="mt-3" label={t("portal.quote.frequencyCustom")} placeholder={t("portal.quote.frequencyCustomPlaceholder")} required />}
          </div>
          <Textarea name="schedulingNotes" label={t("portal.quote.schedulingNotes")} hint={t("portal.quote.schedulingHint")} rows={3} />
        </div>

        {/* STEP 5 — condition & photos */}
        <div className={cn("space-y-5", hidden(4))}>
          <div className="flex gap-3 rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
            <p>{t("portal.quote.photosWhy")}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={cn(buttonClass("primary", "lg"), "h-12 cursor-pointer", photos.length >= MAX_PHOTOS && "pointer-events-none opacity-50")}>
              <Camera className="h-5 w-5" /> {t("portal.photos.take")}
              <input type="file" name="photoPicker" accept="image/*" capture="environment" className="sr-only" onChange={(e) => addPhotos(e.target.files).then(() => (e.target.value = ""))} />
            </label>
            <label className={cn(buttonClass("secondary", "lg"), "h-12 cursor-pointer", photos.length >= MAX_PHOTOS && "pointer-events-none opacity-50")}>
              <ImagePlus className="h-5 w-5" /> {t("portal.photos.upload")}
              <input type="file" name="photoPicker" accept="image/*" multiple className="sr-only" onChange={(e) => addPhotos(e.target.files).then(() => (e.target.value = ""))} />
            </label>
          </div>
          <p className="text-xs text-gray-500">
            {busyPhotos ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : null}
            {t("portal.photos.count", { count: photos.length, max: MAX_PHOTOS })}
          </p>
          <FieldError name="photos" />
          {photos.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {photos.map((p) => (
                <li key={p.id} className="overflow-hidden rounded-xl border border-gray-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="h-44 w-full object-cover" />
                  <div className="space-y-2 p-3">
                    <select
                      aria-label={t("portal.photos.area")}
                      value={p.area}
                      onChange={(e) => setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, area: e.target.value } : x)))}
                      className="block w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm"
                    >
                      <option value="">{t("portal.photos.whichArea")}</option>
                      {CLEANING_AREAS.map((a) => (
                        <option key={a} value={a}>
                          {areaLabel(a)}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={t("portal.photos.note")}
                      placeholder={t("portal.photos.notePlaceholder")}
                      value={p.note}
                      maxLength={300}
                      onChange={(e) => setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, note: e.target.value } : x)))}
                      className="block w-full rounded-lg border border-gray-300 px-2.5 py-2 text-sm"
                    />
                    <div className="flex justify-between">
                      <label className="inline-flex cursor-pointer items-center gap-1 text-sm text-brand-700 hover:underline">
                        <RefreshCw className="h-3.5 w-3.5" /> {t("portal.photos.replace")}
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => replacePhoto(p.id, e.target.files)} />
                      </label>
                      <button type="button" onClick={() => removePhoto(p.id)} className="inline-flex items-center gap-1 text-sm text-red-700 hover:underline">
                        <Trash2 className="h-3.5 w-3.5" /> {t("portal.photos.remove")}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Textarea name="conditionNotes" label={t("portal.quote.conditionNotes")} hint={t("portal.quote.conditionHint")} rows={3} />
          {areas.filter((a) => a !== "OTHER").length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-gray-700">{t("portal.quote.areaNotes")}</p>
              {areas
                .filter((a) => a !== "OTHER")
                .map((a) => (
                  <Input key={a} name={`areaNote_${a}`} label={areaLabel(a)} placeholder={t("portal.quote.areaNotePlaceholder")} />
                ))}
            </div>
          )}
        </div>

        {/* STEP 6 — additional information */}
        <div className={cn("space-y-4", hidden(5))}>
          <p className="text-sm text-gray-600">{t("portal.quote.notesIntro")}</p>
          <Textarea name="specialRequirements" label={t("portal.quote.special")} rows={2} />
          <Textarea name="pets" label={t("portal.quote.pets")} placeholder={t("portal.quote.petsPlaceholder")} rows={2} defaultValue={initial?.pets ?? ""} />
          <Textarea name="attention" label={t("portal.quote.attention")} rows={2} />
          <Textarea name="products" label={t("portal.quote.products")} rows={2} />
          <Textarea name="otherNotes" label={t("portal.quote.other")} rows={2} />
        </div>

        {/* STEP 7 — review */}
        {step === 6 && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">{t("portal.quote.reviewIntro")}</p>
            <Section
              i={0}
              title={t("portal.quote.steps.contact")}
              rows={[
                [t("portal.profile.fullName"), snap.contactName],
                [t("customers.phone"), snap.contactPhone],
                [t("customers.email"), snap.contactEmail],
                [t("portal.quote.propertyAddress"), reviewAddress],
                [t("portal.profile.language"), LOCALE_NAMES[(snap.locale as keyof typeof LOCALE_NAMES) ?? "en"]],
              ]}
            />
            <Section
              i={1}
              title={t("portal.quote.steps.property")}
              rows={[
                [t("properties.bedrooms"), snap.bedrooms],
                [t("properties.bathrooms"), snap.bathrooms],
                [t("portal.quote.size"), snap.sizeSqft],
                [t("portal.quote.floors"), snap.floors],
                [t("portal.quote.propertyType"), facts.propertyType ? t(`portal.propertyTypes.${facts.propertyType}`) : null],
                [t("portal.quote.propertyNotes"), snap.propertyNotes],
              ]}
            />
            <Section
              i={2}
              title={t("portal.quote.steps.cleaning")}
              rows={[
                [t("portal.quote.areas"), areas.map(areaLabel).join(", ") + (snap.otherAreas ? ` (${snap.otherAreas})` : "")],
                [t("portal.quote.cleaningType"), cleaningType ? t(`portal.cleaningTypes.${cleaningType}`) + (snap.cleaningTypeOther ? ` — ${snap.cleaningTypeOther}` : "") : null],
              ]}
            />
            <Section
              i={3}
              title={t("portal.quote.steps.frequency")}
              rows={[
                [t("portal.quote.frequency"), frequency ? t(`portal.frequencies.${frequency}`) + (snap.frequencyCustom ? ` — ${snap.frequencyCustom}` : "") : null],
                [t("portal.quote.schedulingNotes"), snap.schedulingNotes],
              ]}
            />
            <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">{t("portal.quote.steps.photos")}</p>
                <button type="button" onClick={() => setStep(4)} className="text-sm font-medium text-brand-700 hover:underline">
                  {t("common.edit")}
                </button>
              </div>
              {photos.length ? (
                <div className="flex flex-wrap gap-2">
                  {photos.map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p.id} src={p.url} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">{t("portal.photos.none")}</p>
              )}
              {snap.conditionNotes && <p className="mt-2 whitespace-pre-line text-sm text-gray-900">{snap.conditionNotes}</p>}
            </div>
            <Section
              i={5}
              title={t("portal.quote.steps.notes")}
              rows={[
                [t("portal.quote.special"), snap.specialRequirements],
                [t("portal.quote.pets"), snap.pets],
                [t("portal.quote.attention"), snap.attention],
                [t("portal.quote.products"), snap.products],
                [t("portal.quote.other"), snap.otherNotes],
              ]}
            />
            <p className="rounded-xl bg-gray-50 p-4 text-xs text-gray-600">{t("portal.quote.notBooking")}</p>
          </div>
        )}

        {/* Navigation */}
        <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {step > 0 ? (
            <button type="button" onClick={back} className={cn(buttonClass("secondary", "lg"), "h-12")}>
              <ChevronLeft className="h-4 w-4" /> {t("common.back")}
            </button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <button type="submit" className={cn(buttonClass("primary", "lg"), "h-12 sm:min-w-[10rem]")}>
              {t("portal.quote.continue")} <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button type="submit" disabled={pending} className={cn(buttonClass("primary", "lg"), "h-12 sm:min-w-[14rem]")}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t("portal.quote.submit")}
            </button>
          )}
        </div>
      </form>
    </FormErrors>
  );
}
