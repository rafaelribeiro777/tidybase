"use client";

// A message body shown in the reader's language, with a one-click way back to the original.
// Used by every conversation: staff threads, customer chat and quote-request threads.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/components/ui";
import type { MessageTranslation } from "./language";

function languageName(code: string, locale: string) {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function TranslatedBody({ body, translation, mine }: { body: string; translation?: MessageTranslation | null; mine?: boolean }) {
  const { t, locale } = useI18n();
  const [showOriginal, setShowOriginal] = useState(false);
  const muted = mine ? "text-brand-100" : "text-gray-500";
  const text = "whitespace-pre-wrap [overflow-wrap:anywhere]";

  if (!translation) return <p className={text}>{body}</p>;
  if (translation.text === null) {
    return (
      <>
        <p className={text}>{body}</p>
        <p className={cn("mt-1 inline-flex items-center gap-1 text-[11px] italic", muted)}>
          <Languages className="h-3 w-3" aria-hidden /> {t("messages.translating")}
        </p>
      </>
    );
  }
  const from = translation.from ? languageName(translation.from, locale) : null;
  return (
    <>
      <p className={text} lang={showOriginal ? (translation.from ?? undefined) : locale}>
        {showOriginal ? body : translation.text}
      </p>
      <button
        type="button"
        onClick={() => setShowOriginal((v) => !v)}
        aria-pressed={showOriginal}
        className={cn("mt-1 inline-flex items-center gap-1 text-left text-[11px] underline-offset-2 hover:underline", muted)}
      >
        <Languages className="h-3 w-3 shrink-0" aria-hidden />
        {showOriginal
          ? t("messages.showTranslation")
          : `${from ? t("messages.translatedFrom", { language: from }) : t("messages.translated")} · ${t("messages.showOriginal")}`}
      </button>
    </>
  );
}

/**
 * While some messages are still being translated in the background, refreshes the page every few
 * seconds (at most 8 times) so the translations appear without the reader doing anything.
 * `messages` must be the array from the server: a new one arrives after every refresh.
 */
export function useTranslationRefresh(messages: { translation?: MessageTranslation | null }[]) {
  const router = useRouter();
  const tries = useRef(0);
  const pending = messages.some((m) => m.translation && m.translation.text === null);
  useEffect(() => {
    if (!pending) {
      tries.current = 0;
      return;
    }
    if (tries.current >= 8) return;
    const timer = setTimeout(() => {
      tries.current += 1;
      router.refresh();
    }, 3000);
    return () => clearTimeout(timer);
  }, [pending, messages, router]);
}
