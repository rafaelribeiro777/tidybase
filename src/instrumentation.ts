/** Runs once when the server starts: a misconfigured live server refuses to start. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { productionProblems } = await import("@/lib/env");
  const problems = productionProblems();
  if (problems.length) throw new Error(`Invalid production settings:\n- ${problems.join("\n- ")}`);
}
