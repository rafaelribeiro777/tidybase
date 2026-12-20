"use server";

// Customer portal sign-up / sign-in (public). Customer accounts are a separate account class:
// they never get a staff session, and staff accounts can't sign in here.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { clearAttempts, hashPassword, recordFailedAttempt, tooManyAttempts, verifyPasswordOrDummy } from "@/lib/auth";
import { createCustomerSession, customerOrThrow, destroyCustomerSession, PORTAL_SLUG_COOKIE } from "@/features/portal/customer-auth";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n/config";
import { deleteFile, savePhoto } from "@/lib/storage";
import { normalizePhone } from "@/features/portal/portal-constants";
import { addressSchema, fail, formToObject, parseForm, zEmailOpt, zReq, type ActionResult } from "@/lib/validation";
import { zLocale } from "@/lib/action-helpers";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { demoEnabled } from "@/lib/env";
import { audit, notifyAdmins } from "@/features/messaging/notify";

const zPhoneReq = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v),
  z.string({ required_error: "validation.required" }).min(1, "validation.required").regex(/^[+()\-.\s\d]{7,25}$/, "validation.phone"),
);

const registerSchema = z.object({
  name: zReq(120),
  phone: zPhoneReq,
  email: zEmailOpt,
  locale: zLocale,
  password: z.string().min(8, "validation.passwordLength").max(200),
});

const visitorIp = async () => clientIp(await headers());

function safeNext(v: FormDataEntryValue | null) {
  const s = String(v || "");
  return s.startsWith("/portal") && !s.startsWith("//") ? s : "/portal";
}

/** Finds an existing CRM customer (same company) with this phone or email and no portal account yet. */
async function findCrmMatch(companyId: string, phoneDigits: string, email: string | undefined) {
  const last4 = phoneDigits.slice(-4);
  const byPhone = await db.customer.findMany({ where: { companyId, archived: false, phone: { contains: last4 }, account: null }, select: { id: true, phone: true } });
  const p = byPhone.find((c) => c.phone && normalizePhone(c.phone).slice(-10) === phoneDigits.slice(-10));
  if (p) return p.id;
  if (email) {
    const e = await db.customer.findFirst({ where: { companyId, archived: false, account: null, OR: [{ email }, { email: email.toLowerCase() }] }, select: { id: true } });
    if (e) return e.id;
  }
  return null;
}

export async function registerCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (String(fd.get("website") || "")) return { ok: true }; // honeypot
  const slug = String(fd.get("slug") || "");
  const company = await db.company.findUnique({ where: { slug } });
  if (!company || !company.bookingEnabled) return { ok: false, message: "bookings.unavailable" };
  if (rateLimited(`reg:${company.id}:${await visitorIp()}`, 10, 3600_000)) return { ok: false, message: "bookings.tooMany" };

  const p = parseForm(registerSchema, Object.fromEntries(fd));
  const a = parseForm(addressSchema, formToObject(fd, "a_"), "a_");
  const errors = { ...(p.success ? {} : p.errors), ...(a.success ? {} : a.errors) };
  if (p.success && fd.get("confirm") !== p.data.password) errors.confirm = "validation.passwordMatch";
  if (!p.success || !a.success || Object.keys(errors).length) return fail(errors);
  const d = p.data;
  const phone = normalizePhone(d.phone);
  if (phone.length < 7 || phone.length > 15) return fail({ phone: "validation.phone" });
  const email = d.email?.toLowerCase();
  if (await db.customerAccount.findUnique({ where: { companyId_phone: { companyId: company.id, phone } } })) return fail({ phone: "portal.auth.phoneTaken" });
  if (email && (await db.customerAccount.findFirst({ where: { companyId: company.id, email } }))) return fail({ email: "portal.auth.emailTaken" });

  // Link to an existing CRM record instead of creating a duplicate. Because the sign-up can't prove
  // it's really that person yet, such accounts start UNVERIFIED: they see only what they create
  // through the portal until a manager confirms the link (Customers → the customer → Portal account).
  const matchId = await findCrmMatch(company.id, phone, email);
  const passwordHash = await hashPassword(d.password);
  const addr = a.data;

  // The photo is saved last, right before the writes, and removed again if they fail.
  let photoKey: string | null = null;
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    const saved = await savePhoto(company.id, photo);
    if ("error" in saved) return fail({ photo: saved.error });
    photoKey = saved.key;
  }
  let account;
  try {
    account = await db.$transaction(async (tx) => {
      const customerId =
        matchId ??
        (await tx.customer.create({ data: { companyId: company.id, name: d.name, phone: d.phone, email: email ?? null, locale: d.locale, status: "LEAD" } })).id;
      const acc = await tx.customerAccount.create({
        data: { companyId: company.id, customerId, name: d.name, phone, email: email ?? null, passwordHash, locale: d.locale, photoKey, verified: !matchId, lastLoginAt: new Date() },
      });
      // The first address is primary within the account's own scope. For a matched (unverified)
      // sign-up that never touches the CRM record's primary; confirmAccountLink keeps the oldest one.
      await tx.property.create({
        data: {
          companyId: company.id,
          customerId,
          street: addr.street,
          unit: addr.unit ?? null,
          city: addr.city,
          state: addr.state,
          zip: addr.zip,
          country: addr.country,
          lat: addr.lat ?? null,
          lng: addr.lng ?? null,
          verified: addr.verified,
          isPrimary: true,
          createdByAccountId: acc.id,
        },
      });
      return acc;
    });
  } catch (e) {
    if (photoKey) await deleteFile(photoKey); // nothing points at the upload
    throw e;
  }
  await audit(company.id, { type: "CUSTOMER", id: account.id, name: d.name }, matchId ? "account.linkPending" : "account.created", { type: "customer", id: account.customerId }, {}, await visitorIp());
  await notifyAdmins(company.id, matchId ? "accountLinkPending" : "newCustomer", { name: d.name }, `/customers/${account.customerId}`);
  await createCustomerSession(account.id, company.slug);
  (await cookies()).set(LOCALE_COOKIE, d.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(safeNext(fd.get("next")));
}

