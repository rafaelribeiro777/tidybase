"use server";

// "Forgot password" (public). Used by staff (/forgot) and portal customers (/book/<slug>/forgot).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { clearAttempts, hashPassword } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { createTranslator } from "@/lib/i18n/translate";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { withToast } from "@/lib/action-helpers";
import { fail, parseForm, zEmailReq, type ActionResult } from "@/lib/validation";
import { createResetToken, readResetToken, RESET_MINUTES, type ResetKind } from "./password-reset";

async function sendResetEmail(a: { companyId: string; companyName: string; to: string; name: string; locale: string; path: string; token: string }) {
  const t = createTranslator(a.locale);
  const body = (link: string) => t("auth.resetEmailBody", { name: a.name, link, minutes: RESET_MINUTES });
  await sendEmail({
    companyId: a.companyId,
    to: a.to,
    subject: t("auth.resetEmailSubject", { company: a.companyName }),
    text: body(`${appUrl()}${a.path}?token=${a.token}`),
    // The outbox is visible to administrators: never store a working link there.
    logText: body("[…]"),
    fromName: a.companyName,
    relatedType: "passwordReset",
  });
}

/** Always answers the same, at the same speed, so it can't be used to find out who has an account. */
export async function requestPasswordReset(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ email: zEmailReq }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const email = p.data.email.toLowerCase();
  const slug = String(fd.get("slug") || "");
  if (rateLimited(`reset:${clientIp(await headers())}`, 10, 3600_000)) return { ok: false, message: "auth.tooManyAttempts" };
  if (!rateLimited(`reset:${slug}:${email}`, 3, 3600_000)) {
    after(async () => {
      try {
        if (slug) {
          const a = await db.customerAccount.findFirst({ where: { email, active: true, company: { slug, isDemo: false } }, include: { company: true } });
          if (a) await sendResetEmail({ companyId: a.companyId, companyName: a.company.name, to: email, name: a.name, locale: a.locale, path: `/book/${encodeURIComponent(slug)}/reset`, token: createResetToken("CUSTOMER", a.id, a.passwordHash) });
        } else {
          const u = await db.user.findFirst({ where: { email, active: true, company: { isDemo: false } }, include: { company: true } });
          if (u) await sendResetEmail({ companyId: u.companyId, companyName: u.company.name, to: email, name: u.name, locale: u.locale, path: "/reset", token: createResetToken("STAFF", u.id, u.passwordHash) });
        }
      } catch (e) {
        console.error("password reset email", e instanceof Error ? e.message : e);
      }
    });
  }
  return { ok: true, message: "auth.resetSent" };
}

const resetSchema = z
  .object({ password: z.string().min(8, "validation.passwordLength").max(200), confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "validation.passwordMatch" });

export async function resetPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ip = clientIp(await headers());
  if (rateLimited(`reset-use:${ip}`, 20, 3600_000)) return { ok: false, message: "auth.tooManyAttempts" };
  const p = parseForm(resetSchema, Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const slug = String(fd.get("slug") || "");
  const kind: ResetKind = slug ? "CUSTOMER" : "STAFF";
  const token = readResetToken(String(fd.get("token") || ""));
  const invalid: ActionResult = { ok: false, message: "auth.resetInvalid" };
  if (!token || token.kind !== kind) return invalid;
  const passwordHash = await hashPassword(p.data.password);

  if (kind === "CUSTOMER") {
    const a = await db.customerAccount.findFirst({ where: { id: token.id, active: true, company: { slug } } });
    if (!a || !token.matches(a.passwordHash)) return invalid;
    const res = await db.customerAccount.updateMany({ where: { id: a.id, passwordHash: a.passwordHash }, data: { passwordHash } });
    if (!res.count) return invalid;
    await db.customerSession.deleteMany({ where: { accountId: a.id } });
    // The real owner always gets back in: a reset lifts the sign-in lock (same keys as loginCustomer).
    for (const login of [a.email, a.phone]) {
      if (!login) continue;
      clearAttempts(`c:${a.companyId}:${login}`);
      clearAttempts(`c:${a.companyId}:${login}|${ip}`);
    }
    redirect(withToast(`/book/${encodeURIComponent(slug)}/login`, "settings.passwordChanged"));
  }
  const u = await db.user.findFirst({ where: { id: token.id, active: true } });
  if (!u || !token.matches(u.passwordHash)) return invalid;
  const res = await db.user.updateMany({ where: { id: u.id, passwordHash: u.passwordHash }, data: { passwordHash, mustChangePassword: false } });
  if (!res.count) return invalid;
  await db.session.deleteMany({ where: { userId: u.id } });
  // The real owner always gets back in: a reset lifts the sign-in lock (same keys as login).
  clearAttempts(u.email);
  clearAttempts(`${u.email}|${ip}`);
  redirect(withToast("/login", "settings.passwordChanged"));
}
