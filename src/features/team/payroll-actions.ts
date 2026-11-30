"use server";

// Company payroll — ADMIN group only (Owner and Manager alike).
// Flow: generate DRAFT statements from completed jobs → adjust → APPROVE → PUBLISH (worker can see it).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { jobPay, workedMinutes } from "@/features/team/payroll";
import { parseMoneyToCents } from "@/lib/format";
import { fail, parseForm, zDate, zOpt, zReq, type ActionResult } from "@/lib/validation";
import { withToast } from "@/lib/action-helpers";

async function recompute(statementId: string) {
  const lines = await db.payrollLine.findMany({ where: { statementId } });
  await db.payrollStatement.update({
    where: { id: statementId },
    data: { totalCents: lines.reduce((s, l) => s + l.amountCents, 0), minutes: lines.reduce((s, l) => s + l.minutes, 0) },
  });
}

/** Builds draft statements for every worker with completed, not-yet-paid jobs in the period. */
export async function generatePayroll(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const p = parseForm(z.object({ periodStart: zDate, periodEnd: zDate }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const { periodStart, periodEnd } = p.data;
  if (periodEnd < periodStart) return fail({ periodEnd: "validation.endBeforeStart" });

  const jobs = await db.appointment.findMany({
    where: { companyId: ctx.companyId, status: "COMPLETED", date: { gte: periodStart, lte: periodEnd } },
    select: {
      id: true,
      date: true,
      priceCents: true,
      durationMin: true,
      serviceType: { select: { name: true } },
      timeEntries: { select: { startedAt: true, endedAt: true } },
      cleaners: { select: { cleanerId: true, payOverrideCents: true, cleaner: true } },
      payrollLines: { select: { cleanerId: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  const byWorker = new Map<string, { date: string; description: string; minutes: number; amountCents: number; appointmentId: string }[]>();
  for (const j of jobs) {
    const paid = new Set(j.payrollLines.map((l) => l.cleanerId));
    const minutes = workedMinutes(j.timeEntries);
    for (const c of j.cleaners) {
      if (paid.has(c.cleanerId)) continue; // never pay the same job twice
      const pay = jobPay(c.cleaner, j, minutes || null, c.payOverrideCents);
      const list = byWorker.get(c.cleanerId) ?? [];
      list.push({ appointmentId: j.id, date: j.date, minutes: pay.minutes, amountCents: pay.cents, description: j.serviceType?.name ?? ctx.t("invoices.cleaningService") });
      byWorker.set(c.cleanerId, list);
    }
  }
  if (!byWorker.size) return { ok: false, message: "payroll.nothingToPay", tone: "info" };
  // All statements or none: if one fails (e.g. the [cleanerId, appointmentId] key catches a job that a
  // simultaneous run already paid), no partial payroll is left behind.
  await db.$transaction(async (tx) => {
    for (const [cleanerId, lines] of byWorker) {
      await tx.payrollStatement.create({
        data: {
          companyId: ctx.companyId,
          cleanerId,
          periodStart,
          periodEnd,
          totalCents: lines.reduce((s, l) => s + l.amountCents, 0),
          minutes: lines.reduce((s, l) => s + l.minutes, 0),
          lines: { create: lines.map((l, i) => ({ ...l, cleanerId, sortOrder: i })) },
        },
      });
    }
  });
  revalidatePath("/team/payroll");
  return { ok: true, message: "payroll.generated", messageVars: { count: byWorker.size } };
}

async function draftStatement(id: string) {
  const ctx = await requireCtx();
  const s = await db.payrollStatement.findFirst({ where: { id, companyId: ctx.companyId } });
  return { ctx, s, editable: s?.status === "DRAFT" };
}

/** A payroll line of this company (guard first, then a company-scoped lookup). */
async function ownLine(id: string) {
  const ctx = await requireCtx();
  return db.payrollLine.findFirst({ where: { id, statement: { companyId: ctx.companyId } } });
}

export async function updatePayrollLine(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const line = await ownLine(String(fd.get("id") || ""));
  if (!line) return { ok: false, message: "common.notFound" };
  const { s, editable } = await draftStatement(line.statementId);
  if (!s) return { ok: false, message: "common.notFound" };
  if (!editable) return { ok: false, message: "payroll.locked" };
  const cents = parseMoneyToCents(fd.get("amount"));
  if (cents == null) return { ok: false, errors: { amount: "validation.money" }, message: "validation.money" };
  await db.payrollLine.update({ where: { id: line.id }, data: { amountCents: cents } });
  await recompute(s.id);
  revalidatePath(`/team/payroll/${s.id}`);
  return { ok: true, message: "payroll.saved" };
}

const adjustmentSchema = z.object({ description: zReq(200), date: zDate });

/** Bonus (positive) or deduction (negative) on a draft statement. */
export async function addAdjustment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { s, editable } = await draftStatement(String(fd.get("statementId") || ""));
  if (!s) return { ok: false, message: "common.notFound" };
  if (!editable) return { ok: false, message: "payroll.locked" };
  const p = parseForm(adjustmentSchema, Object.fromEntries(fd));
  const raw = String(fd.get("amount") || "").trim();
  const negative = raw.startsWith("-");
  const cents = parseMoneyToCents(raw.replace(/^-/, ""));
  const errors = { ...(p.success ? {} : p.errors), ...(cents == null ? { amount: "validation.money" } : {}) };
  if (!p.success || cents == null) return fail(errors);
  const max = await db.payrollLine.aggregate({ where: { statementId: s.id }, _max: { sortOrder: true } });
  await db.payrollLine.create({
    data: { statementId: s.id, cleanerId: s.cleanerId, date: p.data.date, description: p.data.description, amountCents: negative ? -cents : cents, sortOrder: (max._max.sortOrder ?? 0) + 1 },
  });
  await recompute(s.id);
  revalidatePath(`/team/payroll/${s.id}`);
  return { ok: true, message: "payroll.saved" };
}

export async function deletePayrollLine(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const line = await ownLine(String(fd.get("id") || ""));
  if (!line) return { ok: false, message: "common.notFound" };
  const { s, editable } = await draftStatement(line.statementId);
  if (!s) return { ok: false, message: "common.notFound" };
  if (!editable) return { ok: false, message: "payroll.locked" };
  await db.payrollLine.delete({ where: { id: line.id } });
  await recompute(s.id);
  revalidatePath(`/team/payroll/${s.id}`);
  return { ok: true, message: "payroll.lineRemoved" };
}

export async function saveStatementNotes(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { s } = await draftStatement(String(fd.get("id") || ""));
  if (!s) return { ok: false, message: "common.notFound" };
  if (s.status === "PUBLISHED") return { ok: false, message: "payroll.locked" };
  const p = parseForm(z.object({ notes: zOpt(2000) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  await db.payrollStatement.update({ where: { id: s.id }, data: { notes: p.data.notes ?? null } });
  revalidatePath(`/team/payroll/${s.id}`);
  return { ok: true, message: "payroll.saved" };
}

const TRANSITIONS: Record<string, string[]> = { DRAFT: ["APPROVED"], APPROVED: ["DRAFT", "PUBLISHED"], PUBLISHED: [] };

export async function setStatementStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { ctx, s } = await draftStatement(String(fd.get("id") || ""));
  if (!s) return { ok: false, message: "common.notFound" };
  const status = String(fd.get("status") || "");
  if (!TRANSITIONS[s.status]?.includes(status)) return { ok: false, message: "payroll.badTransition" };
  await db.payrollStatement.update({
    where: { id: s.id },
    data: {
      status,
      ...(status === "APPROVED" ? { approvedAt: new Date(), approvedBy: ctx.user.name } : {}),
      ...(status === "DRAFT" ? { approvedAt: null, approvedBy: null } : {}),
      ...(status === "PUBLISHED" ? { publishedAt: new Date() } : {}),
    },
  });
  revalidatePath(`/team/payroll/${s.id}`);
  revalidatePath("/team/payroll");
  return { ok: true, message: `payroll.status.${status}` };
}

export async function deleteStatement(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const { s, editable } = await draftStatement(String(fd.get("id") || ""));
  if (!s) return { ok: false, message: "common.notFound" };
  if (!editable) return { ok: false, message: "payroll.locked" };
  await db.payrollStatement.delete({ where: { id: s.id } });
  redirect(withToast("/team/payroll", "payroll.deleted"));
}
