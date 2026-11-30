import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { endTime } from "@/lib/dates";
import { formatAddress } from "@/features/customers/geocode";
import { APPOINTMENT_TONES, describeRecurrence } from "@/lib/status";
import { loadMyAppointment } from "@/features/portal/portal-data";
import { Badge, Card, DL, Notice } from "@/components/ui";
import { ChangeRequest } from "./change-request";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.schedule") };
}

export default async function MyVisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await requireCustomer();
  const { t, fmt } = c;
  const a = await loadMyAppointment(c, id);
  if (!a) notFound();
  const requests = await db.scheduleRequest.findMany({
    where: { appointmentId: a.id, customerId: c.customerId },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, kind: true, status: true, preferredDate: true, preferredTime: true, reason: true, response: true, createdAt: true },
  });
  const pending = requests.find((r) => r.status === "PENDING");
  const changeable = a.status === "SCHEDULED" && a.date >= c.today && !pending;
  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal/schedule" className="text-sm text-gray-500 hover:text-gray-800">
          ← {t("portal.nav.schedule")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 first-letter:uppercase">{fmt.date(a.date, "full")}</h1>
          <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`portal.visitStatus.${a.status}`)}</Badge>
        </div>
        <p className="mt-1 text-gray-600">
          {fmt.time(a.startTime)} – {fmt.time(endTime(a.startTime, a.durationMin))}
        </p>
      </div>
      <Card>
        <DL
          items={[
            { label: t("portal.schedule.service"), value: a.serviceType?.name ?? t("invoices.cleaningService") },
            { label: t("portal.schedule.frequency"), value: a.series ? describeRecurrence(t, a.series) : t("frequency.ONE_TIME") },
            { label: t("portal.schedule.address"), value: formatAddress(a.property) },
            { label: t("portal.schedule.instructions"), value: a.instructions },
          ]}
        />
      </Card>
      {requests.map((r) => (
        <Notice key={r.id} tone={r.status === "PENDING" ? "warn" : r.status === "DONE" ? "success" : "info"}>
          <p className="font-medium">{t(`portal.schedule.request.${r.kind}`)} · {t(`portal.schedule.requestStatus.${r.status}`)}</p>
          {r.preferredDate && (
            <p>
              {t("portal.schedule.preferred")}: {fmt.date(r.preferredDate, "long")}
              {r.preferredTime ? ` · ${fmt.time(r.preferredTime)}` : ""}
            </p>
          )}
          {r.reason && <p className="whitespace-pre-line">{r.reason}</p>}
          {r.response && <p className="mt-1 whitespace-pre-line">{t("portal.schedule.response")}: {r.response}</p>}
        </Notice>
      ))}
      {changeable && <ChangeRequest appointmentId={a.id} minDate={c.today} />}
      {a.status === "SCHEDULED" && <p className="text-xs text-gray-500">{t("portal.schedule.policy", { company: c.company.name })}</p>}
    </div>
  );
}
