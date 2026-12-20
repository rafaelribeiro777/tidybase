// Every read the customer portal makes goes through this module. Each query is scoped to the
// signed-in customer's own records (companyId + customerId), and selects only customer-safe
// fields: no internal notes, no crew/employee details, no pay, no other customers.
//
// UNVERIFIED accounts (a sign-up that matched an existing CRM customer and is waiting for a
// manager to confirm it) only see what the account itself created: its own properties and quote
// requests. Schedule, invoices, payments and supervisor messaging stay closed until confirmed.
import { db } from "@/lib/db";
import type { CustomerCtx } from "@/features/portal/customer-auth";
import { localizeMessages } from "@/features/messaging/translation";

export function propertyScope(c: CustomerCtx) {
  return c.verified
    ? { companyId: c.companyId, customerId: c.customerId, archived: false }
    : { companyId: c.companyId, customerId: c.customerId, archived: false, createdByAccountId: c.account.id };
}

export function requestScope(c: CustomerCtx) {
  return c.verified ? { companyId: c.companyId, customerId: c.customerId } : { companyId: c.companyId, customerId: c.customerId, accountId: c.account.id };
}

/**
 * The customer's own notifications. An unverified account also never sees anything created before
 * it signed up (defense in depth: such rows shouldn't exist, see the portal README).
 */
export function notificationScope(c: CustomerCtx) {
  return {
    companyId: c.companyId,
    audience: "CUSTOMER",
    customerId: c.customerId,
    ...(c.verified ? {} : { createdAt: { gte: c.account.createdAt } }),
  };
}

const ADDRESS = { id: true, label: true, street: true, unit: true, city: true, state: true, zip: true, country: true } as const;

export async function listMyProperties(c: CustomerCtx) {
  return db.property.findMany({
    where: propertyScope(c),
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    select: { ...ADDRESS, isPrimary: true, bedrooms: true, bathrooms: true, sizeSqft: true, propertyType: true, floors: true, petsNotes: true },
  });
}

const APPT_SELECT = {
  id: true,
  date: true,
  startTime: true,
  durationMin: true,
  status: true,
  serviceType: { select: { name: true } },
  property: { select: ADDRESS },
  series: { select: { frequency: true, interval: true, intervalUnit: true } },
  scheduleRequests: { where: { status: "PENDING" }, select: { id: true, kind: true } },
} as const;

export async function listMyAppointments(c: CustomerCtx, when: "upcoming" | "past", take = 50) {
  if (!c.verified) return [];
  return db.appointment.findMany({
    where:
      when === "upcoming"
        ? { companyId: c.companyId, customerId: c.customerId, date: { gte: c.today }, status: { in: ["SCHEDULED", "IN_PROGRESS"] } }
        : { companyId: c.companyId, customerId: c.customerId, OR: [{ date: { lt: c.today } }, { status: { in: ["COMPLETED", "CANCELLED"] } }], status: { not: "SKIPPED" } },
    orderBy: when === "upcoming" ? [{ date: "asc" }, { startTime: "asc" }] : [{ date: "desc" }, { startTime: "desc" }],
    take,
    select: APPT_SELECT,
  });
}

export async function loadMyAppointment(c: CustomerCtx, id: string) {
  if (!c.verified) return null;
  return db.appointment.findFirst({ where: { id, companyId: c.companyId, customerId: c.customerId }, select: { ...APPT_SELECT, instructions: true } });
}

export type PortalAppointment = NonNullable<Awaited<ReturnType<typeof loadMyAppointment>>>;

export async function listMyRequests(c: CustomerCtx) {
  return db.quoteRequest.findMany({
    where: requestScope(c),
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      number: true,
      status: true,
      cleaningType: true,
      frequency: true,
      createdAt: true,
      quote: { select: { status: true, expiresAt: true, totalCents: true, sentAt: true } },
      estimates: { where: { status: "SENT" }, select: { totalCents: true }, take: 1, orderBy: { createdAt: "desc" } },
    },
  });
}

