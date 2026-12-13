# Tidybase — guide for coding agents

Tidybase is a multilingual (English / Español / Português) SaaS for small residential cleaning companies:
an admin app for Owners and Managers, a worker app for Supervisors and Employees (`/work`), and a customer
portal (`/book/<slug>`, `/portal`). Stack: Next.js 15 App Router + Server Actions, React 19, Prisma 6 on
SQLite (dev), Tailwind, zod. `README.md` describes the product behaviour; this file explains how to work
in the code.

## How to find what to change

1. Find the feature in the **Feature index** below.
2. Read that folder's `README.md`. Every folder in `src/features/` has one, listing its files, screens,
   data, translation keys, **rules to keep** and common changes. Read it before editing files there.
3. Open the screen's route folder in `src/app/`. `src/app/README.md` maps every URL to its folder, the
   people who can open it, and the feature folders it uses.
4. Shared pieces have their own guides: `src/lib/README.md` (infrastructure and guards),
   `src/components/README.md` (UI kit and the form/action contract), `prisma/README.md` (data model,
   seed), `src/messages/README.md` (translations).

## Layout

```
src/
  app/            Next.js routes. The folder IS the URL, so screens stay here. Route-only components sit next
                  to page.tsx (e.g. schedule/appointment-form.tsx).
  features/       All feature-specific code, one folder per feature (see index). Inside a feature folder:
                  *-actions.ts = Server Actions ("use server", every mutation); other *.ts = server-side data
                  access / domain logic or pure helpers (exception: portal/image-utils.ts is a "use client"
                  browser helper); *.tsx = the feature's components.
  lib/            Shared infrastructure only (no feature logic): db, auth/session, context guards,
                  permissions, crypto, storage, email, dates, format, validation, status, action-helpers, i18n/.
  components/     Shared UI kit: ui, form (ActionForm/ActionButton), toast, confirm-dialog, providers,
                  language-switcher, copy-button, and app-shell (the admin layout; it wires in company actions).
  messages/       Translation dictionaries: en/es/pt.json + portal/ + training/ (merged per language).
  middleware.ts   Cookie-presence gate only; real authorization happens in the guards.
public/brand/     The logo files the site serves (originals in brand/original/).
prisma/           schema.prisma, seed.ts (+ demo-geo/demo-portal/demo-training.ts), dev.db (SQLite).
scripts/          check-i18n.ts (translation check).
```

## Feature index

| Feature | Folder | Main screens | Main data (Prisma models) |
|---|---|---|---|
| Company & accounts | `src/features/company` | `/signup`, `/login`, `/onboarding`, `/settings`, `/work/account` | Company (also holds most settings), User, Session, ServiceType, AddOn |
| Customers | `src/features/customers` | `/customers`, `/customers/[id]` | Customer, Property, HomeAccess (encrypted), AddressChange |
| Sales | `src/features/sales` | `/requests`, `/quotes`, `/portal/quote` | QuoteRequest (+ photos, estimates, messages), Quote, QuoteItem, BookingRequest (legacy) |
| Scheduling | `src/features/scheduling` | `/schedule`, `/schedule/[id]`, `/schedule/[id]/edit`, `/schedule/routes` | Appointment, RecurringSeries, AppointmentCleaner |
| Jobs (doing the work) | `src/features/jobs` | `/schedule/[id]` (admin job tools), `/work`, `/work/jobs/[id]` | ChecklistItem, TimeEntry, JobPhoto |
| Documents | `src/features/documents` | quote/invoice PDFs and emails | EmailLog (shared with messaging) |
| Billing | `src/features/billing` | `/invoices`, `/dashboard` money, `/portal/payments` | Invoice, InvoiceItem, Payment (Expense rows come from supplies) |
| Team & payroll | `src/features/team` | `/team`, `/team/[id]`, `/team/payroll`, `/work/pay` | Cleaner (worker profile), PayrollStatement, PayrollLine |
| Training | `src/features/training` | `/team/training/*`, `/work/training` | TrainingCourse, TrainingCourseVersion, OnboardingItem, TrainingAssignment |
| Supplies | `src/features/supplies` | `/supplies` | SupplyProduct, ShoppingListItem, Expense |
| Messaging & notifications | `src/features/messaging` | `/messages`, `/notifications`, `/work/messages`, `/portal/messages` | Message, CustomerConversation, CustomerMessage, Notification |
| Customer portal | `src/features/portal` | `/book/[slug]/*`, `/portal/*` | CustomerAccount, CustomerSession, ScheduleRequest (reschedule/cancel requests, reviewed on `/schedule/[id]`), PaymentSubmission, CompanyPaymentMethod |

