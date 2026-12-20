import { notFound } from "next/navigation";
import { ExternalLink, EyeOff, MapPin, MessageSquare, Navigation } from "lucide-react";
import { requireWorker } from "@/lib/context";
import { endTime } from "@/lib/dates";
import { formatMinutes } from "@/features/team/payroll";
import { mapsLink } from "@/features/customers/geocode";
import { APPOINTMENT_TONES } from "@/lib/status";
import { loadJob } from "@/features/jobs/job-access";
import { Badge, Card, DL, LinkButton, PageHeader, buttonClass } from "@/components/ui";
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
  // Cancelled or skipped visits are not worked or paid: no stopwatch (unless time was recorded) and no pay estimate.
  const called = job.status === "CANCELLED" || job.status === "SKIPPED";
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

      {/* The stopwatch is the first thing a Supervisor needs on site, so it sits right under the header. */}
      {job.caps.stopwatch && !(called && job.timeEntries.length === 0) && <JobStopwatch job={job} />}

      {job.address ? (
        <Card title={t("properties.serviceAddress")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-start gap-2 text-base font-medium text-gray-900">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
              <span className="[overflow-wrap:anywhere]">
                {job.address.street}
                {job.address.unit ? `, ${job.address.unit}` : ""}, {job.address.city}, {job.address.state} {job.address.zip}
              </span>
            </p>
            <a href={mapsLink(job.address)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "w-full sm:w-auto")}>
              <Navigation className="h-4 w-4" aria-hidden /> {t("appointments.openMap")} <ExternalLink className="h-3.5 w-3.5 text-gray-400" aria-hidden />
            </a>
          </div>
        </Card>
      ) : (
        <p className="flex items-center gap-3 rounded-2xl border border-gray-200/80 bg-white px-5 py-4 text-sm text-gray-600 shadow-soft">
          <EyeOff className="h-5 w-5 shrink-0 text-gray-400" aria-hidden />
          {t("work.addressHidden")}
        </p>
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
                      <span key={c.cleanerId} className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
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
          {job.myPay && !called ? (
            <>
              <p className="text-3xl font-semibold tracking-tight tabular-nums text-gray-900">{fmt.money(job.myPay.cents)}</p>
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

      <JobChecklist job={job} />
      <JobPhotos job={job} />
    </div>
  );
}
