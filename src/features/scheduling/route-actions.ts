"use server";

// Route planning — ADMIN group only (Owner and Manager). requireCtx() rejects everyone else.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { isDate } from "@/lib/dates";
import { optimizeRoutes, summarizeRoute, validatePlan, type RoutePlan } from "@/features/scheduling/routing";
import type { ActionResult } from "@/lib/validation";
import { aiBudgetExceeded } from "@/lib/ai-budget";
import { rateLimited } from "@/lib/rate-limit";
import { loadRouteDay } from "./route-day";
import { reviewRoutesWithClaude, routeAiAvailable } from "./route-ai";

export type RouteSuggestion = {
  source: "ai" | "optimizer";
  plan: RoutePlan;
  summary: string | null;
  notes: Record<string, string>;
  aiProblem: string | null; // i18n key when the AI was configured but its suggestion wasn't used
};

/** Suggests the best routes for a day: built-in optimizer, refined by Claude when configured. */
export async function suggestRoutes(date: string): Promise<{ ok: true; suggestion: RouteSuggestion } | { ok: false; message: string }> {
  const ctx = await requireCtx();
  if (!isDate(date)) return { ok: false, message: "validation.date" };
  // Per-user limit (each suggestion can geocode addresses and call Claude).
  if (rateLimited(`ai-action:${ctx.user.id}`, 30, 3600_000)) return { ok: false, message: "bookings.tooMany" };
  const { jobs, supervisors } = await loadRouteDay(ctx, date, { geocodeMissing: true });
  if (!supervisors.length) return { ok: false, message: "routes.noSupervisors" };
  if (!jobs.length) return { ok: false, message: "routes.noJobs" };
  const optimizerPlan = optimizeRoutes(jobs, supervisors.map((s) => s.id));

  if (!routeAiAvailable()) {
    return { ok: true, suggestion: { source: "optimizer", plan: optimizerPlan, summary: null, notes: {}, aiProblem: null } };
  }
  // The company's daily AI budget used up: the built-in optimizer's plan, with the reason shown.
  if (aiBudgetExceeded(ctx.companyId)) {
    return { ok: true, suggestion: { source: "optimizer", plan: optimizerPlan, summary: null, notes: {}, aiProblem: "routes.ai.rateLimited" } };
  }
  const ai = await reviewRoutesWithClaude({
    date,
    locale: ctx.locale,
    jobs,
    supervisors: supervisors.map((s) => ({ id: s.id, name: s.name.split(" ")[0] })),
    optimizerPlan,
  });
  if (ai.ok) return { ok: true, suggestion: { source: "ai", plan: ai.plan, summary: ai.summary, notes: ai.notes, aiProblem: null } };
  return { ok: true, suggestion: { source: "optimizer", plan: optimizerPlan, summary: null, notes: {}, aiProblem: ai.reason } };
}

const planSchema = z.object({
  date: z.string().refine(isDate),
  routes: z.array(z.object({ supervisorId: z.string(), jobIds: z.array(z.string()) })),
  unassigned: z.array(z.string()),
});

/** Saves the day's routes: sets each job's supervisor (crew lead) and stop number. Employees on jobs are kept. */
export async function saveRoutes(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  let parsed: z.infer<typeof planSchema>;
  try {
    parsed = planSchema.parse(JSON.parse(String(fd.get("plan") || "{}")));
  } catch {
    return { ok: false, message: "validation.invalid" };
  }
  const { jobs, supervisors } = await loadRouteDay(ctx, parsed.date);
  const supervisorIds = supervisors.map((s) => s.id);
  const plan: RoutePlan = { routes: parsed.routes, unassigned: parsed.unassigned };
  const problems = validatePlan(plan, jobs, supervisorIds);
  if (problems.length) return { ok: false, message: problems[0] };

  const byId = new Map(jobs.map((j) => [j.id, j]));
  const target = new Map<string, { supervisorId: string | null; order: number | null }>();
  for (const r of plan.routes) {
    summarizeRoute(r.supervisorId, r.jobIds, byId).jobIds.forEach((id, i) => target.set(id, { supervisorId: r.supervisorId, order: i + 1 }));
  }
  for (const id of plan.unassigned) target.set(id, { supervisorId: null, order: null });

  await db.$transaction(async (tx) => {
    for (const job of jobs) {
      const t = target.get(job.id)!;
      if (job.locked) {
        await tx.appointment.update({ where: { id: job.id }, data: { routeOrder: t.order } });
        continue;
      }
      // Replace the crew lead only (exactly one supervisor per job); employees assigned to the job stay.
      const current = await tx.appointmentCleaner.findMany({ where: { appointmentId: job.id, cleanerId: { in: supervisorIds } }, select: { cleanerId: true } });
      const extra = current.filter((c) => c.cleanerId !== t.supervisorId).map((c) => c.cleanerId);
      const missing = !!t.supervisorId && !current.some((c) => c.cleanerId === t.supervisorId);
      const changed = extra.length > 0 || missing;
      if (extra.length) await tx.appointmentCleaner.deleteMany({ where: { appointmentId: job.id, cleanerId: { in: extra } } });
      if (missing) await tx.appointmentCleaner.create({ data: { appointmentId: job.id, cleanerId: t.supervisorId! } });
      const appt = await tx.appointment.update({ where: { id: job.id }, data: { routeOrder: t.order }, select: { seriesId: true } });
      // A changed crew on a recurring visit is a one-off change: later "entire series" edits won't undo it.
      if (changed && appt.seriesId) await tx.appointment.update({ where: { id: job.id }, data: { isException: true } });
    }
  });
  revalidatePath("/schedule/routes");
  revalidatePath("/schedule");
  revalidatePath("/work");
  return { ok: true, message: "routes.saved" };
}
