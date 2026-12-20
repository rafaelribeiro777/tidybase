/** Public base URL without a trailing slash (links in emails, booking links). Render provides its own. */
export function appUrl() {
  return (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");
}

/** The shared demo workspace is for development; a live site must opt in with DEMO_ENABLED=true. */
export function demoEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.DEMO_ENABLED === "true";
}

/** Settings a live server can't run safely without. Returns the problems (never the values). */
export function productionProblems() {
  const problems: string[] = [];
  if (!/^postgres(ql)?:\/\//.test(process.env.DATABASE_URL ?? "")) problems.push("DATABASE_URL must be a PostgreSQL connection string");
  if (!/^https:\/\//.test(appUrl())) problems.push("APP_URL must be the site's public https:// address");
  const key = process.env.DATA_ENCRYPTION_KEY?.trim() ?? "";
  const bytes = /^[0-9a-f]{64}$/i.test(key) ? 32 : Buffer.from(key, "base64").length;
  if (bytes !== 32) problems.push("DATA_ENCRYPTION_KEY must be 32 bytes (base64 or 64 hex characters)");
  if (!process.env.UPLOAD_DIR) problems.push("UPLOAD_DIR must point to permanent storage");
  // Warnings only: the server still starts (these must never take a running site down on deploy).
  for (const w of productionWarnings()) console.warn(`[tidybase] WARNING: ${w}`);
  return problems;
}

/** Risky live settings that don't stop the server; productionProblems() logs them at startup. */
export function productionWarnings() {
  const warnings: string[] = [];
  if (!process.env.CLIENT_IP_HEADER) {
    warnings.push(
      "CLIENT_IP_HEADER is not set: sign-in and sign-up limits use a header visitors can forge, or one shared key for everyone. Set it to the header your host sets to the visitor's IP (Render: cf-connecting-ip).",
    );
  }
  if (process.env.DEMO_ENABLED === "true") warnings.push("DEMO_ENABLED=true: the shared demo workspace is open to anyone on this site.");
  return warnings;
}
