import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { toLocale } from "@/lib/i18n/config";
import { createTranslator } from "@/lib/i18n/translate";
import { makeFormatters } from "@/lib/format";
import { todayIn } from "@/lib/dates";

// Customer portal sessions. Completely separate from staff sessions (different cookie, table and
// account class): a customer session can never open the business interface, and a staff session
// can never open the portal.
export const CUSTOMER_COOKIE = "tb_customer";
/** Remembers which company's portal to send a signed-out visitor to (not sensitive). */
export const PORTAL_SLUG_COOKIE = "tb_portal";
const SESSION_DAYS = 30;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function createCustomerSession(accountId: string, slug: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.customerSession.create({ data: { id: sha256(token), accountId, expiresAt } });
  const jar = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", expires: expiresAt };
  jar.set(CUSTOMER_COOKIE, token, opts);
  jar.set(PORTAL_SLUG_COOKIE, slug, { ...opts, httpOnly: false, expires: new Date(Date.now() + 365 * 86400_000) });
}

export async function destroyCustomerSession() {
  const jar = await cookies();
  const token = jar.get(CUSTOMER_COOKIE)?.value;
  if (token) await db.customerSession.deleteMany({ where: { id: sha256(token) } });
  jar.delete(CUSTOMER_COOKIE);
}

async function sessionAccount() {
  const jar = await cookies();
  const token = jar.get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  const s = await db.customerSession.findUnique({
    where: { id: sha256(token) },
    include: { account: { include: { company: true, customer: true } } },
  });
  if (!s) return null;
  if (s.expiresAt < new Date()) {
    await db.customerSession.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  const a = s.account;
  if (!a.active || a.customer.archived) return null;
  return a;
}

/** The signed-in customer (or null), with translator and formatters in their language. */
export const getCustomer = cache(async () => {
  const account = await sessionAccount();
  if (!account) return null;
  const locale = toLocale(account.locale);
  return {
    account,
    customer: account.customer,
    customerId: account.customerId,
    company: account.company,
    companyId: account.companyId,
    verified: account.verified,
    locale,
    t: createTranslator(locale),
    fmt: makeFormatters(locale, account.company.currency, account.company.timezone),
    today: todayIn(account.company.timezone),
  };
});

export type CustomerCtx = NonNullable<Awaited<ReturnType<typeof getCustomer>>>;

/** Guard for every portal page and customer action. */
export async function requireCustomer(): Promise<CustomerCtx> {
  const c = await getCustomer();
  if (!c) {
    const slug = (await cookies()).get(PORTAL_SLUG_COOKIE)?.value;
    redirect(slug ? `/book/${encodeURIComponent(slug)}/login` : "/login");
  }
  return c;
}

/** For server actions: throws instead of redirecting. */
export async function customerOrThrow(): Promise<CustomerCtx> {
  const c = await getCustomer();
  if (!c) throw new Error("UNAUTHORIZED");
  return c;
}
