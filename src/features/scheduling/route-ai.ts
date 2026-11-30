// AI route assistant (optional). When ANTHROPIC_API_KEY is set, Claude reviews the built-in
// optimizer's plan for the day and may propose a better one, with a short explanation for the
// owner/manager. The server always re-validates the AI's plan (no double-booking, every job
// accounted for, in-progress/finished jobs untouched) before showing it; otherwise the
// optimizer's plan is used.
//
// Privacy: only job times, service addresses/coordinates and supervisor first names are sent —
// never customer names, phone numbers, emails, prices or notes.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { summarizeRoute, travel, validatePlan, type RoutePlan, type RouteJob } from "@/features/scheduling/routing";
import { minutesToTime } from "@/lib/dates";

export const ROUTE_AI_MODEL = "claude-opus-5-5";

export function routeAiAvailable() {
  // Explicit opt-in: addresses are only sent to Anthropic once an API key is configured.
  return !!process.env.ANTHROPIC_API_KEY;
}

const SuggestionSchema = z.object({
  routes: z.array(
    z.object({
      supervisor_id: z.string(),
      job_ids: z.array(z.string()),
      note: z.string(),
    }),
  ),
  unassigned_job_ids: z.array(z.string()),
  summary: z.string(),
});

const SYSTEM = `You plan daily driving routes for a residential cleaning company.
Each supervisor leads a crew and drives from job to job. Appointment start times are fixed and must not change, so a supervisor visits their jobs in time order. Your job is to decide which supervisor takes each job.

Hard rules (a plan that breaks one is rejected):
- A supervisor can never have two jobs whose times overlap.
- Every job appears exactly once: on one supervisor's route or in unassigned_job_ids.
- Jobs marked locked (already in progress or finished) stay with their current supervisor, or stay unassigned if they have none.
- Use only the supervisor ids and job ids you are given.

Goals, in order: leave enough driving time between consecutive stops; minimize total driving; keep each supervisor in a compact area; balance the number of jobs fairly. Leave a job unassigned only if no supervisor can take it without an overlap.

You get an optimizer's plan and estimated driving minutes between jobs. Improve the plan if you can; if it is already good, return it unchanged. Write the summary (2-3 sentences) and each route note (one short sentence about the area and timing) for a business owner, in plain language, in the language requested.`;

export type AiRouteResult =
  | { ok: true; plan: RoutePlan; summary: string; notes: Record<string, string> }
  | { ok: false; reason: string };

export async function reviewRoutesWithClaude(input: {
  date: string;
  locale: string;
  jobs: (RouteJob & { address: string })[];
  supervisors: { id: string; name: string }[];
  optimizerPlan: RoutePlan;
}): Promise<AiRouteResult> {
  const byId = new Map(input.jobs.map((j) => [j.id, j]));
  const jobsForModel = input.jobs.map((j) => ({
    id: j.id,
    start: minutesToTime(j.start),
    end: minutesToTime(j.end),
    address: j.address,
    lat: j.lat,
    lng: j.lng,
    locked: j.locked,
    current_supervisor_id: j.currentSupervisorId,
  }));
  // Driving estimates between every pair of jobs (minutes; "rough" = no map coordinates).
  const travelTable: string[] = [];
  for (const a of input.jobs) {
    for (const b of input.jobs) {
      if (a.id === b.id) continue;
      const t = travel(a, b);
      travelTable.push(`${a.id} -> ${b.id}: ${t.minutes} min${t.rough ? " (rough)" : ""}`);
    }
  }
  const optimizer = input.optimizerPlan.routes.map((r) => {
    const s = summarizeRoute(r.supervisorId, r.jobIds, byId);
    return { supervisor_id: r.supervisorId, job_ids: s.jobIds, driving_minutes: s.travelMinutes, tight_legs: s.shortLegs };
  });
  const language = LOCALE_NAMES[toLocale(input.locale)];
  const userContent = [
    `Day: ${input.date}. Write the summary and notes in ${language}.`,
    `Supervisors: ${JSON.stringify(input.supervisors)}`,
    `Jobs: ${JSON.stringify(jobsForModel)}`,
    `Optimizer plan: ${JSON.stringify({ routes: optimizer, unassigned_job_ids: input.optimizerPlan.unassigned })}`,
    `Estimated driving times:\n${travelTable.join("\n")}`,
  ].join("\n\n");

  const client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
  try {
    const response = await client.beta.messages.parse({
      model: ROUTE_AI_MODEL,
      max_tokens: 16000,
      // Server-side fallback: if the request is declined, the API retries it on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(SuggestionSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: userContent }],
    });
    if (response.stop_reason === "refusal") return { ok: false, reason: "routes.ai.declined" };
    if (response.stop_reason === "max_tokens") return { ok: false, reason: "routes.ai.incomplete" };
    const out = response.parsed_output;
    if (!out) return { ok: false, reason: "routes.ai.invalid" };

    const plan: RoutePlan = {
      routes: input.supervisors.map((s) => ({
        supervisorId: s.id,
        jobIds: out.routes.filter((r) => r.supervisor_id === s.id).flatMap((r) => r.job_ids),
      })),
      unassigned: out.unassigned_job_ids,
    };
    // Reject anything that breaks a hard rule (unknown ids, duplicates, overlaps, moved locked jobs…).
    const unknownRoute = out.routes.some((r) => !input.supervisors.some((s) => s.id === r.supervisor_id));
    if (unknownRoute || validatePlan(plan, input.jobs, input.supervisors.map((s) => s.id)).length) {
      return { ok: false, reason: "routes.ai.invalid" };
    }
    plan.routes = plan.routes.map((r) => ({ supervisorId: r.supervisorId, jobIds: summarizeRoute(r.supervisorId, r.jobIds, byId).jobIds }));
    const notes = Object.fromEntries(out.routes.filter((r) => r.note.trim()).map((r) => [r.supervisor_id, r.note.trim().slice(0, 400)]));
    return { ok: true, plan, summary: out.summary.trim().slice(0, 1200), notes };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: "routes.ai.authFailed" };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, reason: "routes.ai.rateLimited" };
    if (error instanceof Anthropic.APIConnectionError) return { ok: false, reason: "routes.ai.unreachable" };
    if (error instanceof Anthropic.APIError) return { ok: false, reason: "routes.ai.failed" };
    throw error;
  }
}
