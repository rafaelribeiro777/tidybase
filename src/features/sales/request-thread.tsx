"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, ImagePlus, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import type { ActionResult } from "@/lib/validation";
import { ActionForm, Checkbox, FieldError, SubmitButton } from "@/components/form";
import { cn } from "@/components/ui";
import { downscaleImage } from "@/features/portal/image-utils";
import type { MessageTranslation } from "@/features/messaging/language";
import { TranslatedBody, useTranslationRefresh } from "@/features/messaging/translated-body";

type Msg = { id: string; author: string; authorName: string | null; body: string; createdAt: Date | string; translation?: MessageTranslation | null };

/**
 * Conversation about a quote request. `viewer` decides which side is "mine". Automated messages
 * are always labeled as such, so nobody mistakes them for a person.
 */
export function RequestThread({
  messages,
  viewer,
  action,
  fields,
  companyName,
  closed,
  allowPhotos,
  allowAskInfo,
}: {
  messages: Msg[];
  viewer: "customer" | "staff";
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  fields: Record<string, string>;
  companyName: string;
  closed?: boolean;
  allowPhotos?: boolean;
  allowAskInfo?: boolean;
}) {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    // Scroll only the thread's own box: scrollIntoView would also scroll the whole page on phones.
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);
  useTranslationRefresh(messages);

  const who = (m: Msg) => {
    if (m.author === "AI") return t("portal.thread.assistant");
    if (m.author === "SYSTEM") return t("portal.thread.automatic");
    if (m.author === "CUSTOMER") return viewer === "customer" ? t("portal.thread.you") : (m.authorName ?? t("customers.customer"));
    return viewer === "customer" ? `${m.authorName ?? ""} · ${companyName}` : (m.authorName ?? companyName);
  };

  return (
    <div className="flex flex-col">
      <div className="max-h-[28rem] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="py-6 text-center text-sm text-gray-500">{t("portal.thread.empty")}</p>}
        {messages.map((m) => {
          const mine = viewer === "customer" ? m.author === "CUSTOMER" : m.author === "STAFF";
          const auto = m.author === "AI" || m.author === "SYSTEM";
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm",
                  mine ? "bg-ink text-white" : auto ? "border border-brand-200 bg-brand-50 text-brand-900" : "bg-gray-100 text-gray-900",
                )}
              >
                <p className={cn("mb-0.5 flex items-center gap-1 text-[11px] font-medium", mine ? "text-brand-100" : auto ? "text-brand-700" : "text-gray-500")}>
                  {auto && <Bot className="h-3 w-3" />}
                  {who(m)}
                </p>
                <TranslatedBody body={m.body} translation={m.translation} mine={mine} />
                <p className={cn("mt-1 text-[11px]", mine ? "text-brand-100" : "text-gray-500")}>{fmt.dateTime(new Date(m.createdAt))}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {closed ? (
        <p className="border-t border-gray-100 px-4 py-3 text-center text-xs text-gray-500">{t("portal.quote.closed")}</p>
      ) : (
        <ActionForm
          action={action}
          resetOnSuccess
          onSuccess={() => {
            setCount(0);
            router.refresh();
          }}
          className="space-y-2 border-t border-gray-100 p-3"
        >
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <textarea
                name="body"
                rows={2}
                placeholder={t("messages.placeholder")}
                aria-label={t("messages.placeholder")}
                className="block w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
              <FieldError name="body" />
              <FieldError name="photos" />
            </div>
            <SubmitButton icon={<Send className="h-4 w-4" />}>{t("messages.send")}</SubmitButton>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {allowPhotos && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-brand-700 hover:underline">
                <ImagePlus className="h-4 w-4" /> {count ? t("portal.photos.selected", { count }) : t("portal.photos.addMore")}
                <input
                  type="file"
                  name="photos"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    const files = Array.from(input.files ?? []).slice(0, 6);
                    const dt = new DataTransfer();
                    for (const f of files) dt.items.add(await downscaleImage(f));
                    input.files = dt.files;
                    setCount(files.length);
                  }}
                />
              </label>
            )}
            {allowAskInfo && <Checkbox name="askInfo" value="true" label={t("requests.askInfo")} />}
          </div>
        </ActionForm>
      )}
    </div>
  );
}
