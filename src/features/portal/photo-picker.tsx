"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { FieldError, Label } from "@/components/form";
import { downscaleImage } from "./image-utils";

/** Single image input with preview (profile photo, message attachment). Works with ActionForm. */
export function PhotoPicker({ name, label, current, compact }: { name: string; label?: string; current?: string | null; compact?: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return setPreview(null);
    const small = await downscaleImage(f, 800);
    if (small !== f && input.current) {
      const dt = new DataTransfer();
      dt.items.add(small);
      input.current.files = dt.files;
    }
    setPreview(URL.createObjectURL(small));
  }

  function clear() {
    if (input.current) input.current.value = "";
    setPreview(null);
  }

  const shown = preview ?? current ?? null;
  return (
    <div>
      {label && <Label>{label}</Label>}
      <div className="flex items-center gap-3">
        {!compact && (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-400">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shown ? <img src={shown} alt="" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6" />}
          </span>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50">
          <Camera className="h-4 w-4" />
          {preview ? t("portal.photos.replace") : t("portal.photos.choose")}
          <input ref={input} type="file" name={name} accept="image/*" className="sr-only" onChange={onChange} />
        </label>
        {preview && (
          <>
            {compact && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-10 w-10 rounded-md object-cover" />
            )}
            <button type="button" onClick={clear} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100" aria-label={t("portal.photos.remove")}>
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
      <FieldError name={name} />
    </div>
  );
}
