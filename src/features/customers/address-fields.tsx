"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MapPin } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { Input, Select } from "@/components/form";

type Addr = { street?: string; unit?: string | null; city?: string; state?: string; zip?: string; country?: string; lat?: number | null; lng?: number | null; verified?: boolean };
type Suggestion = { label: string; street: string; city: string; state: string; zip: string; country: string; lat: number; lng: number };

const COUNTRIES = ["US", "CA", "MX", "BR", "PT", "ES", "GB"];

/**
 * Address form (street, unit, city, state, ZIP, country). When a geocoding provider is
 * configured, typing a street shows suggestions; picking one fills all fields and marks
 * the address as verified. Without a provider the fields work as normal inputs.
 */
export function AddressFields({
  prefix = "",
  defaults,
  geocoding,
  required = true,
}: {
  prefix?: string;
  defaults?: Addr;
  geocoding: boolean;
  required?: boolean;
}) {
  const t = useT();
  const [a, setA] = useState<Addr>({ country: "US", ...defaults });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const n = (k: string) => `${prefix}${k}`;

  const set = (k: keyof Addr, v: string) => setA((x) => ({ ...x, [k]: v, verified: false, lat: null, lng: null }));

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function onStreet(v: string) {
    set("street", v);
    if (!geocoding) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (v.trim().length < 4) return setSuggestions([]);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(v)}&country=${a.country || "US"}`);
        const json = await res.json();
        setSuggestions(json.suggestions ?? []);
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 300);
  }

  function pick(s: Suggestion) {
    setA({ ...a, street: s.street, city: s.city, state: s.state, zip: s.zip, country: s.country, lat: s.lat, lng: s.lng, verified: true });
    setOpen(false);
    setSuggestions([]);
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
      <div className="relative sm:col-span-4">
        <Input
          name={n("street")}
          label={t("address.street")}
          required={required}
          autoComplete="off"
          value={a.street ?? ""}
          onChange={(e) => onStreet(e.target.value)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onFocus={() => suggestions.length && setOpen(true)}
          placeholder={t("address.streetPlaceholder")}
        />
        {open && suggestions.length > 0 && (
          <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg">
            {suggestions.map((s) => (
              <li key={s.label}>
                <button type="button" onMouseDown={() => pick(s)} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Input name={n("unit")} label={t("address.unit")} wrapperClass="sm:col-span-2" value={a.unit ?? ""} onChange={(e) => set("unit", e.target.value)} />
      <Input name={n("city")} label={t("address.city")} required={required} wrapperClass="sm:col-span-2" value={a.city ?? ""} onChange={(e) => set("city", e.target.value)} />
      <Input name={n("state")} label={t("address.state")} required={required} wrapperClass="sm:col-span-1" value={a.state ?? ""} onChange={(e) => set("state", e.target.value)} />
      <Input name={n("zip")} label={t("address.zip")} required={required} wrapperClass="sm:col-span-1" inputMode="numeric" value={a.zip ?? ""} onChange={(e) => set("zip", e.target.value)} />
      <Select
        name={n("country")}
        label={t("address.country")}
        wrapperClass="sm:col-span-2"
        value={a.country ?? "US"}
        onChange={(e) => set("country", e.target.value)}
        options={COUNTRIES.map((c) => ({ value: c, label: t(`countries.${c}`) }))}
      />
      <input type="hidden" name={n("lat")} value={a.lat ?? ""} />
      <input type="hidden" name={n("lng")} value={a.lng ?? ""} />
      <input type="hidden" name={n("verified")} value={a.verified ? "true" : "false"} />
      <div className="text-xs sm:col-span-6">
        {a.verified ? (
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> {t("address.verified")}
          </span>
        ) : geocoding ? (
          <span className="text-gray-500">{t("address.pickSuggestion")}</span>
        ) : (
          <span className="text-gray-500">{t("address.manualEntry")}</span>
        )}
      </div>
    </div>
  );
}
