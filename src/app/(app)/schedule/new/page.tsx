import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { isDate, isTime } from "@/lib/dates";
import { loadPickerData } from "@/features/customers/picker-data";
import { Notice, PageHeader } from "@/components/ui";
import { AppointmentForm, type AppointmentInitial } from "../appointment-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("appointments.new") };
}

export default async function NewAppointmentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t } = ctx;
  const data = await loadPickerData(ctx.companyId);

  const initial: AppointmentInitial = {
    customerId: sp.customerId,
    propertyId: sp.propertyId,
    date: isDate(sp.date) ? sp.date : ctx.today,
    startTime: isTime(sp.time) ? sp.time : "09:00",
    durationMin: data.defaultDurationMin,
    cleanerIds: [],
    frequency: ["WEEKLY", "BIWEEKLY", "MONTHLY"].includes(sp.frequency ?? "") ? sp.frequency! : "ONE_TIME",
    interval: 1,
    intervalUnit: "WEEK",
    bookingId: sp.bookingId,
  };

  let fromQuote: number | null = null;
  if (sp.quoteId) {
    const q = await db.quote.findFirst({ where: { id: sp.quoteId, companyId: ctx.companyId } });
    if (q) {
      fromQuote = q.number;
      Object.assign(initial, {
        quoteId: q.id,
        customerId: q.customerId,
        propertyId: q.propertyId ?? undefined,
        serviceTypeId: q.serviceTypeId,
        priceCents: q.totalCents,
        durationMin: q.durationMin ?? initial.durationMin,
        frequency: q.frequency,
        interval: q.interval,
        intervalUnit: q.intervalUnit,
        instructions: q.specialRequirements,
      });
    }
  }
  let fromBooking = false;
  if (sp.bookingId) {
    const b = await db.bookingRequest.findFirst({ where: { id: sp.bookingId, companyId: ctx.companyId } });
    if (b) {
      fromBooking = true;
      Object.assign(initial, {
        serviceTypeId: b.serviceTypeId,
        frequency: b.frequency,
        instructions: b.notes,
        startTime: b.preferredTime && isTime(b.preferredTime) ? b.preferredTime : initial.startTime,
        date: b.preferredDate >= ctx.today ? b.preferredDate : ctx.today,
      });
      const st = data.serviceTypes.find((s) => s.id === b.serviceTypeId);
      if (st) initial.durationMin = st.defaultDurationMin;
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("appointments.new")} back={{ href: "/schedule", label: t("nav.schedule") }} />
      {fromQuote && (
        <div className="mb-4">
          <Notice>{t("appointments.fromQuote", { number: fromQuote })}</Notice>
        </div>
      )}
      {fromBooking && (
        <div className="mb-4">
          <Notice>{t("appointments.fromBooking")}</Notice>
        </div>
      )}
      <AppointmentForm data={data} initial={initial} mode="create" />
    </div>
  );
}
