import { notFound } from "next/navigation";
import { ExternalLink, MapPin, MessageSquare } from "lucide-react";
import { requireWorker } from "@/lib/context";
import { endTime } from "@/lib/dates";
import { formatMinutes } from "@/features/team/payroll";
import { mapsLink } from "@/features/customers/geocode";
import { APPOINTMENT_TONES } from "@/lib/status";
import { loadJob } from "@/features/jobs/job-access";
import { Badge, Card, DL, LinkButton, PageHeader } from "@/components/ui";
import { JobChecklist, JobPhotos, JobStopwatch } from "@/features/jobs/job-ops";
import { HomeAccessCard } from "@/features/customers/home-access-card";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.job") };
}

export default async function WorkJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireWorker();
  const { t, fmt } = m;
  // loadJob only matches jobs this worker is assigned to, and only selects the fields their role may see.
  const job = await loadJob(m, id);
  if (!job) notFound();
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/work", label: t("work.myJobs") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {job.serviceName ?? t("invoices.cleaningService")}
            <Badge tone={APPOINTMENT_TONES[job.status]}>{t(`status.appointment.${job.status}`)}</Badge>
          </span>
        }
        subtitle={`${fmt.date(job.date, "full")} · ${fmt.time(job.startTime)} – ${fmt.time(endTime(job.startTime, job.durationMin))}`}
        actions={
          <LinkButton href={`/work/messages?job=${job.id}`} variant="secondary" icon={MessageSquare}>
            {t("work.messageManagement")}
          </LinkButton>
        }
      />

      {job.address ? (
        <Card title={t("properties.serviceAddress")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-base font-medium text-gray-900">
              {job.address.street}
              {job.address.unit ? `, ${job.address.unit}` : ""}, {job.address.city}, {job.address.state} {job.address.zip}
            </p>
            <a href={mapsLink(job.address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
              <MapPin className="h-4 w-4" /> {t("appointments.openMap")} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </Card>
      ) : (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">{t("work.addressHidden")}</p>
      )}

      <HomeAccessCard data={job.homeAccess} hidden={job.homeAccessHidden} t={t} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card title={t("work.jobDetails")}>
          <DL
            items={[
              {
                label: t("properties.details"),
                value: [
                  job.facts.bedrooms != null && t("properties.bedroomsCount", { count: job.facts.bedrooms }),
                  job.facts.bathrooms != null && t("properties.bathroomsCount", { count: job.facts.bathrooms }),
                  job.facts.sizeSqft != null && t("properties.sqftCount", { count: job.facts.sizeSqft }),
                ]
                  .filter(Boolean)
                  .join(" · "),
              },
              { label: t("properties.pets"), value: job.facts.petsNotes },
              { label: t("appointments.instructions"), value: job.instructions },
              {
                label: t("work.crew"),
                value: (
                  <span className="flex flex-wrap gap-1">
                    {job.crew.map((c) => (
                      <span key={c.cleanerId} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                        {c.isMe ? t("work.you") : c.name}
                        {c.position === "SUPERVISOR" && <span className="text-gray-500">· {t("roles.SUPERVISOR")}</span>}
                      </span>
                    ))}
                  </span>
                ),
              },
            ]}
          />
        </Card>
        <Card title={t("work.myPay")}>
          {job.myPay ? (
            <>
              <p className="text-2xl font-semibold tabular-nums text-gray-900">{fmt.money(job.myPay.cents)}</p>
              <p className="text-xs text-gray-500">
                {formatMinutes(job.myPay.minutes)} h · {t(`jobs.basis.${job.myPay.basis}`)}
              </p>
              {job.status !== "COMPLETED" && <p className="mt-2 text-xs text-gray-500">{t("work.payEstimate")}</p>}
            </>
          ) : (
            <p className="text-sm text-gray-500">—</p>
          )}
        </Card>
      </div>

      {job.caps.stopwatch && <JobStopwatch job={job} />}
      <JobChecklist job={job} />
      <JobPhotos job={job} />
    </div>
  );
}
