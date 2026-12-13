import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { Badge, Card } from "@/components/ui";

/** Shows emails sent (or queued without a provider) for a quote/invoice/booking. */
export async function EmailHistory({ companyId, relatedType, relatedId }: { companyId: string; relatedType: string; relatedId: string }) {
  const { t, fmt } = await requireCtx();
  const emails = await db.emailLog.findMany({ where: { companyId, relatedType, relatedId }, orderBy: { createdAt: "desc" }, take: 10 });
  if (!emails.length) return null;
  return (
    <Card title={t("email.history")}>
      <ul className="space-y-2 text-sm">
        {emails.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-gray-700">
              {fmt.dateTime(e.createdAt)} · {e.to}
            </span>
            <Badge tone={e.status === "SENT" ? "green" : e.status === "FAILED" ? "red" : "orange"}>{t(`email.status.${e.status}`)}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