## Where to look when…

| You need to… | Start with |
|---|---|
| Change who may see or do something | `src/lib/permissions.ts` (the table), guards in `src/lib/context.ts`, role-aware job queries in `src/features/jobs/job-access.ts`, customer-safe reads in `src/features/portal/portal-data.ts` |
| Change booking, editing or recurring cleanings | `src/features/scheduling/appointment-actions.ts`, `recurrence.ts`; form in `src/app/(app)/schedule/appointment-form.tsx` |
| Change a cleaning's to-do checklist | `src/features/jobs/job-access.ts` (checklist core), `src/features/company/settings-actions.ts` (default-list sync), `saveVisitChecklist` in `src/features/scheduling/appointment-actions.ts` (one visit's list), `src/app/(app)/schedule/[id]/edit/visit-checklist.tsx` |
| Change prices or estimates | `src/features/sales/pricing.ts` (service prices, totals), `quote-pricing.ts` (preliminary estimates) |
| Change PDFs or email bodies | `src/features/documents/` |
| Change message translation (any conversation) | `src/features/messaging/translation.ts` (Claude call, background work), `language.ts` (local recognition), `translated-body.tsx` (display) |
| Add a notification | `src/features/messaging/notify.ts` + `notif.*` keys in the dictionaries + the `DYNAMIC` list in `scripts/check-i18n.ts` |
| Change pay or payroll rules | `src/features/team/payroll.ts`, `payroll-actions.ts` |
| Change dashboard money figures | `src/features/billing/finance.ts`, `src/app/(app)/dashboard/page.tsx` |
| Add a company setting | `prisma/schema.prisma` (Company), `src/features/company/settings-actions.ts`, `src/app/(app)/settings/settings-forms.tsx` |
| Store or serve a file | `src/lib/storage.ts`, the matching handler under `src/app/api/` |
| Add text the user sees | `src/messages/` (all three languages), then run the i18n check |

## Conventions

- **Server Actions** live in `src/features/<feature>/*-actions.ts` with `"use server"` at the top. Their
  signature is `(prev: ActionResult | null, fd: FormData) => Promise<ActionResult>` (`ActionResult` is in
  `src/lib/validation.ts`); the few called directly from client code take other arguments (`loginDemo(role)`,
  `logout()`, the locale setters `setUserLocale` / `setPublicLocale` / `setCustomerLocale`, `signOutEverywhere()`,
  `logoutCustomer()`, `suggestRoutes(date)`, `clearPurchased()`). Every action:
  - Calls a guard first. Admin: `requireCtx()`. Worker: `requireWorker()`, or `requireMember()` plus an
    explicit check (`assertJobAccess` for job actions; thread/conversation ownership in the messaging
    actions). Customer: the portal guards in `src/features/portal/customer-auth.ts`.
  - Validates input with the zod helpers (`parseForm`, `fail`).
  - Scopes every query by `companyId` and re-checks IDs that came from forms (`src/lib/action-helpers.ts`).
  - Revalidates the affected paths, then returns i18n message keys or redirects with
    `withToast(path, key)`.
- A `"use server"` file may export **only async functions** (plus types). Put sync helpers and constants in
  a plain module next to it. Page files export only the default component and `metadata`/`generateMetadata`.
- **Brand:** black, gold and cream from the logo. Follow "Brand and color" in `src/components/README.md`: no blue, teal or
  violet in the interface, and never gold text on a light background.
- Client forms use `ActionForm` / `ActionButton` from `src/components/form.tsx` (useActionState, field
  errors, toasts, confirm dialog).
