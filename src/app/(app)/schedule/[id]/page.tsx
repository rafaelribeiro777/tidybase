import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ExternalLink, Pencil, PlayCircle, Receipt, RotateCcw, SkipForward, Trash2, XCircle, StopCircle, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { endTime } from "@/lib/dates";
import { formatAddress, mapsLink } from "@/features/customers/geocode";
import { APPOINTMENT_TONES, describeRecurrence } from "@/lib/status";
import { deleteAppointment, endSeries, setAppointmentStatus } from "@/features/scheduling/appointment-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, DL, LinkButton, Notice, PageHeader } from "@/components/ui";
import { HomeAccessCard } from "@/features/customers/home-access-card";
import { ScheduleRequestPanel } from "./schedule-request-panel";
import { CleanerDots } from "@/features/scheduling/appointment-card";
import { JobChecklist, JobPhotos, JobStopwatch } from "@/features/jobs/job-ops";
import { CrewPay, type CrewPayRow } from "@/features/jobs/crew-pay";
import { loadJob } from "@/features/jobs/job-access";
import { jobPay } from "@/features/team/payroll";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("appointments.details") };
}

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt } = ctx;
  const a = await db.appointment.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      customer: true,
      property: true,
      serviceType: true,
      series: true,
      cleaners: { include: { cleaner: true } },
      invoices: { select: { id: true, number: true, status: true } },
      quote: { select: { id: true, number: true } },
      booking: { select: { id: true } },
      scheduleRequests: { where: { status: "PENDING" }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!a) notFound();
  const job = await loadJob(ctx, a.id);
  const crewPay: CrewPayRow[] = a.cleaners.map((c) => {
    const p = jobPay(c.cleaner, a, job?.minutesWorked || null, c.payOverrideCents);
    return { cleanerId: c.cleanerId, name: c.cleaner.name, position: c.cleaner.position, color: c.cleaner.color, cents: p.cents, minutes: p.minutes, basis: p.basis, overrideCents: c.payOverrideCents };
  });
  const status =(s: string, label: string, Icon: typeof PlayCircle, variant: "primary" | "secondary" | "danger" = "secondary") => (
    <ActionButton action={setAppointmentStatus} fields={{ id: a.id, status: s }} icon={<Icon className="h-4 w-4" />} variant={variant}>
      {label}
    </ActionButton>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ href: `/schedule?date=${a.date}`, label: t("nav.schedule") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {a.customer.name}
            <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
          </span>
        }
        subtitle={`${fmt.date(a.date, "full")} · ${fmt.time(a.startTime)} – ${fmt.time(endTime(a.startTime, a.durationMin))}`}
        actions={
          <LinkButton href={`/schedule/${a.id}/edit`} variant="secondary" icon={Pencil}>
            {t("common.edit")}
          </LinkButton>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        {a.status === "SCHEDULED" && status("IN_PROGRESS", t("appointments.actions.start"), PlayCircle)}
        {(a.status === "SCHEDULED" || a.status === "IN_PROGRESS") && status("COMPLETED", t("appointments.actions.complete"), CheckCircle2, "primary")}
        {a.status === "COMPLETED" &&
          (a.invoices.length ? (
            <LinkButton href={`/invoices/${a.invoices[0].id}`} variant="secondary" size="sm" icon={Receipt}>
              {t("appointments.viewInvoice", { number: a.invoices[0].number })}
            </LinkButton>
          ) : (
            <LinkButton href={`/invoices/new?appointmentId=${a.id}`} size="sm" icon={Receipt}>
              {t("appointments.createInvoice")}
            </LinkButton>
          ))}
        {a.seriesId && a.status === "SCHEDULED" && status("SKIPPED", t("appointments.actions.skip"), SkipForward)}
        {(a.status === "SCHEDULED" || a.status === "IN_PROGRESS") && status("CANCELLED", t("appointments.actions.cancel"), XCircle, "danger")}
        {a.status !== "SCHEDULED" && a.status !== "IN_PROGRESS" && status("SCHEDULED", t("appointments.actions.reopen"), RotateCcw)}
      </div>

      {(a.addressReview || a.scheduleRequests.length > 0) && (
        <div className="mb-6 space-y-3">
          {a.addressReview && (
            <Notice tone="warn">
              {t("cadmin.address.visitFlagged")}{" "}
              <Link href={`/customers/${a.customerId}`} className="font-medium underline">
                {t("cadmin.address.review")}
              </Link>
            </Notice>
          )}
          {a.scheduleRequests.map((r) => (
            <ScheduleRequestPanel key={r.id} req={r} editHref={`/schedule/${a.id}/edit`} />
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {job && <HomeAccessCard data={job.homeAccess} t={t} />}
          <Card title={t("properties.serviceAddress")}>
            <div className="flex items-start justify-between gap-4">
              <div>
                {a.property.label && <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{a.property.label}</p>}
                <p className="text-base font-medium text-gray-900">{formatAddress(a.property)}</p>
                <p className="text-sm text-gray-500">{t(`countries.${a.property.country}`)}</p>
              </div>
              <a href={mapsLink(a.property)} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm text-brand-700 hover:underline">
                <MapPin className="h-4 w-4" /> {t("appointments.openMap")} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="mt-4 border-t border-gray-100 pt-4">
              <DL
                items={[
                  { label: t("properties.pets"), value: a.property.petsNotes },
                  {
                    label: t("properties.details"),
                    value: [
                      a.property.bedrooms != null && t("properties.bedroomsCount", { count: a.property.bedrooms }),
                      a.property.bathrooms != null && t("properties.bathroomsCount", { count: a.property.bathrooms }),
                      a.property.sizeSqft != null && t("properties.sqftCount", { count: a.property.sizeSqft }),
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  },
                ]}
              />
            </div>
          </Card>

          <Card title={t("appointments.details")}>
            <DL
              items={[
                { label: t("appointments.service"), value: a.serviceType?.name },
                { label: t("appointments.price"), value: fmt.money(a.priceCents) },
                { label: t("appointments.duration"), value: t("common.durationValue", { h: Math.floor(a.durationMin / 60), m: String(a.durationMin % 60).padStart(2, "0") }) },
                { label: t("appointments.cleaners"), value: <CleanerDots cleaners={a.cleaners} t={t} /> },
                { label: t("appointments.instructions"), value: a.instructions },
                { label: t("appointments.internalNotes"), value: a.internalNotes },
              ]}
            />
          </Card>

          {job && (
            <>
              <JobStopwatch job={job} admin />
              <CrewPay appointmentId={a.id} rows={crewPay} />
              <JobChecklist job={job} />
              <JobPhotos job={job} />
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card title={t("customers.customer")}>
            <p className="font-medium text-gray-900">
              <Link href={`/customers/${a.customer.id}`} className="hover:underline">
                {a.customer.name}
              </Link>
            </p>
            {a.customer.phone && (
              <a href={`tel:${a.customer.phone}`} className="block text-sm text-gray-600 hover:underline">
                {a.customer.phone}
              </a>
            )}
            {a.customer.email && (
              <a href={`mailto:${a.customer.email}`} className="block text-sm text-gray-600 hover:underline">
                {a.customer.email}
              </a>
            )}
          </Card>

          {a.series && (
            <Card title={t("appointments.recurring")}>
              <p className="text-sm text-gray-900">{describeRecurrence(t, a.series)}</p>
              <p className="mt-1 text-xs text-gray-500">
                {t("appointments.since", { date: fmt.date(a.series.startDate) })}
                {a.series.endDate && ` · ${t("appointments.until", { date: fmt.date(a.series.endDate) })}`}
              </p>
              {a.isException && a.status === "SCHEDULED" && <p className="mt-2 text-xs text-orange-700">{t("appointments.isException")}</p>}
              <div className="mt-4">
                <ActionButton action={endSeries} fields={{ id: a.id }} icon={<StopCircle className="h-4 w-4 shrink-0" />} variant="danger" className="h-auto whitespace-normal py-1.5 text-left" confirm={t("appointments.endSeriesConfirm")}>
                  {t("appointments.endSeries")}
                </ActionButton>
              </div>
            </Card>
          )}

          {(a.quote || a.booking) && (
            <Card title={t("appointments.source")}>
              {a.quote && (
                <Link href={`/quotes/${a.quote.id}`} className="text-sm text-brand-700 hover:underline">
                  {t("quotes.quoteNumber", { number: a.quote.number })}
                </Link>
              )}
              {a.booking && (
                <Link href={`/quotes/requests/${a.booking.id}`} className="block text-sm text-brand-700 hover:underline">
                  {t("bookings.request")}
                </Link>
              )}
            </Card>
          )}

          {!a.seriesId && a.invoices.length === 0 && (
            <ActionButton action={deleteAppointment} fields={{ id: a.id }} icon={<Trash2 className="h-4 w-4" />} variant="ghost" confirm={t("appointments.deleteConfirm")}>
              {t("appointments.delete")}
            </ActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
