"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireCtx, type Ctx } from "@/lib/context";
import { addDays, diffDays, maxDate } from "@/lib/dates";
import { generateSeries, occurrenceDates } from "@/features/scheduling/recurrence";
import { fail, parseForm, zDate, zDateOpt, zIntOpt, zIntReq, zMoneyReq, zOpt, zTime, type ActionResult } from "@/lib/validation";
import { ownedCleanerIds, ownedServiceTypeId, resolveCustomerProperty, withToast } from "@/lib/action-helpers";
import { notifyAppointmentCancelled, notifyAppointmentChanged, notifyAppointmentConfirmed } from "@/features/messaging/customer-notify";
import { checklistLabels, checklistTemplate, dropTemplateChecklists, replaceChecklist, sameLabels } from "@/features/jobs/job-access";

const STATUSES = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "SKIPPED"] as const;

// ---- Duplicate protection -------------------------------------------------------------------
// The same address can't have two cleanings at overlapping times. This blocks double submissions
// (a second click, going back and saving again, two tabs) and accidentally booking a visit twice.

type Tx = Prisma.TransactionClient | typeof db;
type Clash = { date: string; startTime: string };
type Visit = { id: string; seriesId: string | null; originalDate: string | null; date: string; startTime: string; durationMin: number; status: string };
const BOOKED = ["SCHEDULED", "IN_PROGRESS", "COMPLETED"];
/** Visits a series edit may delete and regenerate (started or finished visits are always kept). */
const EDITABLE = ["SCHEDULED", "SKIPPED", "CANCELLED"];
const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/**
 * The first visit at this address that would overlap the new time on any of `dates`, if any.
 *  • Other recurring series at the address are first generated up to the last date checked, so their
 *    future visits count even if nobody has opened that part of the calendar yet.
 *  • `ignore` leaves out the visits the edit itself replaces. It's applied here in code, not in SQL:
 *    a NOT on the nullable seriesId/originalDate columns would silently drop every one-off visit.
 */
