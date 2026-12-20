import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "./auth";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES, toLocale, isLocale, type Locale } from "./i18n/config";
import { createTranslator } from "./i18n/translate";
import { makeFormatters } from "./format";
import { todayIn } from "./dates";
import { groupOf, homePath, isAdminRole, scopeOf, type Permission } from "./permissions";

/** Any signed-in member (any role): user, company (tenant), role group, translator, formatters. */
export const getMember = cache(async () => {
  const user = await getSessionUser();
  if (!user) return null;
  const company = user.company;
  const locale = toLocale(user.locale);
  return {
    user,
    company,
    companyId: company.id,
    role: user.role,
    group: groupOf(user.role),
    isAdmin: isAdminRole(user.role),
    cleanerId: user.cleanerId,
    locale,
    t: createTranslator(locale),
    fmt: makeFormatters(locale, company.currency, company.timezone),
    today: todayIn(company.timezone),
  };
});

export type Member = NonNullable<Awaited<ReturnType<typeof getMember>>>;

/**
 * A signed-in member who may use the app now: null while they must still choose a new password
 * (like requireMember). For API routes; layouts and `/` keep getMember so they can send people to /password.
 */
export const getActiveMember = cache(async () => {
  const m = await getMember();
  return m && !m.user.mustChangePassword ? m : null;
});

/**
 * Administrator context (OWNER or MANAGER — the same ADMIN group) for API routes.
 * Returns null for Supervisors/Employees and for anyone who must still change their password.
 */
export const getCtx = cache(async () => {
  const m = await getActiveMember();
  return m && m.isAdmin ? m : null;
});

export type Ctx = Member;

/**
 * Guard for every administrative page and server action. Supervisors and Employees are
 * redirected to their own portal; signed-out visitors to the login page.
 */
export async function requireCtx(): Promise<Ctx> {
  const m = await getMember();
  if (!m) redirect("/login");
  if (m.user.mustChangePassword) redirect("/password");
  if (!m.isAdmin) redirect(homePath(m.role));
  return m;
}

/** Guard for pages any signed-in member may open (e.g. password change). */
export async function requireMember(opts: { allowPasswordChange?: boolean } = {}): Promise<Member> {
  const m = await getMember();
  if (!m) redirect("/login");
  if (m.user.mustChangePassword && !opts.allowPasswordChange) redirect("/password");
  return m;
}

/** Guard for the Supervisor/Employee portal. Requires a linked worker profile. */
export async function requireWorker(): Promise<Member & { cleanerId: string }> {
  const m = await requireMember();
  if (m.isAdmin) redirect("/dashboard");
  if (!m.cleanerId) redirect("/login?toast=auth.noWorkerProfile&tone=error");
  return m as Member & { cleanerId: string };
}

/** Throws (instead of redirecting) — for server actions that must refuse unauthorized calls. */
export function assertPermission(m: Member, permission: Permission) {
  if (scopeOf(m.role, permission) === false) throw new Error("FORBIDDEN");
}

/** Locale for public (signed-out) pages: explicit cookie, then browser language. */
export async function getPublicLocale(): Promise<Locale> {
  const jar = await cookies();
  const c = jar.get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if ((LOCALES as readonly string[]).includes(code)) return code as Locale;
  }
  return DEFAULT_LOCALE;
}

export { DEFAULT_LOCALE };
