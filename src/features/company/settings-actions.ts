"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx, requireMember } from "@/lib/context";
import { createSession, hashPassword, verifyPassword } from "@/lib/auth";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/config";
import { WEEKDAY_KEYS, isTime } from "@/lib/dates";
import { deleteFile, saveImage } from "@/lib/storage";
import {
  fail,
  parseForm,
  zBool,
  zEmailOpt,
  zEmailReq,
  zFloatOpt,
  zIntOpt,
  zIntReq,
  zMoneyOpt,
  zOpt,
  zPhoneOpt,
  zReq,
  type ActionResult,
} from "@/lib/validation";
import { zLocale } from "@/lib/action-helpers";
import { checklistLabels, checklistTemplate, sameLabels, syncUpcomingChecklists } from "@/features/jobs/job-access";

/** "Saved" toast, mentioning how many upcoming visits got the updated checklist. */
function savedWithChecklist(updated: number): ActionResult {
  return updated > 0 ? { ok: true, message: "settings.checklistSynced", messageVars: { count: updated } } : { ok: true, message: "settings.saved" };
}
import { homePath } from "@/lib/permissions";

/** Any role may change their own interface language. */
export async function setUserLocale(locale: string) {
  const ctx = await requireMember({ allowPasswordChange: true });
  if (!isLocale(locale)) return;
  await db.user.update({ where: { id: ctx.user.id }, data: { locale } });
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

function validTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const businessSchema = z.object({
  name: zReq(120),
  email: zEmailOpt,
  phone: zPhoneOpt,
  website: zOpt(200),
  street: zOpt(200),
  unit: zOpt(50),
  city: zOpt(100),
  state: zOpt(100),
  zip: zOpt(20),
  country: zOpt(2),
  currency: z.enum(["USD", "CAD", "MXN", "BRL", "EUR", "GBP"]),
  timezone: zReq(60).refine(validTimezone, "validation.timezone"),
  taxRatePct: zFloatOpt(0, 100),
  paymentTerms: zIntOpt(0, 365),
  quoteValidityDays: zIntOpt(1, 365),
  paymentInstructions: zOpt(2000),
});

export async function saveBusiness(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(businessSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  let logoPath: string | null | undefined = undefined;
  const logo = fd.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const saved = await saveImage(ctx.companyId, logo);
    if ("error" in saved) return fail({ logo: saved.error });
    logoPath = saved.key;
  } else if (fd.get("removeLogo") === "true") {
    logoPath = null;
  }
  const d = p.data;
  try {
    await db.company.update({
      where: { id: ctx.companyId },
      data: {
        name: d.name,
        email: d.email ?? null,
        phone: d.phone ?? null,
        website: d.website ?? null,
        street: d.street ?? null,
        unit: d.unit ?? null,
        city: d.city ?? null,
        state: d.state ?? null,
        zip: d.zip ?? null,
        country: d.country ?? "US",
        currency: d.currency,
        timezone: d.timezone,
        taxRatePct: d.taxRatePct ?? 0,
        paymentTerms: d.paymentTerms ?? 14,
        quoteValidityDays: d.quoteValidityDays ?? 30,
        paymentInstructions: d.paymentInstructions ?? null,
        ...(logoPath !== undefined ? { logoPath } : {}),
      },
    });
  } catch (e) {
    if (logoPath) await deleteFile(logoPath); // the new upload is not referenced by anything
    throw e;
  }
  // The old logo file is removed only once the company no longer points at it.
  if (logoPath !== undefined && ctx.company.logoPath && ctx.company.logoPath !== logoPath) await deleteFile(ctx.company.logoPath);
  revalidatePath("/", "layout");
  return { ok: true, message: "settings.saved" };
}

const serviceTypeSchema = z.object({
  name: zReq(80),
  basePriceCents: zMoneyOpt,
  perBedroomCents: zMoneyOpt,
  perBathroomCents: zMoneyOpt,
  perSqft: zFloatOpt(0, 1000),
  minPriceCents: zMoneyOpt,
  defaultDurationMin: zIntReq(15, 1440),
  active: zBool,
  checklist: zOpt(5000),
});

export async function saveServiceType(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(serviceTypeSchema, { ...raw, basePriceCents: raw.basePrice, perBedroomCents: raw.perBedroom, perBathroomCents: raw.perBathroom, minPriceCents: raw.minPrice });
  if (!p.success) {
    const map: Record<string, string> = { basePriceCents: "basePrice", perBedroomCents: "perBedroom", perBathroomCents: "perBathroom", minPriceCents: "minPrice" };
    return fail(Object.fromEntries(Object.entries(p.errors).map(([k, v]) => [map[k] ?? k, v])));
  }
  const data = {
    name: p.data.name,
    basePriceCents: p.data.basePriceCents ?? 0,
    perBedroomCents: p.data.perBedroomCents ?? 0,
    perBathroomCents: p.data.perBathroomCents ?? 0,
    perSqftCents: Math.round((p.data.perSqft ?? 0) * 100 * 100) / 100, // $/sqft → cents/sqft
    minPriceCents: p.data.minPriceCents ?? 0,
    defaultDurationMin: p.data.defaultDurationMin,
    active: id ? p.data.active : true,
    checklist: p.data.checklist ?? null,
  };
  let updated = 0;
  if (id) {
    const before = await db.serviceType.findFirst({ where: { id, companyId: ctx.companyId }, select: { checklist: true } });
    if (!before) return { ok: false, message: "common.notFound" };
    await db.serviceType.updateMany({ where: { id, companyId: ctx.companyId }, data });
    // Only when this service's checklist really changed (not e.g. its price): upcoming visits of the
    // service get the new list; hand-edited ones keep theirs.
    if (!sameLabels(checklistTemplate(before.checklist, ctx.company), checklistTemplate(data.checklist, ctx.company))) {
      updated = await syncUpcomingChecklists(ctx.companyId, ctx.today, { serviceTypeId: id });
    }
  } else {
    const count = await db.serviceType.count({ where: { companyId: ctx.companyId } });
    await db.serviceType.create({ data: { ...data, companyId: ctx.companyId, sortOrder: count } });
  }
  revalidatePath("/settings");
  if (updated) revalidatePath("/schedule", "layout");
  return savedWithChecklist(updated);
}

export async function deleteServiceType(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const st = await db.serviceType.findFirst({
    where: { id, companyId: ctx.companyId },
    include: { _count: { select: { appointments: true, quotes: true, series: true } } },
  });
  if (!st) return { ok: false, message: "common.notFound" };
  if (st._count.appointments + st._count.quotes + st._count.series > 0) {
    await db.serviceType.update({ where: { id }, data: { active: false } });
    revalidatePath("/settings");
    return { ok: true, message: "settings.serviceDeactivated" };
  }
  await db.serviceType.delete({ where: { id } });
  revalidatePath("/settings");
  return { ok: true, message: "settings.deleted" };
}

export async function saveAddOn(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(z.object({ name: zReq(80), priceCents: zMoneyOpt }), { ...raw, priceCents: raw.price });
  if (!p.success) return fail({ ...p.errors, ...(p.errors.priceCents ? { price: p.errors.priceCents } : {}) });
  const data = { name: p.data.name, priceCents: p.data.priceCents ?? 0 };
  if (id) await db.addOn.updateMany({ where: { id, companyId: ctx.companyId }, data });
  else await db.addOn.create({ data: { ...data, companyId: ctx.companyId } });
  revalidatePath("/settings");
  return { ok: true, message: "settings.saved" };
}

export async function deleteAddOn(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.addOn.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  revalidatePath("/settings");
  return { ok: true, message: "settings.deleted" };
}

export async function saveDiscounts(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ WEEKLY: zFloatOpt(0, 100), BIWEEKLY: zFloatOpt(0, 100), MONTHLY: zFloatOpt(0, 100) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  let current: Record<string, number> = {};
  try {
    current = JSON.parse(ctx.company.frequencyDiscounts || "{}") ?? {};
  } catch {}
  await db.company.update({
    where: { id: ctx.companyId },
    // Other keys (e.g. the every-3-weeks discount set under Quotes & AI) are kept.
    data: { frequencyDiscounts: JSON.stringify({ ...current, WEEKLY: p.data.WEEKLY ?? 0, BIWEEKLY: p.data.BIWEEKLY ?? 0, MONTHLY: p.data.MONTHLY ?? 0 }) },
  });
  revalidatePath("/settings");
  return { ok: true, message: "settings.saved" };
}

export async function saveScheduling(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const hours: Record<string, [string, string]> = {};
  const errors: Record<string, string> = {};
  for (const d of WEEKDAY_KEYS) {
    if (fd.get(`open_${d}`) !== "on") continue;
    const from = String(fd.get(`from_${d}`) || "");
    const to = String(fd.get(`to_${d}`) || "");
    if (!isTime(from) || !isTime(to) || from >= to) errors[`to_${d}`] = "validation.hours";
    else hours[d] = [from, to];
  }
  const p = parseForm(
    z.object({ defaultDurationMin: zIntReq(15, 1440), recurringHorizonDays: zIntReq(30, 730), defaultChecklist: zOpt(5000) }),
    Object.fromEntries(fd),
  );
  if (!p.success) Object.assign(errors, p.errors);
  if (!p.success || Object.keys(errors).length) return fail(errors);
  // Text identical to the built-in list (in the company's language) is stored as "built-in", so the
  // list keeps following the company language instead of being frozen in one language.
  const builtIn = checklistTemplate(null, { defaultChecklist: null, defaultLocale: ctx.company.defaultLocale });
  const submitted = p.data.defaultChecklist ?? null;
  const defaultChecklist = submitted && sameLabels(checklistLabels(submitted), builtIn) ? null : submitted;
  await db.company.update({
    where: { id: ctx.companyId },
    data: {
      workingHours: JSON.stringify(hours),
      defaultDurationMin: p.data.defaultDurationMin,
      recurringHorizonDays: p.data.recurringHorizonDays,
      defaultChecklist,
    },
  });
  // Only when the default checklist really changed (not e.g. the working hours): upcoming visits that
  // use it get the new list; hand-edited ones keep theirs.
  const before = checklistTemplate(null, ctx.company);
  const after = checklistTemplate(null, { defaultChecklist, defaultLocale: ctx.company.defaultLocale });
  const updated = sameLabels(before, after) ? 0 : await syncUpcomingChecklists(ctx.companyId, ctx.today, { companyDefault: true });
  revalidatePath("/settings");
  if (updated) revalidatePath("/schedule", "layout");
  return savedWithChecklist(updated);
}

// Team members (cleaners), their logins and pay are managed in src/features/team/team-actions.ts.

export async function saveLanguageSettings(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ locale: zLocale, defaultLocale: zLocale, bookingEnabled: zBool }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  await db.user.update({ where: { id: ctx.user.id }, data: { locale: p.data.locale } });
  await db.company.update({ where: { id: ctx.companyId }, data: { defaultLocale: p.data.defaultLocale, bookingEnabled: p.data.bookingEnabled } });
  (await cookies()).set(LOCALE_COOKIE, p.data.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { ok: true, message: "settings.saved" };
}

export async function saveAccount(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ name: zReq(100), email: zEmailReq, current: zOpt(200) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const email = p.data.email.toLowerCase();
  if (email !== ctx.user.email) {
    if (ctx.company.isDemo) return { ok: false, message: "demo.readonlyAccount" };
    // Password resets go to the login email, so changing it needs the current password.
    if (!p.data.current) return fail({ current: "validation.required" });
    if (!(await verifyPassword(p.data.current, ctx.user.passwordHash))) return fail({ current: "auth.wrongPassword" });
    if (await db.user.findUnique({ where: { email } })) return fail({ email: "validation.emailTaken" });
  }
  await db.user.update({ where: { id: ctx.user.id }, data: { name: p.data.name, email } });
  revalidatePath("/", "layout");
  return { ok: true, message: "settings.saved" };
}

/** Any role: change your own password. Also completes a required first-login password change. */
export async function changePassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireMember({ allowPasswordChange: true });
  if (ctx.company.isDemo) return { ok: false, message: "demo.readonlyAccount" };
  const p = parseForm(
    z.object({ current: zReq(200), next: z.string().min(8, "validation.passwordLength").max(200), confirm: z.string() }).refine((d) => d.next === d.confirm, {
      path: ["confirm"],
      message: "validation.passwordMatch",
    }),
    Object.fromEntries(fd),
  );
  if (!p.success) return fail(p.errors);
  if (!(await verifyPassword(p.data.current, ctx.user.passwordHash))) return fail({ current: "auth.wrongPassword" });
  if (p.data.next === p.data.current) return fail({ next: "validation.passwordSame" });
  const wasRequired = ctx.user.mustChangePassword;
  await db.user.update({ where: { id: ctx.user.id }, data: { passwordHash: await hashPassword(p.data.next), mustChangePassword: false } });
  // Sign out every other device, keep this one.
  await db.session.deleteMany({ where: { userId: ctx.user.id } });
  await createSession(ctx.user.id);
  if (wasRequired) redirect(`${homePath(ctx.role)}?toast=settings.passwordChanged`);
  return { ok: true, message: "settings.passwordChanged" };
}