- **Timestamps** (`fmt.dateTime`) are shown in the company's time zone: pass `company.timezone` to
  `makeFormatters` / `Providers`. Links in emails use `appUrl()` (`src/lib/env.ts`), never `process.env.APP_URL`.
- **Dates** are wall-clock strings `YYYY-MM-DD` and times `HH:MM` in the company time zone (`ctx.today`).
  Use `src/lib/dates.ts` for calendar maths, not `new Date()`. **Money** is integer cents; format it with
  `ctx.fmt` / the formatters in `src/lib/format.ts`.
- **i18n:** every visible string exists in en, es and pt. Errors and toasts are message keys. Keys built
  dynamically (`` `status.${s}` ``) must be added to `DYNAMIC` in `scripts/check-i18n.ts`. Plurals use the "(s)"
  style.
- **Messages** (staff threads, customer chat, quote-request threads) are shown in the reader's language. When
  creating one, store `lang: messageLang(body)` and call `translateForReaders` (generated AI/SYSTEM request
  messages store the request's locale instead). When showing a thread, pass the rows through
  `localizeMessages` with an `isOwn` predicate, and render each body with `TranslatedBody`
  (`translated-body.tsx`) (see `src/features/messaging/README.md`).
- **Imports:** use the `@/` alias across folders; use relative imports only inside the same folder (in
  `src/app`, child routes also import their parent route's colocated forms, e.g. `../appointment-form`).
- **Where new code goes:** feature code goes in its `src/features/<feature>/` folder. A new feature gets a
  new folder with a `README.md`. Only truly shared, feature-agnostic code goes in `src/lib` or
  `src/components`.
- **Keep the guides current:** when you add, remove or rename a file, or change a rule, update that
  folder's `README.md` (and the tables above if a feature or screen changes).
- **Database:** edit `prisma/schema.prisma`, run `npx prisma db push` (development, SQLite), then
  `npm run db:migration -- <name>` (writes the PostgreSQL migration for the live site; the production build fails
  without it). Never edit `prisma/production/schema.prisma`. Code must work on both: use `containsText(q)`
  (`src/lib/db.ts`) for text search, and in check-then-write transactions lock the parent row first with a no-op
  `updateMany` (see `generateSeries`, `createAppointment`, `ensureChecklist`).
  Statuses are plain strings and JSON settings are stored as strings; see `prisma/README.md`.

## Access rules (never weaken them)

- **Owner and Manager are one admin group** (`ADMIN` in `src/lib/permissions.ts`): identical permissions,
  same screens. The only differences are that the Owner account can't be demoted or disabled, and nobody
  can change their own role.
- **Supervisors** see only their own jobs, pay and training, and the addresses of jobs assigned to them.
- **Employees** never see customer names, addresses, contact details or any finances.
- **Customers** have a separate account class and session. A customer session never opens staff screens,
  and staff sessions never open `/portal`.
- Enforce access on the server, in guards and in the query's `where`/`select`. Hiding UI is never enough.
  Every business table is tenant-scoped by `companyId`.

## Verify every change

```powershell
npm run typecheck
npx tsx scripts/check-i18n.ts
```

- Then run the dev server (`.claude/launch.json` → "tidybase", port 3000) and open the screens you
  touched.
- The login page has one-click demo sign-ins for Owner, Manager, Supervisor and Employee.
  `/book/demo/login` has "Explore as a demo customer".
- If someone's own session is on `http://localhost:3000`, test on `http://127.0.0.1:3000` (or
  `http://[::1]:3000`). Each host keeps separate cookies.

## Cautions

- `prisma/dev.db` can contain **real (non-demo) companies** next to the demo company (`isDemo = true`).
  Don't change real companies' data unless asked.
- `npm run db:seed` deletes and recreates the demo company. Run it only when asked.
- Never print or commit `.env` or `.data-key`. Losing `.data-key` makes encrypted home-access data
  unreadable.
- The live site deploys from `main` (`render.yaml`, `DEPLOY.md`): a push to `main` is a publication.