async function findClash(
  tx: Tx,
  ctx: Ctx,
  propertyId: string,
  dates: string[],
  startTime: string,
  durationMin: number,
  opts: { ignore?: (v: Visit) => boolean; skipSeriesId?: string } = {},
): Promise<Clash | null> {
  if (!dates.length) return null;
  const last = dates.reduce((a, b) => (b > a ? b : a));
  const pending = await tx.recurringSeries.findMany({
    where: {
      companyId: ctx.companyId,
      propertyId,
      active: true,
      ...(opts.skipSeriesId ? { id: { not: opts.skipSeriesId } } : {}),
      OR: [{ generatedUntil: null }, { generatedUntil: { lt: last } }],
    },
  });
  for (const s of pending) await generateSeries(tx, s, last);

  const others = await tx.appointment.findMany({
    where: { companyId: ctx.companyId, propertyId, date: { in: dates }, status: { in: BOOKED } },
    select: { id: true, seriesId: true, originalDate: true, date: true, startTime: true, durationMin: true, status: true },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  const start = toMinutes(startTime);
  const end = start + durationMin;
  return others.find((o) => !opts.ignore?.(o) && toMinutes(o.startTime) < end && start < toMinutes(o.startTime) + o.durationMin) ?? null;
}

function clashResult(ctx: Ctx, clash: Clash): ActionResult {
  return {
    ok: false,
    errors: { date: "appointments.duplicateShort" },
    message: "appointments.duplicate",
    messageVars: { date: ctx.fmt.date(clash.date), time: ctx.fmt.time(clash.startTime) },
  };
}

type Pattern = { frequency: string; interval: number; intervalUnit: string; endDate: string | null };

/** Dates a series with this pattern would have from `from` up to the planning horizon. */
function seriesDates(ctx: Ctx, pattern: Pattern, startDate: string, from: string) {
  return occurrenceDates({ ...pattern, startDate }, from, horizon(ctx, from));
}

const fieldsSchema = z.object({
  serviceTypeId: zOpt(50),
  date: zDate,
  startTime: zTime,
  durationMin: zIntReq(15, 1440),
  priceCents: zMoneyReq,
  instructions: zOpt(5000),
  internalNotes: zOpt(5000),
  frequency: z.enum(["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"]).default("ONE_TIME"),
  interval: zIntOpt(1, 52),
  intervalUnit: z.enum(["DAY", "WEEK", "MONTH"]).default("WEEK"),
  endDate: zDateOpt,
});

function parseFields(fd: FormData) {
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const r = parseForm(fieldsSchema, { ...raw, priceCents: raw.price });
  if (!r.success) {
    const errors = { ...r.errors };
    if (errors.priceCents) errors.price = errors.priceCents;
    return { success: false as const, errors };
  }
  if (r.data.endDate && r.data.endDate < r.data.date) return { success: false as const, errors: { endDate: "validation.endBeforeStart" } };
  return r;
}

function horizon(ctx: Ctx, from: string) {
  return maxDate(addDays(ctx.today, ctx.company.recurringHorizonDays), addDays(from, 56));
}

async function linkSource(ctx: Ctx, fd: FormData, appointmentId: string) {
  const quoteId = String(fd.get("quoteId") || "");
  const bookingId = String(fd.get("bookingId") || "");
  if (quoteId) {
    // Only a quote for this visit's customer that is still open, and (for a portal quote) one a manager
    // approved, can be marked as scheduled. Anything else is silently left alone.
    const appt = await db.appointment.findFirst({ where: { id: appointmentId, companyId: ctx.companyId }, select: { customerId: true } });
    if (appt) {
      await db.quote.updateMany({
        where: {
          id: quoteId,
          companyId: ctx.companyId,
          customerId: appt.customerId,
          appointmentId: null,
          status: { notIn: ["REJECTED", "CONVERTED"] },
          OR: [{ quoteRequestId: null }, { approvedAt: { not: null } }],
        },
        data: { status: "CONVERTED", appointmentId },
      });
    }
  }
  if (bookingId) {
    await db.bookingRequest.updateMany({
      where: { id: bookingId, companyId: ctx.companyId, appointmentId: null, status: "PENDING" },
      data: { status: "APPROVED", appointmentId },
    });
  }
}

/** Creates a one-time appointment or a recurring series (with its first occurrences). */
export async function createAppointment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const f = parseFields(fd);
  const who = await resolveCustomerProperty(ctx, fd, { requireProperty: true });
  if (!f.success || !who.ok) return fail({ ...(f.success ? {} : f.errors), ...(who.ok ? {} : who.errors) });
  const d = f.data;
  const cleanerIds = await ownedCleanerIds(ctx.companyId, fd.getAll("cleanerIds").map(String));
  const serviceTypeId = await ownedServiceTypeId(ctx.companyId, d.serviceTypeId);
  const fields = {
    companyId: ctx.companyId,
    serviceTypeId,
    startTime: d.startTime,
    durationMin: d.durationMin,
    priceCents: d.priceCents,
    instructions: d.instructions ?? null,
    internalNotes: d.internalNotes ?? null,
  };

  const pattern = { frequency: d.frequency, interval: d.interval ?? 1, intervalUnit: d.intervalUnit, endDate: d.endDate ?? null };
  const dates = d.frequency === "ONE_TIME" ? [d.date] : seriesDates(ctx, pattern, d.date, d.date);

  // Check and create in ONE transaction, so two near-simultaneous submissions can't both pass the check.
  const out = await db.$transaction(async (tx): Promise<{ clash: Clash } | { firstId: string }> => {
    // A "new customer" / new property is created only now, with the visit. A new property has no
    // visits yet, so it can never clash (no rows are left behind by a clash result).
    const { customerId, propertyId } = await who.commit(tx);
    const base = { ...fields, customerId, propertyId: propertyId! };
    // Lock the address (a no-op write): simultaneous bookings for it wait for each other.
    await tx.property.updateMany({ where: { id: base.propertyId, companyId: ctx.companyId }, data: { companyId: ctx.companyId } });
    const clash = await findClash(tx, ctx, base.propertyId, dates, d.startTime, d.durationMin);
    if (clash) return { clash };
    if (d.frequency === "ONE_TIME") {
      const appt = await tx.appointment.create({
        data: { ...base, date: d.date, cleaners: { create: cleanerIds.map((cleanerId) => ({ cleanerId })) } },
      });
      return { firstId: appt.id };
    }
    const series = await tx.recurringSeries.create({
      data: { ...base, ...pattern, startDate: d.date, cleanerIds: JSON.stringify(cleanerIds) },
    });
    await generateSeries(tx, series, horizon(ctx, d.date));
    const first = await tx.appointment.findFirstOrThrow({ where: { seriesId: series.id }, orderBy: { date: "asc" } });
    return { firstId: first.id };
  });
  if ("clash" in out) return clashResult(ctx, out.clash);
  const firstId = out.firstId;
  await linkSource(ctx, fd, firstId);
  await notifyAppointmentConfirmed(firstId);
  revalidatePath("/schedule");
  redirect(withToast(`/schedule/${firstId}`, d.frequency === "ONE_TIME" ? "appointments.created" : "appointments.seriesCreated"));
}

/**
 * Edits an appointment. For recurring appointments `scope` decides what changes:
 *   THIS   – only this visit (marked as an exception so later series edits don't overwrite it)
 *   FUTURE – this and following visits (the series is split at this date)
 *   ALL    – the entire series (past completed visits are never altered)
 */
export async function updateAppointment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const scope = (String(fd.get("scope") || "THIS") as "THIS" | "FUTURE" | "ALL");
  const appt = await db.appointment.findFirst({ where: { id, companyId: ctx.companyId }, include: { series: true } });
  if (!appt) return { ok: false, message: "common.notFound" };
  const f = parseFields(fd);
  if (!f.success) return fail(f.errors);
  const d = f.data;

  const propertyId = String(fd.get("propertyId") || appt.propertyId);
  const prop = await db.property.findFirst({ where: { id: propertyId, customerId: appt.customerId, companyId: ctx.companyId } });
  if (!prop) return fail({ propertyId: "validation.required" });
  const cleanerIds = await ownedCleanerIds(ctx.companyId, fd.getAll("cleanerIds").map(String));
  const serviceTypeId = await ownedServiceTypeId(ctx.companyId, d.serviceTypeId);
  const fields = {
    propertyId,
    serviceTypeId,
    startTime: d.startTime,
    durationMin: d.durationMin,
    priceCents: d.priceCents,
    instructions: d.instructions ?? null,
    internalNotes: d.internalNotes ?? null,
  };
  const series = appt.series;

  // Single appointment (or "this one only")
  // Choosing the address again on a visit flagged by a customer address change resolves the flag.
  const reviewed = appt.addressReview ? { addressReview: false } : {};

  if (!series || scope === "THIS") {
    // Only a change of place or time can create a double booking; other edits skip the check.
    if (propertyId !== appt.propertyId || d.date !== appt.date || d.startTime !== appt.startTime || d.durationMin !== appt.durationMin) {
      const clash = await db.$transaction((tx) => findClash(tx, ctx, propertyId, [d.date], d.startTime, d.durationMin, { ignore: (v) => v.id === id }));
      if (clash) return clashResult(ctx, clash);
    }
    await db.$transaction([
      db.appointment.update({ where: { id }, data: { ...fields, ...reviewed, date: d.date, isException: !!series } }),
      db.appointmentCleaner.deleteMany({ where: { appointmentId: id } }),
      db.appointmentCleaner.createMany({ data: cleanerIds.map((cleanerId) => ({ appointmentId: id, cleanerId })) }),
    ]);
    // Only after the write succeeded: never tell the customer about a change that wasn't saved.
    await notifyAppointmentChanged(appt, { date: d.date, startTime: d.startTime });
    // Another service → this visit follows the new service's checklist (unless edited by hand).
    if (serviceTypeId !== appt.serviceTypeId) await dropTemplateChecklists([id]);
    revalidatePath("/schedule");
    redirect(withToast(`/schedule/${id}`, "appointments.saved"));
  }

  const original = appt.originalDate ?? appt.date;
  const frequency = d.frequency === "ONE_TIME" ? series.frequency : d.frequency;
  const pattern = { frequency, interval: d.interval ?? 1, intervalUnit: d.intervalUnit, endDate: d.endDate ?? null };
  const editable = { in: EDITABLE };
  const split = scope === "FUTURE" && original !== series.startDate;
  // Entire series: moving this visit's date shifts the whole series by the same number of days.
  const shift = diffDays(original, d.date);
  const newStart = addDays(series.startDate, shift);
  const patternChanged =
    shift !== 0 ||
    frequency !== series.frequency ||
    pattern.interval !== series.interval ||
    pattern.intervalUnit !== series.intervalUnit ||
    pattern.endDate !== series.endDate;

  // Duplicate check: the dates this edit will PRODUCE vs. the visits that will REMAIN at the address.
  // The series' own visits that the edit deletes are ignored; own visits it keeps (started, finished,
  // or past) stay in the check, and their dates are skipped because the generator won't recreate them.
  const own = await db.appointment.findMany({ where: { seriesId: series.id }, select: { id: true, date: true, originalDate: true, status: true, isException: true } });
  const slot = (v: { originalDate: string | null; date: string }) => v.originalDate ?? v.date;
  let dates: string[] = [];
  let ignore: (v: Visit) => boolean = () => false;
  if (split) {
    const kept = new Set(own.filter((v) => slot(v) >= original && !EDITABLE.includes(v.status)).map(slot));
    dates = seriesDates(ctx, pattern, d.date, d.date).filter((dt) => !kept.has(dt));
    ignore = (v) => v.seriesId === series.id && slot(v) >= original && EDITABLE.includes(v.status);
  } else if (patternChanged) {
    // Must match the deleteMany below: only visits whose slot is regenerated (originalDate today or
    // later) are removed; a visit moved from a past slot to today or later is kept.
    const removed = (v: { originalDate: string | null; date: string; status: string }) => v.date >= ctx.today && slot(v) >= ctx.today && EDITABLE.includes(v.status);
    const kept = new Set(own.filter((v) => !removed(v)).map(slot));
    dates = seriesDates(ctx, pattern, newStart, maxDate(newStart, ctx.today)).filter((dt) => !kept.has(dt));
    ignore = (v) => v.seriesId === series.id && removed(v);
  } else if (
    // Same dates, but a new time or address for the upcoming visits (compared with the series AND
    // the opened visit, which may itself be an exception at another time).
    [series.propertyId, appt.propertyId].some((p) => p !== propertyId) ||
    [series.startTime, appt.startTime].some((t) => t !== d.startTime) ||
    [series.durationMin, appt.durationMin].some((m) => m !== d.durationMin)
  ) {
    const targets = own.filter((v) => v.date >= ctx.today && v.status === "SCHEDULED" && (!v.isException || v.id === id));
    const targetIds = new Set(targets.map((v) => v.id));
    // Visits not generated yet will be created later with the new time/address too.
    const notYet = series.generatedUntil
      ? occurrenceDates({ ...pattern, startDate: series.startDate }, maxDate(addDays(series.generatedUntil, 1), ctx.today), horizon(ctx, ctx.today))
      : [];
    dates = [...new Set([...targets.map((v) => v.date), ...notYet])];
    ignore = (v) => targetIds.has(v.id);
  }
  if (dates.length) {
    const clash = await db.$transaction((tx) => findClash(tx, ctx, propertyId, dates, d.startTime, d.durationMin, { ignore, skipSeriesId: series.id }));
    if (clash) return clashResult(ctx, clash);
  }

  if (split) {
    // Split: the old series ends the day before this visit; a new series starts here.
    const newId = await db.$transaction(async (tx) => {
      await tx.recurringSeries.update({ where: { id: series.id }, data: { endDate: addDays(original, -1) } });
      await tx.appointment.deleteMany({ where: { seriesId: series.id, originalDate: { gte: original }, status: editable } });
      const next = await tx.recurringSeries.create({
        data: {
          companyId: ctx.companyId,
          customerId: appt.customerId,
          ...fields,
          ...pattern,
          startDate: d.date,
          cleanerIds: JSON.stringify(cleanerIds),
        },
      });
      // Visits from here on that already started or finished stay as they are but now belong to the
      // new series, so it doesn't create a second visit on their dates.
      await tx.appointment.updateMany({ where: { seriesId: series.id, originalDate: { gte: original }, status: { notIn: EDITABLE } }, data: { seriesId: next.id } });
      await generateSeries(tx, next, horizon(ctx, d.date));
      const first = await tx.appointment.findFirst({ where: { seriesId: next.id }, orderBy: { date: "asc" } });
      return first?.id;
    });
    await notifyAppointmentChanged(appt, { date: d.date, startTime: d.startTime });
    revalidatePath("/schedule");
    redirect(withToast(newId ? `/schedule/${newId}` : "/schedule", "appointments.futureSaved"));
  }

  // Entire series.
  const moved = await db.$transaction(async (tx) => {
    const updated = await tx.recurringSeries.update({
      where: { id: series.id },
      data: {
        ...fields,
        ...pattern,
        startDate: newStart,
        cleanerIds: JSON.stringify(cleanerIds),
        active: true,
        // Regenerate upcoming visits from today (or the new start) when the pattern changes.
        generatedUntil: patternChanged ? addDays(maxDate(newStart, ctx.today), -1) : undefined,
      },
    });
    if (patternChanged) {
      // Regenerated visits have no stored checklist yet, so they copy the right template when opened.
      // Only slots from today on are regenerated, so only those visits are deleted: a visit rescheduled
      // from a past slot (originalDate < today) to today or later is kept, or it would be lost.
      await tx.appointment.deleteMany({ where: { seriesId: series.id, date: { gte: ctx.today }, originalDate: { gte: ctx.today }, status: editable } });
      await generateSeries(tx, updated, horizon(ctx, ctx.today));
      return [];
    }
    const targets = await tx.appointment.findMany({
      where: { seriesId: series.id, date: { gte: ctx.today }, status: "SCHEDULED", OR: [{ isException: false }, { id }] },
      select: { id: true },
    });
    const ids = targets.map((x) => x.id);
    await tx.appointment.updateMany({ where: { id: { in: ids } }, data: fields });
    await tx.appointmentCleaner.deleteMany({ where: { appointmentId: { in: ids } } });
    await tx.appointmentCleaner.createMany({ data: ids.flatMap((appointmentId) => cleanerIds.map((cleanerId) => ({ appointmentId, cleanerId }))) });
    return ids;
  });
  await notifyAppointmentChanged(appt, { date: d.date, startTime: d.startTime });
  // Another service → the updated visits follow the new service's checklist (unless edited by hand).
  if (serviceTypeId !== series.serviceTypeId) await dropTemplateChecklists(moved);
  revalidatePath("/schedule");
  const still = await db.appointment.findFirst({ where: { id } });
  redirect(withToast(still ? `/schedule/${id}` : "/schedule", "appointments.seriesSaved"));
}

