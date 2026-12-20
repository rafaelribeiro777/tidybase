"use server";

// Team & user-permission management. Allowed for the ADMIN group only (Owner AND Manager — the
// same permission set; requireCtx() admits both and nobody else).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { hashPassword } from "@/lib/auth";
import { ASSIGNABLE_ROLES, isAdminRole } from "@/lib/permissions";
import { PAY_TYPES } from "@/features/team/payroll";
import { fail, parseForm, zBool, zEmailOpt, zEmailReq, zFloatOpt, zMoneyOpt, zPhoneOpt, zReq, type ActionResult } from "@/lib/validation";
import { withToast } from "@/lib/action-helpers";
import { rateLimited } from "@/lib/rate-limit";
import { runOnboarding } from "@/features/training/assignments";

const memberSchema = z.object({
  name: zReq(100),
  phone: zPhoneOpt,
  email: zEmailOpt,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "validation.invalid").default("#A87E26"),
  position: z.enum(["SUPERVISOR", "EMPLOYEE"]),
  payType: z.enum(PAY_TYPES),
  hourlyCostCents: zMoneyOpt,
  perJobCents: zMoneyOpt,
  payPercent: zFloatOpt(0, 100),
  active: zBool,
});

export async function saveMember(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(memberSchema, { ...raw, hourlyCostCents: raw.hourlyRate, perJobCents: raw.perJob });
  if (!p.success) {
    const map: Record<string, string> = { hourlyCostCents: "hourlyRate", perJobCents: "perJob" };
    return fail(Object.fromEntries(Object.entries(p.errors).map(([k, v]) => [map[k] ?? k, v])));
  }
  const d = p.data;
  const data = {
    name: d.name,
    phone: d.phone ?? null,
    email: d.email ?? null,
    color: d.color,
    position: d.position,
    payType: d.payType,
    hourlyCostCents: d.hourlyCostCents ?? 0,
    perJobCents: d.perJobCents ?? 0,
    payPercent: d.payPercent ?? 0,
    active: id ? d.active : true,
  };
  if (id) {
    const existing = await db.cleaner.findFirst({ where: { id, companyId: ctx.companyId }, include: { user: true } });
    if (!existing) return { ok: false, message: "common.notFound" };
    await db.cleaner.update({ where: { id }, data });
    // Keep the login's access level in sync with the position (admins linked to a profile keep admin access).
    if (existing.user && !isAdminRole(existing.user.role) && existing.user.role !== d.position) {
      await db.user.update({ where: { id: existing.user.id }, data: { role: d.position } });
    }
    // Never disable the Owner's login or your own (an admin linked to a worker profile): the profile
    // still becomes inactive, but the login stays (manageableUser's rule).
    if (existing.user && !data.active && existing.user.role !== "OWNER" && existing.user.id !== ctx.user.id) {
      await db.user.update({ where: { id: existing.user.id }, data: { active: false } });
      await db.session.deleteMany({ where: { userId: existing.user.id } });
    }
    revalidatePath(`/team/${id}`);
    revalidatePath("/team");
    return { ok: true, message: "team.saved" };
  }
  const c = await db.cleaner.create({ data: { ...data, companyId: ctx.companyId } });
  // Optional automatic onboarding: does nothing unless the company turned it on.
  const assigned = await runOnboarding(ctx.companyId, c.id, ctx.user.name);
  redirect(withToast(`/team/${c.id}`, assigned ? "training.createdWithOnboarding" : "team.created"));
}

export async function deleteMember(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const c = await db.cleaner.findFirst({
    where: { id, companyId: ctx.companyId },
    include: { user: true, _count: { select: { appointments: true, payrollStatements: true, trainingAssignments: { where: { status: "COMPLETED" } } } } },
  });
  if (!c) return { ok: false, message: "common.notFound" };
  if (c.user?.role === "OWNER" || c.user?.id === ctx.user.id) return { ok: false, message: "team.cannotChangeSelfOrOwner" };
  // People with job, pay or completed-training history are deactivated, never deleted, so that history is kept.
  if (c._count.appointments + c._count.payrollStatements + c._count.trainingAssignments > 0) {
    await db.cleaner.update({ where: { id }, data: { active: false } });
    if (c.user) {
      await db.user.update({ where: { id: c.user.id }, data: { active: false } });
      await db.session.deleteMany({ where: { userId: c.user.id } });
    }
    redirect(withToast("/team", "team.deactivated"));
  }
  if (c.user) await db.user.delete({ where: { id: c.user.id } });
  await db.notification.deleteMany({ where: { companyId: ctx.companyId, cleanerId: id } });
  await db.cleaner.delete({ where: { id } });
  redirect(withToast("/team", "team.deleted"));
}

const tempPassword = z.string().min(8, "validation.passwordLength").max(200);

