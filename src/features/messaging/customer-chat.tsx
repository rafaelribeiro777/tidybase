"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import type { ActionResult } from "@/lib/validation";
import { ActionForm, FieldError, SubmitButton } from "@/components/form";
import { buttonClass, cn } from "@/components/ui";
import { PhotoPicker } from "@/features/portal/photo-picker";
import type { MessageTranslation } from "./language";
import { TranslatedBody, useTranslationRefresh } from "./translated-body";

export type ChatMsg = {
  id: string;
  sender: string;
  senderName: string | null;
  body: string;
  hasAttachment: boolean;
  createdAt: Date | string;
  read: boolean;
  translation?: MessageTranslation | null;
};

/**
 * Customer ↔ supervisor chat. viewer="customer": the customer side (may start the conversation).
 * viewer="staff": supervisor/manager side (can only reply — the server refuses anything else).
 */
export function CustomerChat({
  messages,
  viewer,
  action,
  fields,
  canStart,
  allowAttachments,
  counterpartLabel,
}: {
  messages: ChatMsg[];
  viewer: "customer" | "staff";
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  fields?: Record<string, string>;
  canStart?: boolean;
  allowAttachments?: boolean;
  counterpartLabel: string;
}) {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const [composing, setComposing] = useState(messages.length > 0);
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    // Scroll only the thread's own box: scrollIntoView would also scroll the whole page on phones.
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);
  useEffect(() => {
    const i = setInterval(() => router.refresh(), 20000);
    return () => clearInterval(i);
  }, [router]);
  useTranslationRefresh(messages);

  if (!composing && viewer === "customer") {
    return (
      <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <MessageCircle className="h-7 w-7" />
        </span>
        <p className="max-w-sm text-sm text-gray-600">{t("portal.messages.startText", { name: counterpartLabel })}</p>
        {canStart && (
          <button type="button" onClick={() => setComposing(true)} className={cn(buttonClass("primary", "lg"), "h-12")}>
            <MessageCircle className="h-5 w-5" /> {t("portal.messages.contact")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="max-h-[60vh] min-h-[12rem] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="py-8 text-center text-sm text-gray-500">{t("portal.messages.firstHint", { name: counterpartLabel })}</p>}
        {messages.map((m) => {
          const mine = viewer === "customer" ? m.sender === "CUSTOMER" : m.sender !== "CUSTOMER";
          const label = m.sender === "CUSTOMER" ? (viewer === "customer" ? t("portal.thread.you") : counterpartLabel) : `${m.senderName ?? ""}${m.sender === "SUPERVISOR" ? ` · ${t("roles.SUPERVISOR")}` : ""}`;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm", mine ? "bg-ink text-white" : "bg-gray-100 text-gray-900")}>
                <p className={cn("mb-0.5 text-[11px] font-medium", mine ? "text-brand-100" : "text-gray-500")}>{label}</p>
                <TranslatedBody body={m.body} translation={m.translation} mine={mine} />
                {m.hasAttachment && (
                  <a href={`/api/portal/attachments/${m.id}`} target="_blank" rel="noopener noreferrer" className="mt-2 block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/portal/attachments/${m.id}`} alt="" className="max-h-48 rounded-lg object-cover" />
                  </a>
                )}
                <p className={cn("mt-1 text-[11px]", mine ? "text-brand-100" : "text-gray-500")}>
                  {fmt.dateTime(new Date(m.createdAt))}
                  {mine && m.read && ` · ${t("portal.messages.read")}`}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <ActionForm
        key={formKey}
        action={action}
        silent
        onSuccess={() => {
          setFormKey((k) => k + 1);
          router.refresh();
        }}
        className="space-y-2 border-t border-gray-100 p-3"
      >
        {Object.entries(fields ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <textarea
              name="body"
              rows={2}
              autoFocus={viewer === "customer" && messages.length === 0}
              placeholder={t("messages.placeholder")}
              aria-label={t("messages.placeholder")}
              className="block w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
            <FieldError name="body" />
          </div>
          <SubmitButton icon={<Send className="h-4 w-4" />}>{t("messages.send")}</SubmitButton>
        </div>
        {allowAttachments && <PhotoPicker name="attachment" compact />}
      </ActionForm>
    </div>
  );
}