export async function setAppointmentStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const status = String(fd.get("status") || "");
  if (!(STATUSES as readonly string[]).includes(status)) return { ok: false, message: "validation.invalid" };
  const appt = await db.appointment.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!appt) return { ok: false, message: "common.notFound" };
  await db.appointment.update({
    where: { id },
    data: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
      isException: appt.isException || (!!appt.seriesId && status !== "SCHEDULED"),
    },
  });
  if (status === "CANCELLED" && appt.status !== "CANCELLED" && appt.date >= ctx.today) await notifyAppointmentCancelled(appt);
  revalidatePath("/schedule");
  revalidatePath(`/schedule/${id}`);
  revalidatePath("/dashboard");
  return { ok: true, message: `appointments.statusChanged.${status}` };
}

/** Stops a recurring series from this visit onwards (completed visits are kept). */
export async function endSeries(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const appt = await db.appointment.findFirst({ where: { id, companyId: ctx.companyId }, include: { series: true } });
  if (!appt?.series) return { ok: false, message: "common.notFound" };
  const original = appt.originalDate ?? appt.date;
  await db.$transaction([
    db.recurringSeries.update({
      where: { id: appt.series.id },
      data: { endDate: addDays(original, -1), active: original > appt.series.startDate },
    }),
    db.appointment.deleteMany({
      where: { seriesId: appt.series.id, originalDate: { gte: original }, status: { in: ["SCHEDULED", "SKIPPED", "CANCELLED"] } },
    }),
  ]);
  revalidatePath("/schedule");
  redirect(withToast("/schedule", "appointments.seriesEnded"));
}

