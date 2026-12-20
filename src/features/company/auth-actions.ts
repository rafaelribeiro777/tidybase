"use server";

import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  clearAttempts,
  createSession,
  destroySession,
  hashPassword,
  recordFailedAttempt,
  tooManyAttempts,
  verifyPasswordOrDummy,
} from "@/lib/auth";
import { getPublicLocale } from "@/lib/context";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/config";
import { createTranslator } from "@/lib/i18n/translate";
import { fail, parseForm, zEmailReq, zReq, type ActionResult } from "@/lib/validation";
import { ROLES, homePath } from "@/lib/permissions";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { demoEnabled } from "@/lib/env";

const signupSchema = z.object({
  name: zReq(100),
  businessName: zReq(120),
  email: zEmailReq,
  password: z.string().min(8, "validation.passwordLength").max(200),
});

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "company"
  );
}

export async function signup(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(signupSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  if (rateLimited(`signup:${clientIp(await headers())}`, 5, 15 * 60_000)) return { ok: false, message: "auth.tooManyAttempts" };
  const email = p.data.email.toLowerCase();
  if (await db.user.findUnique({ where: { email } })) return fail({ email: "validation.emailTaken" });

  const locale = await getPublicLocale();
  const t = createTranslator(locale);
  const slug = `${slugify(p.data.businessName)}-${crypto.randomBytes(2).toString("hex")}`;
  const user = await db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: p.data.businessName,
        slug,
        email,
        defaultLocale: locale,
        currency: locale === "pt" ? "BRL" : "USD",
        workingHours: JSON.stringify({
          mon: ["08:00", "17:00"],
          tue: ["08:00", "17:00"],
          wed: ["08:00", "17:00"],
          thu: ["08:00", "17:00"],
          fri: ["08:00", "17:00"],
        }),
        // Service types are created without prices: the owner sets their own rates during setup.
        serviceTypes: {
          create: [
            { name: t("defaults.standardClean"), defaultDurationMin: 120, sortOrder: 0 },
            { name: t("defaults.deepClean"), defaultDurationMin: 240, sortOrder: 1 },
            { name: t("defaults.moveClean"), defaultDurationMin: 300, sortOrder: 2 },
          ],
        },
        addOns: {
          create: [
            { name: t("defaults.addonFridge") },
            { name: t("defaults.addonOven") },
            { name: t("defaults.addonWindows") },
            { name: t("defaults.addonLaundry") },
          ],
        },
      },
    });
    return tx.user.create({
      data: { companyId: company.id, name: p.data.name, email, passwordHash: await hashPassword(p.data.password), locale },
    });
  });
  await createSession(user.id);
  redirect("/onboarding");
}

const loginSchema = z.object({ email: zEmailReq, password: zReq(200) });

export async function login(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(loginSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const email = p.data.email.toLowerCase();
  const ip = clientIp(await headers());
  // Lockout per email+IP (8) and per email alone (30): see tooManyAttempts in src/lib/auth.ts.
  const pairKey = `${email}|${ip}`;
  if (tooManyAttempts(pairKey) || tooManyAttempts(email, 30) || rateLimited(`login:${ip}`, 60, 15 * 60_000)) return { ok: false, message: "auth.tooManyAttempts" };
  const user = await db.user.findUnique({ where: { email }, include: { company: { select: { isDemo: true } } } });
  // Always one bcrypt compare, so the answer takes as long for an unknown email. The shared demo
  // workspace is entered only through the demo buttons, never with a password.
  if (!(await verifyPasswordOrDummy(p.data.password, user?.passwordHash)) || !user || user.company.isDemo) {
    recordFailedAttempt(pairKey);
    recordFailedAttempt(email);
    return { ok: false, message: "auth.invalidCredentials", errors: { password: "auth.invalidCredentials" } };
  }
  if (!user.active) return { ok: false, message: "auth.accountDisabled" };
  clearAttempts(pairKey);
  clearAttempts(email);
  await createSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  redirect(user.mustChangePassword ? "/password" : homePath(user.role));
}

/**
 * Signs into the separate demo workspace (created by `npm run db:seed`) as one of its sample
 * accounts, so each access level can be tried. Never touches real data.
 */
export async function loginDemo(role: string = "OWNER"): Promise<ActionResult> {
  if (!demoEnabled()) return { ok: false, message: "common.notFound" };
  const r = (ROLES as readonly string[]).includes(role) ? role : "OWNER";
  const demo = await db.company.findFirst({ where: { isDemo: true }, include: { users: { where: { role: r, active: true }, take: 1 } } });
  const user = demo?.users[0];
  if (!user) return { ok: false, message: "auth.demoMissing" };
  await createSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  redirect(homePath(user.role));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setPublicLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
