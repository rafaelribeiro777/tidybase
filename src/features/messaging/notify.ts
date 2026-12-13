// Notifications and audit records (server-only helpers, not server actions).
//
// Notifications are stored as a kind + parameters and rendered in the READER's language at display
// time, so an Owner reading in Portuguese and a customer reading in Spanish each get their own
// language. Parameters never contain household access instructions or codes.
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { createTranslator, type T } from "@/lib/i18n/translate";
import { makeFormatters, type Formatters } from "@/lib/format";
import { sendEmail } from "@/lib/email";

export type NotifyParams = Record<string, string | number>;

export async function notifyAdmins(companyId: string, kind: string, params: NotifyParams = {}, link?: string) {
  await db.notification.create({ data: { companyId, audience: "ADMIN", kind, params: JSON.stringify(params), link } });
}

/**
 * In-app notification for a customer (shown in the portal). With `email: true` it is also emailed in
 * the customer's language when they have an email address (stored in the outbox if SMTP is off).
 */
export async function notifyCustomer(companyId: string, customerId: string, kind: string, params: NotifyParams = {}, link?: string, opts: { email?: boolean } = {}) {
  await db.notification.create({ data: { companyId, audience: "CUSTOMER", customerId, kind, params: JSON.stringify(params), link } });
  if (!opts.email) return;
  const c = await db.customer.findFirst({ where: { id: customerId, companyId }, include: { company: true, account: { select: { locale: true, email: true, verified: true } } } });
  const to = c?.account?.verified === false ? c.account.email : (c?.email ?? c?.account?.email);
  if (!c || !to) return;
  const locale = c.account?.locale ?? c.locale;
  const t = createTranslator(locale);
  const fmt = makeFormatters(locale, c.company.currency, c.company.timezone);
  const { title, body } = renderNotification(t, fmt, "customer", kind, params);
  const url = link ? `${appUrl()}${link}` : "";
  const signature = [c.company.name, c.company.phone, c.company.email].filter(Boolean).join("\n");
  await sendEmail({
    companyId,
    to,
    subject: title,
    text: `${body}${url ? `\n\n${t("notif.openPortal")}: ${url}` : ""}\n\n${signature}`,
    replyTo: c.company.email,
    fromName: c.company.name,
    relatedType: "notification",
    relatedId: customerId,
  });
}

/** Renders a stored notification. Params ending in Date / Time / Cents are formatted for the reader. */
/** In-app notification for one team member (shown in their portal). */
export async function notifyWorker(companyId: string, cleanerId: string, kind: string, params: NotifyParams = {}, link?: string) {
  await db.notification.create({ data: { companyId, audience: "WORKER", cleanerId, kind, params: JSON.stringify(params), link } });
}

export function renderNotification(t: T, fmt: Formatters, audience: "admin" | "customer" | "worker", kind: string, params: NotifyParams | string) {
  let p: NotifyParams = {};
  try {
    p = typeof params === "string" ? JSON.parse(params || "{}") : params;
  } catch {}
  const vars: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k.endsWith("Date") && typeof v === "string") vars[k] = fmt.date(v, "full");
    else if (k.endsWith("Time") && typeof v === "string") vars[k] = fmt.time(v);
    else if (k.endsWith("Cents") && typeof v === "number") vars[k] = fmt.money(v);
    else vars[k] = v;
  }
  return { title: t(`notif.${audience}.${kind}.title`, vars), body: t(`notif.${audience}.${kind}.body`, vars) };
}

export type Actor = { type: "USER" | "CUSTOMER" | "SYSTEM" | "AI"; id?: string | null; name?: string | null };

export async function audit(companyId: string, actor: Actor, action: string, entity?: { type: string; id: string }, details?: Record<string, unknown>, ip?: string | null) {
  await db.auditLog.create({
    data: {
      companyId,
      actorType: actor.type,
      actorId: actor.id ?? null,
      actorName: actor.name ?? null,
      action,
      entityType: entity?.type ?? null,
      entityId: entity?.id ?? null,
      details: details ? JSON.stringify(details) : null,
      ip: ip ?? null,
    },
  });
}
