import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { loadPickerData } from "@/features/customers/picker-data";
import { checklistTemplate, sameLabels } from "@/features/jobs/job-access";
import { PageHeader } from "@/components/ui";
import { AppointmentForm } from "../../appointment-form";
import { VisitChecklist } from "./visit-checklist";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("appointments.edit") };
}

export default async function EditAppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const appt = await db.appointment.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      cleaners: true,
      series: true,
      customer: { include: { properties: true } },
      serviceType: { select: { checklist: true } },
      checklist: { orderBy: { sortOrder: "asc" }, select: { label: true, done: true } },
    },
  });
  if (!appt) notFound();
  const data = await loadPickerData(ctx.companyId);
  const s = appt.series;
  // A visit nobody has opened yet has no stored list: show the template it would get.
  const template = checklistTemplate(appt.serviceType?.checklist, ctx.company);
  const stored = appt.checklist.map((i) => i.label);
  const checklistShown = stored.length || appt.checklistCustomized ? stored : template;
  // Not hand-edited, but not the current template either (e.g. copied before the template or the
  // visit's service changed, while something was already ticked).
  const checklistOutdated = !appt.checklistCustomized && !sameLabels(checklistShown, template);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={ctx.t("appointments.edit")} back={{ href: `/schedule/${id}`, label: ctx.t("common.back") }} />
      <AppointmentForm
        data={data}
        mode="edit"
        isSeries={!!s}
        fixedCustomer={{
          name: appt.customer.name,
          properties: appt.customer.properties.map((p) => ({ id: p.id, label: p.label, address: formatAddress(p) })),
        }}
        initial={{
          id: appt.id,
          customerId: appt.customerId,
          propertyId: appt.propertyId,
          serviceTypeId: appt.serviceTypeId,
          date: appt.date,
          startTime: appt.startTime,
          durationMin: appt.durationMin,
          priceCents: appt.priceCents,
          cleanerIds: appt.cleaners.map((c) => c.cleanerId),
          instructions: appt.instructions,
          internalNotes: appt.internalNotes,
          frequency: s?.frequency ?? "ONE_TIME",
          interval: s?.interval ?? 1,
          intervalUnit: s?.intervalUnit ?? "WEEK",
          endDate: s?.endDate,
        }}
      />
      <div className="mt-6">
        <VisitChecklist
          id={appt.id}
          labels={checklistShown}
          customized={appt.checklistCustomized}
          outdated={checklistOutdated}
          editable={appt.status === "SCHEDULED" || appt.status === "IN_PROGRESS"}
          doneCount={appt.checklist.filter((i) => i.done).length}
        />
      </div>
    </div>
  );
}
