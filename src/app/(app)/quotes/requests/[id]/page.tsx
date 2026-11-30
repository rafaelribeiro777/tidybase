import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, FilePlus2, Mail, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { BOOKING_TONES } from "@/lib/status";
import { approveBooking, declineBooking, quoteFromBooking, sendBookingConfirmation } from "@/features/sales/booking-actions";
import { ActionButton } from "@/components/form";
import { Badge, Card, DL, Notice, PageHeader } from "@/components/ui";
import { EmailHistory } from "@/features/documents/email-history";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("bookings.request") };
}

export default async function BookingRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt } = ctx;
  const r = await db.bookingRequest.findFirst({ where: { id, companyId: ctx.companyId }, include: { serviceType: true, appointment: true } });
  if (!r) notFound();
  const existing = await db.customer.findFirst({ where: { companyId: ctx.companyId, email: r.email }, select: { id: true, name: true } });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ href: "/quotes?tab=requests", label: t("bookings.tab") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {r.name}
            <Badge tone={BOOKING_TONES[r.status]}>{t(`status.booking.${r.status}`)}</Badge>
          </span>
        }
        subtitle={t("bookings.receivedOn", { date: fmt.dateTime(r.createdAt) })}
      />

      {r.status === "PENDING" && (
        <Card className="mb-6">
          <p className="mb-4 text-sm text-gray-600">{t("bookings.reviewText")}</p>
          <div className="flex flex-wrap gap-2">
            <ActionButton action={approveBooking} fields={{ id: r.id }} variant="primary" size="md" icon={<CalendarCheck className="h-4 w-4" />}>
              {t("bookings.approveSchedule")}
            </ActionButton>
            <ActionButton action={quoteFromBooking} fields={{ id: r.id }} size="md" icon={<FilePlus2 className="h-4 w-4" />}>
              {t("bookings.sendQuoteFirst")}
            </ActionButton>
            <ActionButton action={declineBooking} fields={{ id: r.id, notify: "true" }} variant="danger" size="md" icon={<XCircle className="h-4 w-4" />} confirm={t("bookings.declineConfirm")}>
              {t("bookings.decline")}
            </ActionButton>
          </div>
          {existing && (
            <p className="mt-3 text-xs text-gray-500">
              {t("bookings.matchesCustomer")}{" "}
              <Link href={`/customers/${existing.id}`} className="text-brand-700 hover:underline">
                {existing.name}
              </Link>
            </p>
          )}
        </Card>
      )}

      {r.status === "APPROVED" && r.appointment && (
        <div className="mb-6 space-y-3">
          <Notice tone="success">
            <Link href={`/schedule/${r.appointment.id}`} className="hover:underline">
              {t("bookings.scheduledFor", { date: fmt.date(r.appointment.date, "full"), time: fmt.time(r.appointment.startTime) })}
            </Link>
          </Notice>
          <ActionButton action={sendBookingConfirmation} fields={{ id: r.id }} icon={<Mail className="h-4 w-4" />} variant="primary">
            {t("bookings.sendConfirmation")}
          </ActionButton>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title={t("bookings.contact")}>
          <DL
            items={[
              { label: t("customers.email"), value: <a href={`mailto:${r.email}`} className="hover:underline">{r.email}</a> },
              { label: t("customers.phone"), value: r.phone },
              { label: t("customers.language"), value: LOCALE_NAMES[toLocale(r.locale)] },
            ]}
          />
        </Card>
        <Card title={t("bookings.requested")}>
          <DL
            items={[
              { label: t("appointments.service"), value: r.serviceType?.name },
              { label: t("appointments.frequency"), value: t(`frequency.${r.frequency}`) },
              { label: t("bookings.preferredDate"), value: `${fmt.date(r.preferredDate, "full")}${r.preferredTime ? ` · ${fmt.time(r.preferredTime)}` : ""}` },
            ]}
          />
        </Card>
        <Card title={t("properties.serviceAddress")}>
          <p className="text-sm text-gray-900">{formatAddress(r)}</p>
          <p className="mt-2 text-sm text-gray-500">
            {[
              r.bedrooms != null && t("properties.bedroomsCount", { count: r.bedrooms }),
              r.bathrooms != null && t("properties.bathroomsCount", { count: r.bathrooms }),
              r.sizeSqft != null && t("properties.sqftCount", { count: r.sizeSqft }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </Card>
        <Card title={t("bookings.additionalInfo")}>
          <p className="whitespace-pre-line text-sm text-gray-800">{r.notes || "—"}</p>
        </Card>
      </div>
      <div className="mt-6">
        <EmailHistory companyId={ctx.companyId} relatedType="booking" relatedId={r.id} />
      </div>
    </div>
  );
}
