// Shared daily cap on Claude calls per company. Every tenant uses the one platform ANTHROPIC_API_KEY,
// so one company (or one abusive customer account) must not be able to spend without limit.
// In memory, per process (reset on restart), like the other limits in rate-limit.ts.
import { rateLimited } from "@/lib/rate-limit";

export const AI_CALLS_PER_COMPANY_PER_DAY = 300;

/** Counts one Claude call for the company; true when today's budget is used up (then skip the call). */
export function aiBudgetExceeded(companyId: string) {
  return rateLimited(`ai:${companyId}`, AI_CALLS_PER_COMPANY_PER_DAY, 24 * 3600_000);
}
