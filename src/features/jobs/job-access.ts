// Job data access for every role. This is the ONLY place job data is loaded for the
// Supervisor/Employee portal, and it decides — per role — which database columns are even
// selected. Employee queries never select customer identity or address columns; Supervisor
// queries select the address of assigned jobs only; nothing outside the worker's own
// assignments can be matched by the WHERE clause.
import { db } from "@/lib/db";
import type { Member } from "@/lib/context";
import { createTranslator } from "@/lib/i18n/translate";
import { scopeOf } from "@/lib/permissions";
import { jobPay, workedMinutes } from "@/features/team/payroll";
import { HOME_ACCESS_FIELDS, type HomeAccessData } from "@/features/portal/portal-constants";
import { logHomeAccessView, readHomeAccess } from "@/features/customers/home-access";

/** WHERE clause limiting appointments to what this member may see. */
export function jobScope(m: Member) {
  if (m.isAdmin) return { companyId: m.companyId };
  if (!m.cleanerId) return { companyId: m.companyId, id: "__none__" };
  return { companyId: m.companyId, cleaners: { some: { cleanerId: m.cleanerId } } };
}

export function jobCapabilities(m: Member) {
  return {
    seeCustomer: scopeOf(m.role, "customerInfo") !== false,
    seeAddress: scopeOf(m.role, "customerAddresses") !== false,
    stopwatch: scopeOf(m.role, "jobStopwatch") !== false,
    checklistPhotos: scopeOf(m.role, "checklistsPhotos") !== false,
    complete: scopeOf(m.role, "jobStopwatch") !== false, // whoever runs the stopwatch can finish the job
    manageChecklist: m.isAdmin,
    seeAllPay: scopeOf(m.role, "jobCompensation") === "all",
  };
}

/** Throws unless the member may access this job. Returns the minimal job row. */
export async function assertJobAccess(m: Member, appointmentId: string) {
  const job = await db.appointment.findFirst({ where: { id: appointmentId, ...jobScope(m) }, select: { id: true, status: true, companyId: true } });
  if (!job) throw new Error("FORBIDDEN");
  return job;
}

// ---------------------------------------------------------------------------------------------
// Checklists ("to-do lists")
//
// A visit's checklist is copied from a template the first time the visit is opened: the service's
// own checklist if it has one, otherwise the company default (Settings → Scheduling). When a
// template changes, upcoming visits that haven't started are refreshed (syncUpcomingChecklists).
// A visit whose list the owner edited by hand is marked `checklistCustomized` and keeps its list.
// ---------------------------------------------------------------------------------------------

/** Text → checklist labels: one per line, trimmed, max 60 items of 200 characters. */
export function checklistLabels(text: string | null | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60)
    .map((l) => l.slice(0, 200));
}

/** The template a visit uses: its service's checklist, else the company default, else the built-in default. */
export function checklistTemplate(serviceChecklist: string | null | undefined, company: { defaultChecklist: string | null; defaultLocale: string }) {
  return checklistLabels(serviceChecklist?.trim() || company.defaultChecklist?.trim() || createTranslator(company.defaultLocale)("defaults.checklist"));
}

/**
 * Creates the job's checklist from its template the first time, only while the visit is still to be
 * done (SCHEDULED / IN_PROGRESS) and not customised by the owner. Finished, cancelled or skipped
 * visits keep what they have (possibly nothing).
 */
