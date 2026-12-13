# Shared infrastructure (`src/lib`)

Feature-agnostic building blocks used by every feature folder, route and API handler: the Prisma client, staff sessions, the per-request member context and guards, the permission table, field encryption, file storage, email, date and money helpers, form validation and i18n. Nothing here imports from `src/features` or `src/app`; keep it that way (feature logic belongs in `src/features/<feature>/`). Customer-portal sessions and guards are not here: they live in `src/features/portal/customer-auth.ts`.

## Files

| File | Kind | What it does |
|---|---|---|
| `db.ts` | server-only data access | `db`: the shared `PrismaClient`, cached on `globalThis` outside production so dev hot reloads reuse it. `containsText(q)`: case-insensitive text filter for both databases. |
| `env.ts` | server-only logic | `appUrl()` (`APP_URL`, else Render's address), `demoEnabled()` (off in production unless `DEMO_ENABLED=true`), `productionProblems()` (checked by `src/instrumentation.ts` at start). |
| `rate-limit.ts` | server-only logic | `rateLimited(key, max, windowMs)`: in-memory, per process, pruned and capped. `clientIp(headers)`: the header named by `CLIENT_IP_HEADER`, else the last `x-forwarded-for` entry (earlier ones can be forged). |
| `auth.ts` | server-only logic | Staff auth: `hashPassword` / `verifyPassword` (bcrypt, cost 10); `createSession` / `destroySession` / `getSessionUser` (cookie `SESSION_COOKIE` = `tb_session`, 30 days, httpOnly, sameSite lax, secure in production; `Session.id` stores the sha256 of the token); sign-in limiter `tooManyAttempts` / `recordFailedAttempt` / `clearAttempts`. |
| `context.ts` | server-only logic | Per-request member context and guards: `getMember`, `getCtx`, `requireCtx`, `requireMember`, `requireWorker`, `assertPermission`, `getPublicLocale`; types `Member` and `Ctx` (the same type). |
| `permissions.ts` | pure logic (safe on client and server) | The role model: `ROLES`, `groupOf`, `isAdminRole`, `PERMISSIONS` (scope `all` / `assigned` / `own` / `false` per group), `scopeOf`, `can`, `ASSIGNABLE_ROLES` (MANAGER, SUPERVISOR, EMPLOYEE), `homePath` (`/dashboard` for admins, `/work` otherwise). |
| `crypto.ts` | server-only logic | Field encryption: `encryptText` (AES-256-GCM, random 12-byte IV, output `v1:<iv>:<tag>:<ciphertext>`), `decryptText` (returns `null` instead of throwing). |
| `storage.ts` | server-only logic | Local-disk files under `UPLOAD_DIR` (default `./uploads`): `saveImage` / `readFile` (logos), `savePhoto` / `readPhoto` (private photos), `saveDocument` / `readDocument` (private training files), `deleteFile`; limits `MAX_UPLOAD_BYTES` (2 MB), `MAX_PHOTO_BYTES` (10 MB), `MAX_DOC_BYTES` (20 MB). |
| `email.ts` | server-only logic | `sendEmail` (nodemailer over SMTP, plain-text body, optional attachments, imported lazily), `emailConfigured`, `emailStatusMessage`, `emailResult`. Every call writes an `EmailLog` row. |
| `action-helpers.ts` | server-only logic (plain module, no directive) | Helpers for admin server actions: `resolveCustomerProperty`, `ownedCleanerIds`, `ownedServiceTypeId`, `withToast`, `zLocale`, `newCustomerSchema`, `propertyDetailsSchema`. Imports `db`, so import it only from server code. |
| `validation.ts` | pure logic (zod) | `ActionResult` type; zod helpers `zReq`, `zOpt`, `zEmailReq`, `zEmailOpt`, `zPhoneOpt`, `zDate`, `zDateOpt`, `zTime`, `zTimeOpt`, `zMoneyReq`, `zMoneyOpt`, `zIntReq`, `zIntOpt`, `zFloatOpt`, `zBool`, `addressSchema`; `formToObject`, `parseForm`, `fail`. |
| `dates.ts` | pure logic | Calendar maths on `YYYY-MM-DD` / `HH:MM` strings: `isDate`, `isTime`, `todayIn`, `nowTimeIn`, `addDays`, `addMonths` (clamps to month end, optional `anchorDay`), `diffDays`, `diffMonths`, `weekday` (0 = Sunday), `startOfWeek`, `startOfMonth`, `endOfMonth`, `minDate`, `maxDate`, `timeToMinutes`, `minutesToTime` (clamped to 00:00-23:59), `endTime`, `WEEKDAY_KEYS`. |
| `format.ts` | pure logic | `makeFormatters(locale, currency, timeZone?)` returns `money`, `unitMoney`, `number`, `date`, `weekday`, `dayMonth`, `monthYear`, `time`, `dateTime`; `parseMoneyToCents`, `centsToInput`; type `Formatters`. |
| `status.ts` | pure logic | Badge tones `APPOINTMENT_TONES`, `INVOICE_TONES`, `QUOTE_TONES`, `PAYROLL_TONES`, `BOOKING_TONES`; derived statuses `invoiceStatus` (OVERDUE) and `quoteStatus` (EXPIRED); `describeRecurrence(t, series)`. Imports only the `BadgeTone` type from `src/components/ui.tsx`. |
| `i18n/config.ts` | pure logic | `LOCALES` (en, es, pt), `DEFAULT_LOCALE`, `LOCALE_COOKIE` (`tb_locale`), `LOCALE_NAMES`, `LOCALE_TAGS` (en-US, es-US, pt-BR), `MESSAGES` (main + `portal/` + `training/` dictionaries deep-merged per language), `isLocale`, `toLocale`, types `Locale`, `Messages`. |
| `i18n/translate.ts` | pure logic | `createTranslator(locale, messages?)` returns `t(key, vars)`: dot-path lookup, `{var}` interpolation, falls back to English and then to the key itself. Types `T`, `TranslateVars`. |
| `i18n/client.tsx` | client component ("use client") | `I18nProvider` (locale, messages, currency; exposes `t` and `fmt`), `useI18n`, `useT`. `useI18n` throws outside the provider. |

## Guards: which one to use

`getMember` and `getCtx` are wrapped in React `cache`, so the staff session is read once per request. The member object carries `user`, `company`, `companyId`, `role`, `group`, `isAdmin`, `cleanerId`, `locale`, `t`, `fmt` and `today` (today in `company.timezone`).

- Admin pages and admin server actions: `requireCtx()`. Signed out -> `/login`; `mustChangePassword` -> `/password`; Supervisor/Employee -> `homePath(role)` (`/work`). Owner and Manager pass identically.
- Screens or actions any signed-in staff member may use: `requireMember()`; pass `{ allowPasswordChange: true }` only where a user who must change the password may still act (`/password`; `setUserLocale`, `changePassword`, `signOutEverywhere` in `src/features/company/settings-actions.ts`). Narrow it yourself afterwards: `guard()` in `src/features/jobs/job-actions.ts` checks `scopeOf` and then `assertJobAccess` (`src/features/jobs/job-access.ts`); `deleteTimeEntry` checks `m.isAdmin`; `sendMessage` / `replyToCustomer` in `src/features/messaging` check thread or conversation ownership.
- Worker app (`/work/*`) and worker-only actions: `requireWorker()`. Admins -> `/dashboard`; members without a linked `cleanerId` -> `/login?toast=auth.noWorkerProfile&tone=error`. The return type guarantees `cleanerId: string`.
- API route handlers (must answer with a status, never redirect): `getCtx()` (admins only, `null` otherwise -> 401) or `getMember()` (any staff member or `null`). Neither checks `mustChangePassword`.
- `assertPermission(member, permission)` throws `Error("FORBIDDEN")` only when the scope is `false`; it does not apply `assigned` / `own` scoping. It has no callers today: existing code calls `scopeOf` directly (`jobCapabilities` in `job-access.ts`, `guard` in `job-actions.ts`, `src/app/api/photos/[id]/route.ts`).
- Signed-out pages: `getPublicLocale()` (cookie `tb_locale`, then the first matching `Accept-Language` code, then `en`).
- Customers: `requireCustomer` / `customerOrThrow` / `getCustomer` in `src/features/portal/customer-auth.ts`, never these guards.

## Conventions

- **ActionResult.** Server actions return `{ ok, errors?, message?, messageVars?, tone?, data? }`. `message` and every value in `errors` are i18n keys, translated in the browser by `src/components/form.tsx`; `errors` keys must equal the form field `name`s.
- **Validation.** Build a zod object from the helpers, then `parseForm(schema, formToObject(fd) or Object.fromEntries(fd), errorPrefix?)`; on failure `return fail(p.errors)` (message `common.fixErrors`). `parseForm` keeps the first issue per field and turns any message that does not start with `validation.` into `validation.invalid`, so custom zod messages must be `validation.*` keys. `formToObject(fd, prefix)` keeps only fields with that prefix (stripped) and skips `File` entries; `errorPrefix` puts the prefix back on error keys (`nc_` / `np_` in `resolveCustomerProperty`). zod is v3 (`required_error`, `invalid_type_error`); only the Claude structured-output schemas in `src/features` (`translation.ts`, `quote-ai.ts`, `route-ai.ts`) import `zod/v4`.
- **Money** is integer cents. `zMoneyReq` / `zMoneyOpt` parse typed amounts with `parseMoneyToCents` ("1.234,50" and "1,234.50" both work) and cap at 100,000,000 cents; display with `fmt.money` / `fmt.unitMoney` (`—` for null); prefill inputs with `centsToInput`.
- **Dates** are `YYYY-MM-DD` strings and times `HH:MM` in the company time zone; compare them as strings. Use `ctx.today` / `todayIn(company.timezone)` and the `dates.ts` helpers, not `new Date()` arithmetic. `fmt.date` formats a date string at UTC noon with `timeZone: "UTC"`, so it never shifts a day; `fmt.dateTime(Date)` uses the company time zone given to `makeFormatters`. `todayIn` / `nowTimeIn` fall back to UTC for an invalid zone.
- **Redirect toasts.** `withToast(path, key, tone?)` appends `?toast=<key>&tone=<tone>`; `FlashToast` in `src/components/toast.tsx` shows it.
- **Tenant checks for form IDs.** `ownedCleanerIds` / `ownedServiceTypeId` silently drop IDs outside `companyId`. `resolveCustomerProperty(ctx, fd, { requireProperty })` reads `customerMode` / `propertyMode` (`existing` | `new`; a new customer forces a new property), re-reads existing IDs inside the company, and validates the new-record fields, but writes nothing: on success it returns `commit(tx?)`, which creates the new `Customer` / `Property` rows and returns `{ customerId, propertyId }`. Callers run `commit` only after their own fields validated, inside their write transaction (`createAppointment`, `saveQuote`), so an invalid submit never leaves orphan rows. It does not authenticate: pass a `Ctx` from `requireCtx()`.

## Translations

- Validation keys live in `validation.*` of `src/messages/<lang>.json`; `validation.documentType` / `validation.documentSize` (from `saveDocument`) live in `src/messages/training/<lang>.json`.
- Other keys returned here: `common.fixErrors` (`fail`), `email.statusSent` / `email.statusFailed` / `email.statusNotConfigured` (`emailStatusMessage`), `auth.noWorkerProfile` (`requireWorker`).
- `describeRecurrence` builds `frequency.${frequency}` and `appointments.units.${intervalUnit}` dynamically (both listed in `DYNAMIC` in `scripts/check-i18n.ts`) plus `recurrence.custom`.

## Rules to keep

- `src/lib` stays free of feature logic and of imports from `src/features` / `src/app`. The only outward import is the `BadgeTone` type from `src/components/ui.tsx` in `status.ts`. `action-helpers.ts` is the one place with shared customer/property form logic, because `src/features/scheduling/appointment-actions.ts` and `src/features/sales/quote-actions.ts` both create customers inline.
- Prisma does not scope by tenant: every caller must filter by `companyId` (or by a parent it already checked).
- `Ctx` is only a name for `Member`; the type does not prove the caller is an admin. Every page, action and API handler calls its own guard (a layout's guard is not enough, and hiding UI is not authorization).
- New permission: add it to `PERMISSIONS` with a value for all three groups. ADMIN covers OWNER and MANAGER alike (never add Owner-only permissions); unknown roles fall into EMPLOYEE.
- `getSessionUser` returns `null` for inactive users, so disabling a user cuts access on the next request. The sign-in limiter (8 failures within 15 minutes per key) is an in-memory `Map`: per process, reset on restart; `recordFailedAttempt` drops expired entries once it holds more than 1000 keys.
- Storage: `read*` functions check the key format and the `UPLOAD_DIR` prefix but not the tenant; authorize first (see `src/app/api/photos/[id]/route.ts`, `src/app/api/training/files/[versionId]/[itemId]/route.ts`, and the `src/app/api/portal/*` routes, which authorize before calling `photoResponse` in `src/features/portal/portal-files.ts`; that helper does no checks itself). Uploads are checked by declared MIME type and magic bytes. Key namespaces: `<companyId>/<uuid>.png|jpg` (logos, public through `/api/files`), `photos/<companyId>/...` (png/jpg/webp: job photos, quote-request photos, message attachments, customer avatars), `docs/<companyId>/...` (pdf/png/jpg/webp training files). `readFile` accepts only the logo pattern, so private keys can never leak through `/api/files`; keep that regex strict. `save*` errors are `validation.*` keys meant for `fail({ field: saved.error })`.
- Crypto: `DATA_ENCRYPTION_KEY` (32 bytes, base64 or 64 hex) is required in production (`encryptText` throws without it; `decryptText` returns `null`). In development a key is created once in `.data-key` resolved from the process working directory, so run the app and `npm run db:seed` from the project root. Losing or changing the key makes stored values unreadable. Never log or commit it.
- Email: delivery needs `SMTP_HOST` and `SMTP_FROM` (`SMTP_PORT` default 587, TLS when 465, auth only with `SMTP_USER`). Otherwise the status is `NOT_CONFIGURED` and the message is still logged in `EmailLog`; `emailResult` reports `ok: false` only for `FAILED`.
- `i18n/client.tsx` imports `translate.ts`, which imports `MESSAGES` for every language, so all dictionaries ship to the browser; `format.ts` and `validation.ts` pull in `i18n/config.ts` too.
- `prisma/seed.ts`, `prisma/demo-portal.ts` and `prisma/demo-training.ts` import `../src/lib/dates` (and `demo-portal.ts` imports `../src/lib/crypto`) by relative path: moving these files breaks the seed.

## Connections

- Uses: `@prisma/client`, `bcryptjs`, `zod`, `nodemailer`, `next/headers`, `next/navigation`, `src/messages/**/*.json` (via `i18n/config.ts`), `src/components/ui.tsx` (type only).
- Used by: every folder in `src/features`, every route in `src/app` (pages, layouts, `api/**/route.ts`), `src/components` (`form.tsx`, `providers.tsx`, `toast.tsx`, `language-switcher.tsx`, `app-shell.tsx`, `confirm-dialog.tsx`, `copy-button.tsx`), and `prisma/seed.ts` + demo files.

## Common changes

- To add a permission: add a key to `PERMISSIONS` in `permissions.ts` with `ADMIN`, `SUPERVISOR` and `EMPLOYEE` scopes, check it on the server with `scopeOf(m.role, "<key>")` in the feature's actions and queries, then run `npm run typecheck`.
- To add a language: create `src/messages/<code>.json`, `src/messages/portal/<code>.json` and `src/messages/training/<code>.json`, import them and register the code in `LOCALES`, `LOCALE_NAMES`, `LOCALE_TAGS` and `MESSAGES` in `i18n/config.ts`, add the language to `ALL` in `src/features/training/training-templates.ts` and to `WORDS` in `src/features/messaging/language.ts` (both typed `Record<Locale, ...>`; also extend the `score` object and the hard-coded `["en", "es", "pt"]` loop in `detectLanguage` there), then run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To add a form validator: add a helper to `validation.ts` whose messages are `validation.*` keys, add those keys to `src/messages/en.json`, `es.json` and `pt.json`, then run `npx tsx scripts/check-i18n.ts`.
- To accept a new upload type: extend the type map and magic-byte check in the matching `save*` function and the key regex in its `read*` function in `storage.ts`, then the handler under `src/app/api/` that serves it.