/**
 * Saves the to-do checklist of ONE visit (Edit cleaning page), or puts it back on the default
 * (`reset=1`). A list that differs from the template is marked as customised, so later changes to
 * the default checklist don't replace it. Finished, cancelled or skipped visits keep their list.
 */
export async function saveVisitChecklist(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const appt = await db.appointment.findFirst({
    where: { id, companyId: ctx.companyId },
    select: { id: true, status: true, serviceType: { select: { checklist: true } } },
  });
  if (!appt) return { ok: false, message: "common.notFound" };
  if (appt.status !== "SCHEDULED" && appt.status !== "IN_PROGRESS") return { ok: false, message: "appointments.checklistLocked" };
  const template = checklistTemplate(appt.serviceType?.checklist, ctx.company);
  const reset = fd.get("reset") === "1";
  const labels = reset ? template : checklistLabels(String(fd.get("checklist") ?? ""));
  // A list identical to the template isn't "custom": it keeps following future template changes.
  await replaceChecklist(id, labels, { customized: !sameLabels(labels, template) });
  revalidatePath(`/schedule/${id}`);
  revalidatePath(`/schedule/${id}/edit`);
  revalidatePath(`/work/jobs/${id}`);
  revalidatePath("/work");
  return { ok: true, message: reset ? "appointments.checklistResetDone" : "appointments.checklistSaved" };
}

export async function deleteAppointment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const appt = await db.appointment.findFirst({ where: { id, companyId: ctx.companyId }, include: { _count: { select: { invoices: true } } } });
  if (!appt) return { ok: false, message: "common.notFound" };
  if (appt._count.invoices > 0) return { ok: false, message: "appointments.hasInvoice" };
  if (appt.seriesId) return { ok: false, message: "appointments.useSkip" };
  await db.appointment.delete({ where: { id } });
  if (appt.status === "SCHEDULED" && appt.date >= ctx.today) await notifyAppointmentCancelled(appt);
  revalidatePath("/schedule");
  redirect(withToast("/schedule", "appointments.deleted"));
}