export async function loadMyRequest(c: CustomerCtx, id: string) {
  const r = await db.quoteRequest.findFirst({
    where: { id, ...requestScope(c) },
    include: {
      property: { select: ADDRESS },
      photos: { orderBy: { createdAt: "asc" }, select: { id: true, area: true, note: true } },
      // Only estimates that were actually sent to the customer; never internal drafts or manager notes.
      estimates: { where: { status: "SENT" }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, source: true, items: true, subtotalCents: true, discountCents: true, totalCents: true, durationMin: true, customerMessage: true, sentAt: true } },
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, author: true, authorName: true, body: true, lang: true, translations: true, createdAt: true } },
      quote: {
        select: {
          id: true,
          number: true,
          status: true,
          frequency: true,
          interval: true,
          intervalUnit: true,
          subtotalCents: true,
          discountCents: true,
          totalCents: true,
          durationMin: true,
          terms: true,
          notes: true,
          issueDate: true,
          expiresAt: true,
          sentAt: true,
          respondedAt: true,
          serviceType: { select: { name: true } },
          property: { select: ADDRESS },
          items: { orderBy: { sortOrder: "asc" }, select: { id: true, kind: true, description: true, quantity: true, unitPriceCents: true } },
        },
      },
    },
  });
  if (!r) return null;
  // The official quote is visible only once a manager has sent it.
  const quote = r.quote && r.quote.sentAt && r.quote.status !== "DRAFT" ? r.quote : null;
  const { internalNotes: _i, translations: _t, ...safe } = r;
  // The office's messages in the customer's language (the customer's own stay as written).
  const messages = localizeMessages("request", r.messages, c.locale, (m) => m.author === "CUSTOMER");
  return { ...safe, messages, quote };
}

export async function listMyInvoices(c: CustomerCtx) {
  if (!c.verified) return [];
  return db.invoice.findMany({
    where: { companyId: c.companyId, customerId: c.customerId, status: { in: ["SENT", "PAID"] } },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }],
    select: {
      id: true,
      number: true,
      issueDate: true,
      dueDate: true,
      status: true,
      totalCents: true,
      paidCents: true,
      appointment: { select: { date: true } },
      paymentSubmissions: { where: { status: "PENDING" }, select: { id: true, amountCents: true, methodLabel: true, sentOn: true } },
    },
  });
}

export async function listMyPayments(c: CustomerCtx) {
  if (!c.verified) return [];
  return db.payment.findMany({
    where: { companyId: c.companyId, invoice: { customerId: c.customerId, status: { in: ["SENT", "PAID"] } } },
    orderBy: { date: "desc" },
    take: 50,
    select: { id: true, amountCents: true, date: true, method: true, invoice: { select: { number: true } } },
  });
}

export async function listPaymentMethods(companyId: string) {
  return db.companyPaymentMethod.findMany({ where: { companyId, enabled: true }, orderBy: { sortOrder: "asc" }, select: { id: true, kind: true, label: true, instructions: true } });
}

/**
 * The supervisor a customer may contact: the one assigned on the customer record, else the
 * supervisor on their next visit, else on their latest visit. Only active supervisors who can sign in.
 */
export async function resolveSupervisor(companyId: string, customerId: string, today: string) {
  const eligible = { companyId, position: "SUPERVISOR", active: true, user: { is: { active: true } } } as const;
  const customer = await db.customer.findFirst({ where: { id: customerId, companyId }, select: { supervisorId: true } });
  if (customer?.supervisorId) {
    const s = await db.cleaner.findFirst({ where: { id: customer.supervisorId, ...eligible }, select: { id: true, name: true } });
    if (s) return s;
  }
  for (const when of ["next", "last"] as const) {
    const a = await db.appointment.findFirst({
      where: {
        companyId,
        customerId,
        status: when === "next" ? "SCHEDULED" : { in: ["COMPLETED", "SCHEDULED", "IN_PROGRESS"] },
        date: when === "next" ? { gte: today } : { lt: today },
        cleaners: { some: { cleaner: eligible } },
      },
      orderBy: when === "next" ? [{ date: "asc" }, { startTime: "asc" }] : [{ date: "desc" }, { startTime: "desc" }],
      select: { cleaners: { where: { cleaner: eligible }, select: { cleaner: { select: { id: true, name: true } } }, take: 1 } },
    });
    if (a?.cleaners[0]) return a.cleaners[0].cleaner;
  }
  return null;
}

export async function customerUnread(c: CustomerCtx) {
  const [notifications, messages] = await Promise.all([
    db.notification.count({ where: { ...notificationScope(c), readAt: null } }),
    c.verified
      ? db.customerMessage.count({ where: { companyId: c.companyId, conversation: { customerId: c.customerId }, sender: { not: "CUSTOMER" }, readByCustomerAt: null } })
      : Promise.resolve(0),
  ]);
  return { notifications, messages };
}