const loginSchema = z.object({ login: zReq(200), password: zReq(200) });

export async function loginCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const slug = String(fd.get("slug") || "");
  const company = await db.company.findUnique({ where: { slug } });
  if (!company) return { ok: false, message: "common.notFound" };
  const p = parseForm(loginSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const login = p.data.login.trim().toLowerCase();
  const ip = await visitorIp();
  // Lockout per login+IP (8) and per login alone (30): see tooManyAttempts in src/lib/auth.ts.
  // Phone logins are keyed in their normalized form, so "555-0100" and "5550100" share one counter.
  const key = `c:${company.id}:${login.includes("@") ? login : normalizePhone(login)}`;
  const pairKey = `${key}|${ip}`;
  if (tooManyAttempts(pairKey) || tooManyAttempts(key, 30) || rateLimited(`login:${ip}`, 60, 15 * 60_000)) return { ok: false, message: "auth.tooManyAttempts" };
  const account = login.includes("@")
    ? await db.customerAccount.findFirst({ where: { companyId: company.id, email: login } })
    : await db.customerAccount.findUnique({ where: { companyId_phone: { companyId: company.id, phone: normalizePhone(login) } } });
  // Always one bcrypt compare, so the answer takes as long when no account has this login.
  if (!(await verifyPasswordOrDummy(p.data.password, account?.passwordHash)) || !account) {
    recordFailedAttempt(pairKey);
    recordFailedAttempt(key);
    return { ok: false, message: "portal.auth.invalid", errors: { password: "portal.auth.invalid" } };
  }
  if (!account.active) return { ok: false, message: "auth.accountDisabled" };
  clearAttempts(pairKey);
  clearAttempts(key);
  await createCustomerSession(account.id, company.slug);
  await db.customerAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(LOCALE_COOKIE, account.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(safeNext(fd.get("next")));
}

/**
 * Demo workspace only: signs in as its sample customer (no typed password), like the staff demo buttons.
 * Only for the company whose login page posted it (`slug`), and only if that company is a demo.
 */
export async function loginDemoCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (!demoEnabled()) return { ok: false, message: "common.notFound" };
  const company = { slug: String(fd.get("slug") || ""), isDemo: true };
  const acc =
    (await db.customerAccount.findFirst({ where: { company, email: "emily@example.com", active: true }, include: { company: true } })) ??
    (await db.customerAccount.findFirst({ where: { company, verified: true, active: true }, include: { company: true } }));
  if (!acc) return { ok: false, message: "auth.demoMissing" };
  await createCustomerSession(acc.id, acc.company.slug);
  await db.customerAccount.update({ where: { id: acc.id }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(LOCALE_COOKIE, acc.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect("/portal");
}

export async function logoutCustomer() {
  const slug = (await cookies()).get(PORTAL_SLUG_COOKIE)?.value;
  await destroyCustomerSession();
  redirect(slug ? `/book/${encodeURIComponent(slug)}` : "/login");
}

/** Customers choose their language; it's remembered on their account (and used for documents). */
export async function setCustomerLocale(locale: string) {
  if (!isLocale(locale)) return;
  const c = await customerOrThrow();
  await db.customerAccount.update({ where: { id: c.account.id }, data: { locale } });
  // The CRM record's language drives quotes/invoices/emails; an unverified sign-up can't change it.
  if (c.verified) await db.customer.update({ where: { id: c.customerId }, data: { locale } });
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
