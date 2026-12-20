"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

type Toast = { id: number; tone: "success" | "error" | "info"; text: string };
const Ctx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tr = useT(); // always mounted inside I18nProvider (see providers.tsx)
  const push = useCallback((text: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.tone === "success" ? CheckCircle2 : t.tone === "error" ? AlertCircle : Info;
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm shadow-lg"
              role="status"
            >
              <Icon
                className={
                  t.tone === "success" ? "h-5 w-5 shrink-0 text-emerald-600" : t.tone === "error" ? "h-5 w-5 shrink-0 text-red-600" : "h-5 w-5 shrink-0 text-brand-600"
                }
              />
              <p className="flex-1 text-gray-800">{t.text}</p>
              <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-gray-400 hover:text-gray-600" aria-label={tr("common.close")}>
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}

/** Shows a toast for ?toast=<i18nKey> after a redirect, then cleans the URL. */
export function FlashToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const t = useT();
  const key = params.get("toast");
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!key) {
      handled.current = null;
      return;
    }
    if (handled.current === key) return;
    handled.current = key;
    // Only real message keys become toasts: unknown text (t() falls back to the key) is dropped, so a link
    // can't show arbitrary words as an official message. The URL is cleaned either way.
    const text = t(key);
    const toneParam = params.get("tone");
    const tone: Toast["tone"] = toneParam === "error" || toneParam === "info" ? toneParam : "success";
    if (text !== key) toast(text, tone);
    const next = new URLSearchParams(params.toString());
    next.delete("toast");
    next.delete("tone");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
