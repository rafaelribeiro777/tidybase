"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { buttonClass } from "./ui";

/**
 * In-app confirmation dialog. Used instead of the browser's window.confirm(), which some
 * browsers (embedded/in-app browsers, some phones) block — they silently answer "Cancel".
 */
export function ConfirmDialog({
  open,
  message,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  message: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={message}>
      <div className="absolute inset-0 bg-gray-900/40" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
        <p className="text-sm text-gray-900">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={buttonClass("secondary", "md")}>
            {t("common.cancel")}
          </button>
          <button ref={confirmRef} type="button" onClick={onConfirm} className={buttonClass(danger ? "danger" : "primary", "md")}>
            {t("common.confirm")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