export async function signOutEverywhere(): Promise<ActionResult> {
  const ctx = await requireMember({ allowPasswordChange: true });
  // The demo logins are shared: one visitor must not sign everyone else out.
  if (ctx.company.isDemo) return { ok: false, message: "demo.readonlyAccount" };
  await db.session.deleteMany({ where: { userId: ctx.user.id } });
  redirect("/login");
}

// ---------- First-time setup ----------

const onboardingSchema = z.object({
  name: zReq(120),
  phone: zPhoneOpt,
  email: zEmailOpt,
  currency: z.enum(["USD", "CAD", "MXN", "BRL", "EUR", "GBP"]),
  timezone: zReq(60).refine(validTimezone, "validation.timezone"),
  locale: zLocale,
  cleanerName: zOpt(100),
});

export async function completeOnboarding(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(onboardingSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const services = await db.serviceType.findMany({ where: { companyId: ctx.companyId } });
  const prices: { id: string; cents: number }[] = [];
  const errors: Record<string, string> = {};
  for (const s of services) {
    const r = zMoneyOpt.safeParse(fd.get(`price_${s.id}`));
    if (!r.success) errors[`price_${s.id}`] = "validation.money";
    else if (r.data != null) prices.push({ id: s.id, cents: r.data });
  }
  if (Object.keys(errors).length) return fail(errors);
  await db.$transaction([
    db.company.update({
      where: { id: ctx.companyId },
      data: {
        name: p.data.name,
        phone: p.data.phone ?? null,
        email: p.data.email ?? ctx.company.email,
        currency: p.data.currency,
        timezone: p.data.timezone,
        defaultLocale: p.data.locale,
        onboarded: true,
      },
    }),
    db.user.update({ where: { id: ctx.user.id }, data: { locale: p.data.locale } }),
    ...prices.map((x) => db.serviceType.update({ where: { id: x.id }, data: { basePriceCents: x.cents } })),
    ...(p.data.cleanerName ? [db.cleaner.create({ data: { companyId: ctx.companyId, name: p.data.cleanerName } })] : []),
  ]);
  redirect("/dashboard?toast=onboarding.done");
}
