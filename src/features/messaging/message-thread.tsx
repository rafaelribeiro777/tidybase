"use client";

import { useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { sendMessage } from "@/features/messaging/message-actions";
import { ActionForm, FieldError, SubmitButton } from "@/components/form";
import { cn } from "@/components/ui";
import type { MessageTranslation } from "./language";
import { TranslatedBody, useTranslationRefresh } from "./translated-body";

type Msg = {
  id: string;
  body: string;
  fromAdmin: boolean;
  createdAt: Date | string;
  senderName: string | null;
  appointmentId: string | null;
  translation?: MessageTranslation | null;
};

/** Chat-style thread. `viewerIsAdmin` decides which side counts as "mine". */
export function MessageThread({
  messages,
  viewerIsAdmin,
  threadUserId,
  appointmentId,
  jobHrefPrefix,
}: {
  messages: Msg[];
  viewerIsAdmin: boolean;
  threadUserId?: string;
  appointmentId?: string;
  jobHrefPrefix?: string;
}) {
  const { t, fmt } = useI18n();
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Scroll only the thread's own box: scrollIntoView would also scroll the whole page on phones.
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);
  // Light polling so new messages appear without a manual refresh.
  useEffect(() => {
    const i = setInterval(() => router.refresh(), 20000);
    return () => clearInterval(i);
  }, [router]);
  useTranslationRefresh(messages);
  return (
    <div className="flex flex-col rounded-xl border border-gray-200 bg-white shadow-soft">
      <div className="max-h-[60vh] min-h-[16rem] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="py-10 text-center text-sm text-gray-500">{t("messages.empty")}</p>}
        {messages.map((m) => {
          const mine = m.fromAdmin === viewerIsAdmin;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm", mine ? "bg-ink text-white" : "bg-gray-100 text-gray-900")}>
                <TranslatedBody body={m.body} translation={m.translation} mine={mine} />
                <p className={cn("mt-1 text-[11px]", mine ? "text-brand-100" : "text-gray-500")}>
                  {m.fromAdmin && !viewerIsAdmin ? t("messages.management") : m.senderName ?? ""}
                  {(m.senderName || (m.fromAdmin && !viewerIsAdmin)) && " · "}
                  {fmt.dateTime(new Date(m.createdAt))}
                  {m.appointmentId && jobHrefPrefix && (
                    <a href={`${jobHrefPrefix}${m.appointmentId}`} className="ml-1 underline">
                      {t("messages.aboutJob")}
                    </a>
                  )}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <ActionForm action={sendMessage} resetOnSuccess silent onSuccess={() => router.refresh()} className="flex items-end gap-2 border-t border-gray-100 p-3">
        {threadUserId && <input type="hidden" name="threadUserId" value={threadUserId} />}
        {appointmentId && <input type="hidden" name="appointmentId" value={appointmentId} />}
        <div className="flex-1">
          <textarea
            name="body"
            rows={2}
            placeholder={t("messages.placeholder")}
            aria-label={t("messages.placeholder")}
            className="block w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
            }}
          />
          <FieldError name="body" />
        </div>
        <SubmitButton icon={<Send className="h-4 w-4" />}>{t("messages.send")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