/** Creates a login for a team member. The member must choose a new password at first sign-in. */
export async function createLogin(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  if (ctx.company.isDemo) return { ok: false, message: "demo.readonlyAccount" };
  const p = parseForm(z.object({ cleanerId: z.string().min(1), email: zEmailReq, password: tempPassword }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const c = await db.cleaner.findFirst({ where: { id: p.data.cleanerId, companyId: ctx.companyId }, include: { user: true } });
  if (!c) return { ok: false, message: "common.notFound" };
  if (c.user) return { ok: false, message: "team.hasLogin" };
  const email = p.data.email.toLowerCase();
  // "Email taken" tells whether an address has a TidyBase login anywhere: limit how often it can be asked.
  if (rateLimited(`team-email:${ctx.companyId}`, 20, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  if (await db.user.findUnique({ where: { email } })) return fail({ email: "validation.emailTaken" });
  await db.user.create({
    data: {
      companyId: ctx.companyId,
      cleanerId: c.id,
      name: c.name,
      email,
      role: c.position === "SUPERVISOR" ? "SUPERVISOR" : "EMPLOYEE",
      passwordHash: await hashPassword(p.data.password),
      mustChangePassword: true,
      locale: ctx.company.defaultLocale,
    },
  });
  revalidatePath(`/team/${c.id}`);
  return { ok: true, message: "team.loginCreated" };
}

/** Adds a Manager: full administrative access, identical to the Owner. */
export async function createManager(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  if (ctx.company.isDemo) return { ok: false, message: "demo.readonlyAccount" };
  const p = parseForm(z.object({ name: zReq(100), email: zEmailReq, password: tempPassword }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const email = p.data.email.toLowerCase();
  // Same limit as createLogin (shared key): "email taken" must not become an unlimited lookup.
  if (rateLimited(`team-email:${ctx.companyId}`, 20, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  if (await db.user.findUnique({ where: { email } })) return fail({ email: "validation.emailTaken" });
  await db.user.create({
    data: {
      companyId: ctx.companyId,
      name: p.data.name,
      email,
      role: "MANAGER",
      passwordHash: await hashPassword(p.data.password),
      mustChangePassword: true,
      locale: ctx.company.defaultLocale,
    },
  });
  revalidatePath("/team");
  return { ok: true, message: "team.managerCreated" };
}

/**
 * Loads a user of this company that the current admin may manage (never the Owner, never yourself).
 * The shared demo workspace's logins can't be changed (roles, access, passwords).
 */
async function manageableUser(userId: string) {
  const ctx = await requireCtx();
  if (ctx.company.isDemo) return { ctx, user: null, error: "demo.readonlyAccount" };
  const user = await db.user.findFirst({ where: { id: userId, companyId: ctx.companyId } });
  if (!user) return { ctx, user: null, error: "common.notFound" };
  if (user.role === "OWNER" || user.id === ctx.user.id) return { ctx, user: null, error: "team.cannotChangeSelfOrOwner" };
  return { ctx, user, error: null };
}

export async function setUserRole(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const role = String(fd.get("role") || "");
  if (!(ASSIGNABLE_ROLES as readonly string[]).includes(role)) return { ok: false, message: "validation.invalid" };
  const { ctx, user, error } = await manageableUser(String(fd.get("userId") || ""));
  if (!user) return { ok: false, message: error! };
  let cleanerId = user.cleanerId;
  if (role === "SUPERVISOR" || role === "EMPLOYEE") {
    // Field roles always need a worker profile (for job assignment, pay and payroll).
    if (!cleanerId) {
      const c = await db.cleaner.create({ data: { companyId: ctx.companyId, name: user.name, email: user.email, position: role } });
      cleanerId = c.id;
      await runOnboarding(ctx.companyId, c.id, ctx.user.name);
    } else {
      await db.cleaner.update({ where: { id: cleanerId }, data: { position: role } });
    }
  }
  await db.user.update({ where: { id: user.id }, data: { role, cleanerId } });
  revalidatePath("/team");
  if (cleanerId) revalidatePath(`/team/${cleanerId}`);
  return { ok: true, message: "team.roleChanged" };
}

export async function setUserActive(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { user, error } = await manageableUser(String(fd.get("userId") || ""));
  if (!user) return { ok: false, message: error! };
  const active = fd.get("active") === "true";
  // Enabling a field login also reactivates its worker profile: an active login always has an active profile.
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { active } }),
    ...(active && user.cleanerId ? [db.cleaner.updateMany({ where: { id: user.cleanerId, companyId: user.companyId }, data: { active: true } })] : []),
  ]);
  if (!active) await db.session.deleteMany({ where: { userId: user.id } });
  revalidatePath("/team");
  if (user.cleanerId) revalidatePath(`/team/${user.cleanerId}`);
  return { ok: true, message: active ? "team.loginEnabled" : "team.loginDisabled" };
}

export async function resetUserPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { user, error } = await manageableUser(String(fd.get("userId") || ""));
  if (!user) return { ok: false, message: error! };
  const p = parseForm(z.object({ password: tempPassword }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(p.data.password), mustChangePassword: true } });
  await db.session.deleteMany({ where: { userId: user.id } });
  return { ok: true, message: "team.passwordReset" };
}
