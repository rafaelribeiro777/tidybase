# Data model and seed (`prisma/`)

One Prisma schema (`schema.prisma`, SQLite through `DATABASE_URL`, `file:./dev.db` in `.env.example`) holds all 46 models for every feature and every tenant. `seed.ts` and the `demo-*.ts` files build the demo workspace that the login page's demo buttons open. `dev.db` is the local database and can contain real (non-demo) companies.

## Files

| File | Kind | What it does |
|---|---|---|
| `schema.prisma` | Prisma schema | All models, relations, unique keys and cascades. Comments name the code that owns tricky fields (`src/lib/permissions.ts`, `src/lib/crypto.ts`, `src/features/sales/quote-pricing.ts`, `src/features/messaging/conversation-actions.ts`, `src/features/messaging/translation.ts`, `src/features/billing/payments`, `src/features/training/training-templates.ts`). |
| `production/` | generated | PostgreSQL schema and migrations for the live site, written by `npm run db:migration -- <name>` (`scripts/production-schema.mjs`). Never edit the schema there; read each migration before deploying. |
| `seed.ts` | seed script (`tsx`) | Deletes every `isDemo` company and recreates one: "Sparkle & Shine Home Cleaning", slug `demo`, owner/manager/supervisor/employee users, services, add-ons, 5 cleaners, 12 customers, recurring series (generated 120 days ahead with `generateSeries`), one-off jobs, a route-planning day, invoices + payments, quotes, then calls `seedPortalDemo` and `seedTrainingDemo`, and finally adds `DEMO`-priced supplies, shopping list, expenses, time entries, a `PUBLISHED` payroll statement and internal messages. |
| `demo-geo.ts` | seed data | `DEMO_COORDS` / `demoCoords(street)`: fixed lat/lng for the demo street addresses, so route planning works without a geocoding provider. |
| `demo-portal.ts` | seed data | `seedPortalDemo`: AI/quote settings and quote-pricing rules, payment methods, customer accounts (Emily verified, Sofia `verified: false`), encrypted `HomeAccess`, quote requests with estimates and a sent quote, a customer conversation, a schedule request, a payment submission and notifications. |
| `demo-training.ts` | seed data | `seedTrainingDemo`: courses from templates plus a custom one, a version 2 update, the onboarding program (`trainingAutoOnboarding = true`), assignments in every state, notifications and audit entries. |
| `dev.db` | SQLite database | Local data. Never delete or reset it without being asked. |

## Models by feature

