import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { T } from "@/lib/i18n/translate";
import type { Formatters } from "@/lib/format";
import type { listStaffConversations } from "@/features/messaging/customer-conversations";
import { Card, EmptyState, cn } from "@/components/ui";

type Row = Awaited<ReturnType<typeof listStaffConversations>>[number];

/** Customer conversations for staff. There's deliberately no "new conversation" button: customers write first. */
export function CustomerConversationList({ rows, hrefPrefix, t, fmt, showSupervisor }: { rows: Row[]; hrefPrefix: string; t: T; fmt: Formatters; showSupervisor?: boolean }) {
  return (
    <Card padded={false}>
      {rows.length === 0 ? (
        <EmptyState icon={MessageCircle} title={t("convo.empty")} text={t("convo.emptyText")} />
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`${hrefPrefix}${r.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50">
                <MessageCircle className="h-4 w-4 shrink-0 text-gray-400" />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm text-gray-900", r.unread > 0 && "font-semibold")}>
                    {r.customerName}
                    {showSupervisor && <span className="ml-2 text-xs font-normal text-gray-500">→ {r.supervisorName ?? t("convo.office")}</span>}
                  </p>
                  <p className="truncate text-sm text-gray-500">{r.last ? `${r.last.sender === "CUSTOMER" ? "" : `${t("messages.you")}: `}${r.last.body}` : ""}</p>
                </div>
                <div className="shrink-0 text-right text-xs text-gray-500">
                  {fmt.dateTime(r.lastMessageAt)}
                  {r.unread > 0 && <span className="ml-auto mt-1.5 flex h-5 w-fit min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 font-semibold text-ink">{r.unread}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
