import { Clock, MapPin, Repeat, Sparkles, StickyNote } from "lucide-react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { endTime } from "@/lib/dates";
import { formatAddress } from "@/features/customers/geocode";
import { APPOINTMENT_TONES, describeRecurrence } from "@/lib/status";
import { loadMyAppointment } from "@/features/portal/portal-data";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { Honeycomb } from "@/components/logo";
import { InfoRow } from "@/features/portal/info-row";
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
      <PageHeader title={t("portal.visit.title")} back={{ href: "/portal/schedule", label: t("portal.nav.schedule") }} />
      <Card className="-mt-2 overflow-hidden" padded={false}>
        <div className="relative overflow-hidden bg-ink px-5 py-5 text-white sm:px-6">
          <Honeycomb className="-right-10 -top-16 h-48 opacity-20" />
          <p className="relative text-xl font-semibold leading-snug first-letter:uppercase sm:text-2xl">{fmt.date(a.date, "full")}</p>
          <p className="relative mt-0.5 flex items-center gap-1.5 text-white/75">
            <Clock className="h-4 w-4" aria-hidden />
            {fmt.time(a.startTime)} – {fmt.time(endTime(a.startTime, a.durationMin))}
          </p>
        </div>
        <dl className="grid gap-4 px-5 py-5 text-sm sm:grid-cols-2 sm:px-6">
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`portal.visitStatus.${a.status}`)}</Badge>
            {pending && <Badge tone="orange">{t("portal.schedule.changeRequested")}</Badge>}
          </div>
          <InfoRow icon={Sparkles} label={t("portal.schedule.service")} value={a.serviceType?.name ?? t("invoices.cleaningService")} />
          <InfoRow icon={Repeat} label={t("portal.schedule.frequency")} value={a.series ? describeRecurrence(t, a.series) : t("frequency.ONE_TIME")} />
          <InfoRow icon={MapPin} label={t("portal.schedule.address")} value={formatAddress(a.property)} className="sm:col-span-2" />
          {a.instructions && <InfoRow icon={StickyNote} label={t("portal.schedule.instructions")} value={a.instructions} className="sm:col-span-2" />}
        </dl>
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