- Company & accounts (`src/features/company`): `Company` (tenant root and most settings: hours, pricing JSON, AI switches, number counters), `User` (staff login, `role`, optional `cleanerId`), `Session` (staff session, id = sha256 of the cookie token), `ServiceType` (prices in cents, checklist template), `AddOn`.
- Customers (`src/features/customers`): `Customer`, `Property` (address, lat/lng, `archived`, `isPrimary`), `HomeAccess` (one per property, `data` is AES-256-GCM encrypted JSON), `AddressChange` (portal address-change history; created in `src/features/portal`).
- Sales (`src/features/sales`): `QuoteRequest` (7-step portal request; created by `src/features/portal/portal-actions.ts`), `QuoteRequestPhoto`, `QuoteEstimate` (preliminary estimate, `source` AI or RULES), `QuoteRequestMessage`, `Quote` + `QuoteItem`, `BookingRequest` (legacy public booking form; nothing in `src` creates it any more).
- Scheduling (`src/features/scheduling`): `RecurringSeries` (rule + `cleanerIds` JSON + `generatedUntil`), `Appointment` (one visit), `AppointmentCleaner` (crew, optional `payOverrideCents`), `ScheduleRequest` (customer reschedule/cancel request; created and resolved in `src/features/portal`).
- Jobs (`src/features/jobs`): `ChecklistItem`, `TimeEntry` (stopwatch intervals), `JobPhoto`.
- Billing (`src/features/billing`): `Invoice` + `InvoiceItem`, `Payment`, `PaymentSubmission` and `CompanyPaymentMethod` (both written by `src/features/portal`), `Expense` (written by `src/features/supplies`, read by `finance.ts`).
- Team & payroll (`src/features/team`): `Cleaner` (worker profile and pay settings), `PayrollStatement`, `PayrollLine`.
- Training (`src/features/training`): `TrainingCourse`, `TrainingCourseVersion` (JSON `content`), `OnboardingItem`, `TrainingAssignment`.
- Supplies (`src/features/supplies`): `SupplyProduct`, `ShoppingListItem`.
- Messaging (`src/features/messaging`): `Message` (worker <-> management thread), `CustomerConversation` + `CustomerMessage` (`Message`, `CustomerMessage` and `QuoteRequestMessage` carry `lang` + `translations` JSON for automatic message translation, see `src/features/messaging/translation.ts`; `CustomerConversation` does not), `Notification` (kind + JSON `params`, rendered in the reader's language), `AuditLog` (written by `audit()` in `notify.ts`). `EmailLog` is written by `sendEmail` in `src/lib/email.ts`.
- Customer portal (`src/features/portal`): `CustomerAccount` (separate from `User`), `CustomerSession` (id = sha256 of the cookie token).

## Invariants

- Every business table has `companyId`. Prisma does not filter by it; every query must. Tables without `companyId` (`AppointmentCleaner`, `ChecklistItem`, `QuoteItem`, `InvoiceItem`, `PayrollLine`, `TrainingCourseVersion`, `Session`, `CustomerSession`) are reached through a parent that was checked.
- `HomeAccess`, `QuoteRequestPhoto`, `QuoteEstimate`, `QuoteRequestMessage`, `AddressChange`, `ScheduleRequest`, `CustomerMessage`, `PaymentSubmission`, `OnboardingItem` and `TrainingAssignment` have a `companyId` column but no `Company` relation: they are removed through their parent's cascade.
- Unique keys: `Company.slug`; `User.email` (global, not per company); `User.cleanerId` (one login per worker profile); `CustomerAccount.customerId` and `@@unique([companyId, phone])` (phone stored as digits only); `HomeAccess.propertyId`; `Appointment @@unique([seriesId, originalDate])` (one occurrence per series date); `AppointmentCleaner @@id([appointmentId, cleanerId])`; `PayrollLine @@unique([cleanerId, appointmentId])` (a job is paid once per worker; `appointmentId = null` is a manual adjustment and NULLs do not collide); `Quote @@unique([companyId, number])`, `Quote.appointmentId`, `Quote.quoteRequestId`; `BookingRequest.appointmentId`; `Invoice @@unique([companyId, number])`; `QuoteRequest @@unique([companyId, number])`; `TrainingCourseVersion @@unique([courseId, version])`; `OnboardingItem @@unique([companyId, courseId])`.
- Numbers come from the `Company.nextInvoiceNumber` / `nextQuoteNumber` / `nextRequestNumber` counters: increment inside a `$transaction` and use `counter - 1` (`invoice-actions.ts`, `quote-actions.ts`, `request-actions.ts`, `portal-actions.ts`).
- Cascades: deleting a `Company` deletes everything (every `Company` relation is `onDelete: Cascade`; the seed relies on it). `Customer` -> properties, appointments, series, quotes, invoices, account, quote requests, address changes, conversations, schedule requests, payment submissions. `Property` -> appointments, series, home access (`Quote` / `QuoteRequest.propertyId` set null). `Appointment` -> crew, time entries, checklist, photos, schedule requests (`appointmentId` set null on `Invoice`, `Quote`, `BookingRequest`, `Message`, `PayrollLine`). `Cleaner` -> crew rows, payroll statements and lines, training assignments (set null on `User.cleanerId`, `Customer.supervisorId`, `CustomerConversation.supervisorId`). `Invoice` -> items, payments, payment submissions. `TrainingCourse` -> versions, onboarding items, assignments. Deleting a `ServiceType` or `RecurringSeries` only nulls the references.
- Statuses and enums are plain strings (no Prisma enums on SQLite); allowed values are in the schema comments. `Invoice` OVERDUE and `Quote` EXPIRED are derived at read time (`src/lib/status.ts`), never stored.
- Dates are `YYYY-MM-DD` strings and times `HH:MM` strings in the company time zone (`Appointment.date`, `startTime`, `Invoice.issueDate` / `dueDate` / `paidAt`, `Payment.date`, `PayrollStatement.periodStart` / `periodEnd`, `TrainingAssignment.dueDate`, ...); `DateTime` columns are real timestamps (`createdAt`, `sentAt`, `completedAt`, `readAt`).
- Money is `Int` cents (`*Cents`); exceptions are `ServiceType.perSqftCents` (Float cents), `taxRatePct`, `payPercent` and item `quantity` (Float).
- JSON is stored in `String` columns: `Company.workingHours`, `frequencyDiscounts`, `quotePricing`; `RecurringSeries.cleanerIds`; `QuoteRequest.areas`, `areaNotes`, `translations`; `QuoteEstimate.items`, `addOnIds`, `followUps`; `TrainingCourseVersion.content`; `OnboardingItem.roles`; `Notification.params`; `AuditLog.details`; `Customer.preferredServices`; `Message.translations`, `CustomerMessage.translations`, `QuoteRequestMessage.translations` (nullable).
- Some references are plain strings without a foreign key: `Notification.customerId` / `cleanerId`, `AuditLog.actorId`, `Customer.planQuoteId`, `Property.createdByAccountId`, `QuoteRequest.accountId`, `QuoteEstimate.serviceTypeId`, `PaymentSubmission.paymentId`, `CustomerMessage.userId`, `QuoteRequestMessage.userId`, `TimeEntry.startedById`, `ChecklistItem.doneById`, `JobPhoto.uploadedById`, `AddressChange.fromPropertyId` / `toPropertyId`, `EmailLog.relatedId`. Nothing cleans them up; check them inside the company before use.

## Changing the schema

- Edit `schema.prisma`, then run `npx prisma db push` (or `npm run db:push`). There are no migrations in development; then run `npm run db:migration -- <name>` for the live site. `db push` also regenerates the Prisma client.
- Give new columns a default or make them optional. Never accept a reset or data-loss prompt from `db push`: `dev.db` can contain real companies.
- Restart `npm run dev` afterwards (`src/lib/db.ts` keeps the old client on `globalThis`), update the seed if a new field is required, then run `npm run typecheck` (it also checks `prisma/*.ts`).
- When you add a business table, give it `companyId` and a `Company` relation with `onDelete: Cascade` so demo reseeding and company deletion still clean it up.

## Seed

- Run with `npm run db:seed` (`tsx prisma/seed.ts`), only when asked. `npm run setup` runs `prisma generate`, `prisma db push` and the seed. `npx prisma db seed` uses the same command (`prisma.seed` in `package.json`).
- It deletes only companies with `isDemo = true` (cascade) and recreates one with slug `demo`; it never touches other companies. It fails if a non-demo company already uses the slug `demo`.
- Demo users have random passwords. `loginDemo` in `src/features/company/auth-actions.ts` signs in the first active user of the chosen role in the `isDemo` company; `loginDemoCustomer` in `src/features/portal/portal-auth-actions.ts` looks for `emily@example.com` (then any verified account). Keep those emails and roles when editing the seed.
- `seed.ts` imports `../src/lib/dates` and `../src/features/scheduling/recurrence`; `demo-portal.ts` imports `../src/lib/dates`, `../src/lib/crypto` and `../src/features/sales/quote-pricing`; `demo-training.ts` imports `../src/lib/dates`, `../src/features/training/training-templates` and a type from `../src/features/training/training`. These are relative paths: moving those files breaks the seed.
- `demo-portal.ts` encrypts home-access data with `encryptText`, which uses `DATA_ENCRYPTION_KEY` or the `.data-key` file in the current working directory; run the seed from the project root so the app can decrypt it.
- Randomness comes from a fixed PRNG (`seed = 42`), but dates are relative to today in `America/New_York`, so each run produces a different calendar.

## Common changes

- To add a company setting: add the column with a default to `Company` in `schema.prisma`, run `npx prisma db push`, save it in the matching action of `src/features/company/settings-actions.ts` (`saveBusiness`, `saveScheduling`, `saveLanguageSettings`, ...; quote/AI settings use `saveQuoteSettings` in `src/features/portal/portal-admin-actions.ts`) and show it in `src/app/(app)/settings/settings-forms.tsx` (or `portal-settings.tsx`), then run `npm run typecheck`.
- To add demo data: add it in `seed.ts` (or the matching `demo-*.ts`) with `companyId: cid`; give new demo street addresses coordinates in `DEMO_COORDS`; run `npm run typecheck`, then `npm run db:seed` only when asked.
- To add a status value: update the comment on the field in `schema.prisma`, the tone map in `src/lib/status.ts` if it is shown as a badge, and the status keys in `DYNAMIC` in `scripts/check-i18n.ts` plus all dictionaries.