export async function ensureChecklist(appointmentId: string) {
  if (await db.checklistItem.count({ where: { appointmentId } })) return; // fast path, no lock
  await db.$transaction(async (tx) => {
    // Lock the visit row first (a no-op write), so two simultaneous first opens are serialized: the
    // second one waits here, then finds the rows below. It also re-checks the conditions in the same
    // statement. A customised list may be empty on purpose: don't refill it from the template.
    const eligible = await tx.appointment.updateMany({
      where: { id: appointmentId, checklistCustomized: false, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
      data: { checklistCustomized: false },
    });
    if (!eligible.count) return;
    if (await tx.checklistItem.count({ where: { appointmentId } })) return;
    const appt = await tx.appointment.findUnique({
      where: { id: appointmentId },
      select: { serviceType: { select: { checklist: true } }, company: { select: { defaultChecklist: true, defaultLocale: true } } },
    });
    if (!appt) return;
    const labels = checklistTemplate(appt.serviceType?.checklist, appt.company);
    if (!labels.length) return;
    await tx.checklistItem.createMany({ data: labels.map((label, i) => ({ appointmentId, label, sortOrder: i })) });
  });
}

type ExistingItem = { label: string; done: boolean; doneAt: Date | null; doneById: string | null; doneByName: string | null };
type NewItem = { label: string; sortOrder: number; done: boolean; doneAt: Date | null; doneById: string | null; doneByName: string | null };

/**
 * Builds a visit's new checklist rows from the edited labels. A task whose text is unchanged (ignoring
 * case and spacing) keeps its tick, even if it moved; new or reworded tasks start unticked, because
 * nobody has confirmed doing them. Each old tick is used once, so a repeated task isn't ticked twice.
 */
export function mergeChecklist(labels: string[], existing: ExistingItem[]): NewItem[] {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const left = [...existing];
  return labels.map((label, sortOrder) => {
    const i = left.findIndex((e) => norm(e.label) === norm(label));
    const old = i < 0 ? null : left.splice(i, 1)[0];
    return { label, sortOrder, done: old?.done ?? false, doneAt: old?.doneAt ?? null, doneById: old?.doneById ?? null, doneByName: old?.doneByName ?? null };
  });
}

export const sameLabels = (a: string[], b: string[]) => a.length === b.length && a.every((l, i) => l === b[i]);

/** Conditions under which a template change may still replace a visit's list. */
const FOLLOWS_TEMPLATE = { status: "SCHEDULED", checklistCustomized: false, checklist: { none: { done: true } } } as const;

/**
 * Replaces a visit's checklist with `labels`, keeping ticks according to mergeChecklist. With
 * `onlyIfFollowsTemplate`, the visit is re-checked inside the same transaction (still scheduled, not
 * customised, nothing ticked), so a tick or hand edit made a moment earlier is never overwritten.
 * Returns whether the list was replaced.
 */
export async function replaceChecklist(appointmentId: string, labels: string[], opts: { customized: boolean; onlyIfFollowsTemplate?: boolean }) {
  return db.$transaction(async (tx) => {
    if (opts.onlyIfFollowsTemplate) {
      const still = await tx.appointment.findFirst({ where: { id: appointmentId, ...FOLLOWS_TEMPLATE }, select: { id: true } });
      if (!still) return false;
    }
    const existing = await tx.checklistItem.findMany({ where: { appointmentId }, orderBy: { sortOrder: "asc" } });
    const rows = mergeChecklist(labels, existing);
    await tx.checklistItem.deleteMany({ where: { appointmentId } });
    await tx.checklistItem.createMany({ data: rows.map((r) => ({ ...r, appointmentId })) });
    await tx.appointment.update({ where: { id: appointmentId }, data: { checklistCustomized: opts.customized } });
    return true;
  });
}

/**
 * After visits switch to another service, drops the stored list of those that still follow their
 * template, so they copy the new service's checklist when next opened. Hand-edited, started or
 * ticked lists are kept.
 */
export async function dropTemplateChecklists(appointmentIds: string[]) {
  if (!appointmentIds.length) return;
  await db.checklistItem.deleteMany({ where: { appointmentId: { in: appointmentIds }, appointment: FOLLOWS_TEMPLATE } });
}

/**
 * After a template changes, refreshes the checklist of upcoming visits that use it: scheduled
 * (not started), from today on, not customised by hand, and with nothing ticked yet. Visits
 * whose list was never opened need nothing — they copy the new template when first opened.
 * Callers run this only when the template's content actually changed. Returns how many visits changed.
 */
export async function syncUpcomingChecklists(companyId: string, today: string, scope: { serviceTypeId: string } | { companyDefault: true }) {
  const company = await db.company.findUnique({ where: { id: companyId }, select: { defaultChecklist: true, defaultLocale: true } });
  if (!company) return 0;
  const usesTemplate =
    "serviceTypeId" in scope
      ? { serviceTypeId: scope.serviceTypeId }
      : // Visits without a service, or whose service has no checklist of its own, use the company default.
        { OR: [{ serviceTypeId: null }, { serviceType: { checklist: null } }, { serviceType: { checklist: "" } }] };
  const visits = await db.appointment.findMany({
    where: {
      companyId,
      status: "SCHEDULED",
      date: { gte: today },
      checklistCustomized: false,
      checklist: { some: {}, none: { done: true } },
      ...usesTemplate,
    },
    select: { id: true, serviceType: { select: { checklist: true } }, checklist: { select: { label: true }, orderBy: { sortOrder: "asc" } } },
  });
  let changed = 0;
  for (const v of visits) {
    const labels = checklistTemplate(v.serviceType?.checklist, company);
    if (sameLabels(labels, v.checklist.map((i) => i.label))) continue;
    if (await replaceChecklist(v.id, labels, { customized: false, onlyIfFollowsTemplate: true })) changed++;
  }
  return changed;
}

/** Job list for the Supervisor/Employee portal (assigned jobs only). */
export async function listWorkerJobs(m: Member, from: string, to: string) {
  const caps = jobCapabilities(m);
  const rows = await db.appointment.findMany({
    where: { ...jobScope(m), date: { gte: from, lte: to }, status: { in: ["SCHEDULED", "IN_PROGRESS", "COMPLETED"] } },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
    select: {
      id: true,
      date: true,
      startTime: true,
      durationMin: true,
      status: true,
      routeOrder: true,
      serviceType: { select: { name: true } },
      // Address columns are only selected for roles allowed to see assigned addresses.
      property: { select: caps.seeAddress ? { street: true, unit: true, city: true, state: true, zip: true } : { id: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    startTime: r.startTime,
    durationMin: r.durationMin,
    status: r.status,
    serviceName: r.serviceType?.name ?? null,
    // Stop number on the route the admins planned (only meaningful to the route's supervisor).
    routeOrder: caps.seeAddress ? r.routeOrder : null,
    addressLine: caps.seeAddress
      ? (() => {
          const p = r.property as { street: string; unit: string | null; city: string };
          return `${p.street}${p.unit ? `, ${p.unit}` : ""}, ${p.city}`;
        })()
      : null,
    fullAddress: caps.seeAddress
      ? (() => {
          const p = r.property as { street: string; city: string; state: string; zip: string };
          return `${p.street}, ${p.city}, ${p.state} ${p.zip}`;
        })()
      : null,
  }));
}

/** Full job detail for any role, with fields limited to what that role may see. */
export async function loadJob(m: Member, appointmentId: string) {
  const caps = jobCapabilities(m);
  const base = await db.appointment.findFirst({
    where: { id: appointmentId, ...jobScope(m) },
    select: {
      id: true,
      date: true,
      startTime: true,
      durationMin: true,
      status: true,
      instructions: true,
      propertyId: true,
      serviceType: { select: { name: true } },
      property: {
        select: caps.seeAddress
          ? { bedrooms: true, bathrooms: true, sizeSqft: true, petsNotes: true, street: true, unit: true, city: true, state: true, zip: true, accessInstructions: true }
          : { bedrooms: true, bathrooms: true, sizeSqft: true, petsNotes: true, accessInstructions: true },
      },
      cleaners: { select: { cleanerId: true, payOverrideCents: true, cleaner: { select: { name: true, color: true, position: true } } } },
      timeEntries: { select: { id: true, startedAt: true, endedAt: true }, orderBy: { startedAt: "asc" } },
    },
  });
  if (!base) return null;
  const priceRow = await db.appointment.findUnique({ where: { id: appointmentId }, select: { priceCents: true } });
  await ensureChecklist(appointmentId);
  const [checklist, photos] = await Promise.all([
    db.checklistItem.findMany({ where: { appointmentId }, orderBy: { sortOrder: "asc" } }),
    db.jobPhoto.findMany({ where: { appointmentId }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, uploadedByName: true, uploadedById: true, createdAt: true } }),
  ]);
  const minutes = workedMinutes(base.timeEntries);
  const running = base.timeEntries.find((e) => !e.endedAt) ?? null;

  // Own pay only (Supervisors/Employees). Other workers' pay settings are never loaded.
  let myPay: { cents: number; minutes: number; basis: string } | null = null;
  if (m.cleanerId) {
    const me = base.cleaners.find((c) => c.cleanerId === m.cleanerId);
    if (me) {
      const settings = await db.cleaner.findUnique({ where: { id: m.cleanerId }, select: { payType: true, hourlyCostCents: true, perJobCents: true, payPercent: true } });
      if (settings) myPay = jobPay(settings, { priceCents: priceRow!.priceCents, durationMin: base.durationMin }, minutes || null, me.payOverrideCents);
    }
  }
  const p = base.property as Record<string, unknown>;

  // Home Access & Special Instructions: for admins, and for workers ASSIGNED to this job while it
  // is still to be done (the WHERE clause above already limits workers to their own jobs).
  // Customer identity and address are NOT part of it, so Employees still never see those.
  // Every view is written to the audit log.
  const accessOpen = m.isAdmin || base.status === "SCHEDULED" || base.status === "IN_PROGRESS";
  let homeAccess: HomeAccessData | null = null;
  if (accessOpen) {
    const ha = await readHomeAccess(base.propertyId);
    const legacy = (p.accessInstructions as string | null) ?? null;
    if (ha || legacy) {
      homeAccess = Object.fromEntries(HOME_ACCESS_FIELDS.filter((f) => ha?.[f]).map((f) => [f, ha![f] as string])) as HomeAccessData;
      if (legacy && !homeAccess.entry) homeAccess.entry = legacy;
      await logHomeAccessView(m.companyId, { type: "USER", id: m.user.id, name: m.user.name }, base.propertyId, base.id);
    }
  }

  return {
    homeAccess,
    homeAccessHidden: !accessOpen,
    id: base.id,
    date: base.date,
    startTime: base.startTime,
    durationMin: base.durationMin,
    status: base.status,
    instructions: base.instructions,
    serviceName: base.serviceType?.name ?? null,
    facts: { bedrooms: p.bedrooms as number | null, bathrooms: p.bathrooms as number | null, sizeSqft: p.sizeSqft as number | null, petsNotes: p.petsNotes as string | null },
    address: caps.seeAddress
      ? {
          street: p.street as string,
          unit: p.unit as string | null,
          city: p.city as string,
          state: p.state as string,
          zip: p.zip as string,
        }
      : null,
    // Crew: first names only for workers; admins get the full list on the admin job page.
    crew: base.cleaners.map((c) => ({
      cleanerId: c.cleanerId,
      name: m.isAdmin ? c.cleaner.name : c.cleaner.name.split(" ")[0],
      color: c.cleaner.color,
      position: c.cleaner.position,
      isMe: c.cleanerId === m.cleanerId,
    })),
    timeEntries: base.timeEntries,
    minutesWorked: minutes,
    runningSince: running?.startedAt ?? null,
    checklist: checklist.map((i) => ({ id: i.id, label: i.label, done: i.done, doneByName: i.doneByName, doneAt: i.doneAt })),
    photos: photos.map((ph) => ({ id: ph.id, kind: ph.kind, uploadedByName: ph.uploadedByName, createdAt: ph.createdAt, mine: ph.uploadedById === m.user.id })),
    myPay,
    caps,
  };
}

export type JobDetail = NonNullable<Awaited<ReturnType<typeof loadJob>>>;

/** The signed-in worker's own pay for completed jobs (no customer data is selected). */
export async function listMyEarnings(m: Member, from: string, to: string) {
  if (!m.cleanerId) return { settings: null, rows: [] };
  const settings = await db.cleaner.findUnique({ where: { id: m.cleanerId }, select: { payType: true, hourlyCostCents: true, perJobCents: true, payPercent: true } });
  const jobs = await db.appointment.findMany({
    where: { ...jobScope(m), status: "COMPLETED", date: { gte: from, lte: to } },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
    select: {
      id: true,
      date: true,
      durationMin: true,
      priceCents: true, // used only to compute percentage pay; never returned
      serviceType: { select: { name: true } },
      timeEntries: { select: { startedAt: true, endedAt: true } },
      cleaners: { where: { cleanerId: m.cleanerId }, select: { payOverrideCents: true } },
      payrollLines: { where: { cleanerId: m.cleanerId }, select: { statement: { select: { status: true } } } },
    },
  });
  const rows = jobs.map((j) => {
    const worked = workedMinutes(j.timeEntries);
    const pay = jobPay(settings!, j, worked || null, j.cleaners[0]?.payOverrideCents ?? null);
    const st = j.payrollLines[0]?.statement.status;
    return { id: j.id, date: j.date, serviceName: j.serviceType?.name ?? null, minutes: pay.minutes, cents: pay.cents, timed: worked > 0, inPayroll: st === "PUBLISHED" };
  });
  return { settings, rows };
}

/** Only the worker's own statements, and only once published. */
export async function listMyStatements(m: Member) {
  if (!m.cleanerId) return [];
  return db.payrollStatement.findMany({
    where: { companyId: m.companyId, cleanerId: m.cleanerId, status: "PUBLISHED" },
    orderBy: { periodEnd: "desc" },
    select: { id: true, periodStart: true, periodEnd: true, totalCents: true, minutes: true, publishedAt: true },
  });
}

export async function loadMyStatement(m: Member, id: string) {
  if (!m.cleanerId) return null;
  const s = await db.payrollStatement.findFirst({
    where: { id, companyId: m.companyId, cleanerId: m.cleanerId, status: "PUBLISHED" },
    select: {
      id: true,
      periodStart: true,
      periodEnd: true,
      totalCents: true,
      minutes: true,
      notes: true,
      publishedAt: true,
      lines: { orderBy: [{ date: "asc" }, { sortOrder: "asc" }], select: { id: true, date: true, description: true, minutes: true, amountCents: true } },
    },
  });
  if (!s) return null;
  // Statements created before job references were removed end in " · #XXXXXX"; workers don't see job references.
  return { ...s, lines: s.lines.map((l) => ({ ...l, description: l.description.replace(/\s·\s#[A-Z0-9]{6}$/, "") })) };
}
