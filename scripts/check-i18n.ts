/**
 * Verifies that every translation key used in the code exists in every language file,
 * and that all language files have exactly the same keys as en.json.
 *   npx tsx scripts/check-i18n.ts          (exit code 1 on problems)
 *   npx tsx scripts/check-i18n.ts --used   (print the list of literal keys used in code)
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const MSG_DIR = path.join(ROOT, "src", "messages");

// Keys built dynamically in code (template strings): listed here so they are checked too.
const DYNAMIC: string[] = [
  ...["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "SKIPPED"].flatMap((s) => [`status.appointment.${s}`, `appointments.statusChanged.${s}`]),
  ...["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED"].map((s) => `status.invoice.${s}`),
  ...["DRAFT", "SENT", "APPROVED", "REJECTED", "CONVERTED", "EXPIRED"].map((s) => `status.quote.${s}`),
  ...["DRAFT", "SENT", "APPROVED", "REJECTED"].map((s) => `quotes.status.${s}`),
  ...["PENDING", "APPROVED", "DECLINED"].map((s) => `status.booking.${s}`),
  ...["ONE_TIME", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"].map((s) => `frequency.${s}`),
  ...["THIS", "FUTURE", "ALL"].flatMap((s) => [`appointments.scope.${s}`, `appointments.scopeHint.${s}`]),
  ...["DAY", "WEEK", "MONTH"].map((s) => `appointments.units.${s}`),
  ...["day", "week", "month"].map((s) => `schedule.${s}`),
  ...["CASH", "CHECK", "CARD", "BANK_TRANSFER", "ZELLE", "VENMO", "OTHER"].map((s) => `payments.methods.${s}`),
  ...["ALL_PURPOSE", "DISINFECTANT", "GLASS", "FLOOR", "MICROFIBER", "PAPER_TOWELS", "MOPS", "GLOVES", "TRASH_BAGS", "SPONGES", "BRUSHES", "VACUUM", "OTHER"].map((s) => `supplies.categories.${s}`),
  ...["fl_oz", "gal", "qt", "l", "ml", "oz", "lb", "g", "kg", "count", "rolls", "sheets", "pack"].map((s) => `supplies.units.${s}`),
  ...["count", "rolls", "sheets", "pack"].map((s) => `supplies.unitsPlural.${s}`),
  ...["IN_STOCK", "OUT_OF_STOCK", "UNKNOWN"].map((s) => `supplies.availability.${s}`),
  ...["US", "CA", "MX", "BR", "PT", "ES", "GB"].map((s) => `countries.${s}`),
  ...["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((s) => `weekdays.${s}`),
  ...["business", "pricing", "scheduling", "team", "language", "account", "data"].map((s) => `settings.tabs.${s}`),
  ...["customers", "appointments", "invoices", "payments"].map((s) => `settings.exportCsv.${s}`),
  ...["SENT", "NOT_CONFIGURED", "FAILED"].map((s) => `email.status.${s}`),
  ...["SERVICE", "ADDON", "CUSTOM"].map((s) => `quotes.kind.${s}`),
  ...["invoice", "quote", "bookingReceived", "bookingConfirmed", "bookingDeclined", "ownerNewBooking"].flatMap((k) => [`emailTemplates.${k}.subject`, `emailTemplates.${k}.body`]),
  ...["OWNER", "MANAGER", "SUPERVISOR", "EMPLOYEE"].flatMap((r) => [`roles.${r}`, `team.accessSummary.${r}`]),
  ...["BEFORE", "AFTER", "ISSUE"].map((k) => `jobs.kind.${k}`),
  ...["OVERRIDE", "PER_JOB", "PERCENT", "TIMED", "SCHEDULED"].map((k) => `jobs.basis.${k}`),
  ...["HOURLY", "PER_JOB", "PERCENT"].map((k) => `team.payTypes.${k}`),
  ...["DRAFT", "APPROVED", "PUBLISHED"].flatMap((s) => [`payroll.statuses.${s}`, `payroll.status.${s}`, `payroll.statusHint.${s}`]),
  ...["jobs", "pay", "messages", "account", "training"].map((k) => `work.nav.${k}`),
  ...["ASSIGNED", "IN_PROGRESS", "COMPLETED", "OVERDUE"].map((s) => `training.statuses.${s}`),
  ...["ONBOARDING", "MANUAL", "UPDATE"].map((s) => `training.sources.${s}`),
  ...["TEXT", "LINK", "FILE"].map((s) => `training.itemTypes.${s}`),
  ...["trainingAssigned", "trainingUpdated", "onboardingAssigned"].flatMap((k) => [`notif.worker.${k}.title`, `notif.worker.${k}.body`]),
  ...["trainingCompleted"].flatMap((k) => [`notif.admin.${k}.title`, `notif.admin.${k}.body`]),
  "nav.supplies",
  ...["unknownSupervisor", "unknownJob", "duplicate", "overlap", "missing", "lockedMoved"].map((k) => `routes.problem.${k}`),
  ...["declined", "incomplete", "invalid", "authFailed", "rateLimited", "unreachable", "failed"].map((k) => `routes.ai.${k}`),
  // ---- Phase 3: customer portal ----
  ...["NEW", "UNDER_REVIEW", "INFO_REQUIRED", "PRELIM_SENT", "APPROVED", "SENT", "ACCEPTED", "REJECTED", "DECLINED", "EXPIRED"].flatMap((s) => [`portal.requestStatus.${s}`, `portal.requestStatusHelp.${s}`, `requests.status.${s}`]),
  ...["KITCHEN", "LIVING", "DINING", "BEDROOMS", "BATHROOMS", "HALLWAYS", "STAIRS", "LAUNDRY", "OFFICE", "OTHER"].map((s) => `portal.areas.${s}`),
  ...["STANDARD", "DEEP", "MOVE_IN", "MOVE_OUT", "OTHER"].flatMap((s) => [`portal.cleaningTypes.${s}`, `portal.cleaningTypeHints.${s}`, `estimate.item.type.${s}`]),
  ...["HOUSE", "APARTMENT", "CONDO", "TOWNHOUSE", "OTHER"].map((s) => `portal.propertyTypes.${s}`),
  ...["ONE_TIME", "WEEKLY", "BIWEEKLY", "TRIWEEKLY", "MONTHLY", "CUSTOM"].map((s) => `portal.frequencies.${s}`),
  ...["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "SKIPPED"].map((s) => `portal.visitStatus.${s}`),
  ...["contact", "property", "cleaning", "frequency", "photos", "notes", "review"].map((s) => `portal.quote.steps.${s}`),
  ...["submitted", "review", "quote", "decision"].map((s) => `portal.quote.timeline.${s}`),
  ...["RESCHEDULE", "CANCEL"].flatMap((s) => [`portal.schedule.request.${s}`, `cadmin.schedule.kind.${s}`]),
  ...["PENDING", "DONE", "DECLINED"].map((s) => `portal.schedule.requestStatus.${s}`),
  ...["ZELLE", "CARD", "APPLE_PAY", "IN_APP", "OTHER"].map((s) => `portal.payments.methods.${s}`),
  ...["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED"].map((s) => `portal.payments.invoiceStatus.${s}`),
  ...["entry", "keys", "lockbox", "gateCode", "alarm", "parking", "pets", "attention", "products", "other"].flatMap((s) => [`portal.access.fields.${s}`, `portal.access.placeholders.${s}`]),
  ...["LIGHT", "NORMAL", "HEAVY", "VERY_HEAVY"].flatMap((s) => [`requests.condition.${s}`, `estimate.item.condition.${s}`]),
  ...["APPLIED", "KEPT"].map((s) => `cadmin.address.status.${s}`),
  ...["viewed", "updated"].map((s) => `cadmin.access.actions.${s}`),
  ...["quotes", "payments"].map((s) => `pset.tabs.${s}`),
  ...["newRequests", "replies", "toSchedule", "scheduleRequests", "addressChanges", "payments", "accounts", "messages"].map((s) => `dashboard.attention.${s}`),
  ...[
    "newRequest", "requestReply", "quoteAccepted", "quoteDeclined", "cancelRequest", "rescheduleRequest", "addressChanged", "addressAdded",
    "customerMessage", "customerMessageNew", "homeAccessUpdated", "paymentSubmitted", "accountLinkPending", "newCustomer", "estimateReady",
  ].flatMap((k) => [`notif.admin.${k}.title`, `notif.admin.${k}.body`]),
  ...[
    "requestReceived", "followUp", "prelimEstimate", "infoRequired", "requestMessage", "requestDeclined", "quoteReady", "quoteAccepted", "quoteDeclined",
    "appointmentConfirmed", "appointmentConfirmedRecurring", "appointmentRescheduled", "appointmentCancelled", "supervisorReplied", "invoiceIssued",
    "paymentConfirmed", "paymentNotReceived", "profileUpdated", "addressChanged", "addressApplied", "addressKept", "accountVerified",
    "scheduleRequestDone", "scheduleRequestDeclined",
  ].flatMap((k) => [`notif.customer.${k}.title`, `notif.customer.${k}.body`]),
  "nav.team",
  "nav.messages",
  "dashboard.goodMorning",
  "dashboard.goodAfternoon",
  "dashboard.goodEvening",
];

function walk(dir: string, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

function flatten(obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v as Record<string, unknown>, key, out);
    else out[key] = String(v);
  }
  return out;
}

const used = new Set<string>(DYNAMIC);
const re = /(?:\bt|ctx\.t)\(\s*"([a-zA-Z0-9_.]+)"/g;
const reMsg = /"((?:validation|auth|common|email|appointments|customers|properties|quotes|invoices|bookings|supplies|settings|onboarding|demo|team|payroll|jobs|messages|work|routes|portal|requests|qdoc|estimate|notif|pset|cadmin|convo|dashboard|training)\.[a-zA-Z0-9_.]+)"/g;
for (const f of walk(path.join(ROOT, "src"))) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(re)) used.add(m[1]);
  // message keys returned from server actions / zod schemas / loaders: every .ts module (server
  // actions, data access, domain logic in src/features and src/lib, API route.ts files) plus src/lib
  if (f.endsWith(".ts") || f.includes(`${path.sep}lib${path.sep}`)) for (const m of src.matchAll(reMsg)) used.add(m[1]);
}
// keys passed as redirect toasts: withToast(path, "key") or ?toast=key
for (const f of walk(path.join(ROOT, "src"))) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/toast=([a-zA-Z0-9_.]+)/g)) used.add(m[1]);
}

if (process.argv.includes("--used")) {
  console.log([...used].sort().join("\n"));
  process.exit(0);
}

// Each language = src/messages/<lang>.json deep-merged with every src/messages/<folder>/<lang>.json.
const files = fs.readdirSync(MSG_DIR).filter((f) => f.endsWith(".json"));
const folders = fs.readdirSync(MSG_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const dicts = Object.fromEntries(
  files.map((f) => {
    const merged: Record<string, string> = flatten(JSON.parse(fs.readFileSync(path.join(MSG_DIR, f), "utf8")));
    for (const folder of folders) {
      const file = path.join(MSG_DIR, folder, f);
      if (!fs.existsSync(file)) continue;
      const extra = flatten(JSON.parse(fs.readFileSync(file, "utf8")));
      for (const k of Object.keys(extra)) if (k in merged) (console.log(`DUPLICATE ${f}: ${k} (also in ${folder}/)`), (process.exitCode = 1));
      Object.assign(merged, extra);
    }
    return [f, merged];
  }),
);
let problems = 0;
const en = dicts["en.json"];
for (const k of [...used].sort()) {
  for (const f of files) {
    if (!(k in dicts[f])) {
      console.log(`MISSING ${f}: ${k}`);
      problems++;
    }
  }
}
for (const f of files) {
  if (f === "en.json") continue;
  for (const k of Object.keys(en)) if (!(k in dicts[f])) (console.log(`MISSING ${f}: ${k} (in en.json)`), problems++);
  for (const k of Object.keys(dicts[f])) if (!(k in en)) (console.log(`EXTRA ${f}: ${k}`), problems++);
  // placeholders must match
  for (const k of Object.keys(en)) {
    const a = (en[k].match(/\{\w+\}/g) ?? []).sort().join();
    const b = ((dicts[f][k] ?? "").match(/\{\w+\}/g) ?? []).sort().join();
    if (dicts[f][k] !== undefined && a !== b) (console.log(`PLACEHOLDERS ${f}: ${k} (${a} vs ${b})`), problems++);
  }
}
console.log(problems ? `\n${problems} problem(s)` : `OK —${used.size} keys used, ${Object.keys(en).length} keys per language, ${files.length} languages`);
process.exit(problems || process.exitCode ? 1 : 0);

