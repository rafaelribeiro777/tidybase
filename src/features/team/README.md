# Team & payroll

Managing the team and paying it: worker profiles (Supervisors and Employees) with their pay settings,
staff logins and Manager accounts, role changes, disabling logins and password resets, the shared pay
rules, and company payroll (generate DRAFT statements from completed jobs, adjust, approve, publish). Only
Owners and Managers (admins, one identical group) run these actions. Screens: `/team`, `/team/[id]`,
`/team/payroll`, `/team/payroll/[id]`. The pay rules in `payroll.ts` are also used for crew pay on
`/schedule/[id]`, the dashboard labor figure, and the worker's own pay in `/work/jobs/[id]` and `/work/pay`
(those worker reads live in `src/features/jobs/job-access.ts`).

## Files

| File | Kind | What it does |
|---|---|---|
| `team-actions.ts` | server actions ("use server") | `saveMember` (create/edit a worker profile), `deleteMember`, `createLogin`, `createManager`, `setUserRole`, `setUserActive`, `resetUserPassword`. Private `manageableUser(userId)` (calls `requireCtx()`, refuses the Owner and yourself). |
| `payroll-actions.ts` | server actions ("use server") | `generatePayroll`, `updatePayrollLine`, `addAdjustment`, `deletePayrollLine`, `saveStatementNotes`, `setStatementStatus`, `deleteStatement`. Private `recompute(statementId)` (totals from lines), `draftStatement(id)` (calls `requireCtx()`, company-scoped lookup), `ownLine(id)` (calls `requireCtx()`, line scoped by its statement's company), `TRANSITIONS`. |
| `payroll.ts` | pure logic (safe on client and server) | `PAY_TYPES` (`HOURLY`, `PER_JOB`, `PERCENT`), types `PayType`, `PaySettings`; `workedMinutes(entries, now?)`, `jobPay(pay, job, minutesWorked, overrideCents?)`, `formatMinutes` (`h:mm`), `jobCode` (last 6 id characters, upper case). |

## Screens (routes)

- `/team` — `src/app/(app)/team` — admins — members table (position, login, pay settings, this month's completed jobs, hours and pay via `jobPay`) and the administrators list; route-local `team-forms.tsx` posts `saveMember`, `createManager` and, in `AccountControls`, `setUserRole`, `setUserActive`, `resetUserPassword`.
- `/team/[id]` — `src/app/(app)/team/[id]` — admins — one member: `MemberForm` (`saveMember`), `CreateLoginForm` (`createLogin`), `AccountControls`, `DeleteMemberButton` (`deleteMember`); job records in a date range with pay and `#jobCode`, unpaid total, last 12 statements, and the member's training (`src/features/training`).
- `/team/payroll` — `src/app/(app)/team/payroll` — admins — `GeneratePayrollForm` (`generatePayroll`) and the statement list.
- `/team/payroll/[id]` — `src/app/(app)/team/payroll/[id]` — admins — statement editor in route-local `payroll-forms.tsx`: `LineAmount` (`updatePayrollLine`, `deletePayrollLine`), `AdjustmentForm` (`addAdjustment`), `StatementNotes` (`saveStatementNotes`), `StatementActions` (`setStatementStatus`, `deleteStatement`).
- `/work/pay`, `/work/pay/[id]`, `/work/jobs/[id]` — `src/app/work/...` — Supervisor, Employee — use `formatMinutes` to show their own pay; the data comes from `src/features/jobs/job-access.ts`.

## Data

- `Cleaner` (worker profile): `name`, `phone`, `email`, `color` (`#rrggbb`), `position` `SUPERVISOR | EMPLOYEE`, `payType` `HOURLY | PER_JOB | PERCENT`, `hourlyCostCents` and `perJobCents` (cents), `payPercent` (Float, 0–100), `active`.
- `User`: `email` `@unique` across all companies, `role` `OWNER | MANAGER | SUPERVISOR | EMPLOYEE`, `cleanerId` `@unique` (link to the worker profile; required for field roles), `active`, `mustChangePassword`, `locale`, `passwordHash`. `Session` rows are deleted to sign someone out.
- `PayrollStatement`: `cleanerId`, `periodStart`/`periodEnd` (YYYY-MM-DD), `status` `DRAFT | APPROVED | PUBLISHED`, `totalCents`, `minutes`, `notes`, `approvedAt`/`approvedBy`, `publishedAt`; index `[companyId, cleanerId]`.
- `PayrollLine`: `statementId` (deleted with its statement), `cleanerId`, `appointmentId` (null = manual adjustment), `date`, `description`, `minutes`, `amountCents` (negative = deduction), `sortOrder`; `@@unique([cleanerId, appointmentId])` (a job is paid once per worker).
- Read: `AppointmentCleaner.payOverrideCents` (set in `src/features/jobs`), `TimeEntry` (stopwatch).

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `team.*`, `payroll.*`, `roles.*`, plus `validation.*` (`validation.passwordLength`, `validation.emailTaken`, `validation.money`, `validation.endBeforeStart`), `common.notFound` and `invoices.cleaningService` (default payroll line description, via `ctx.t`). `saveMember` can redirect with `training.createdWithOnboarding` (in `src/messages/training/`). Keys built dynamically and listed in `DYNAMIC` of `scripts/check-i18n.ts`: `payroll.status.${status}` (`setStatementStatus` toast), `payroll.statuses.*`, `payroll.statusHint.*`, `team.payTypes.*`, `team.accessSummary.*`, `roles.*`, `jobs.basis.*` (pay basis returned by `jobPay`).

## Rules to keep

- **Authorization.** Every action ends up in `requireCtx()`: directly (`saveMember`, `deleteMember`, `createLogin`, `createManager`, `generatePayroll`), through `manageableUser` (`setUserRole`, `setUserActive`, `resetUserPassword`) or through `draftStatement` (other payroll actions). `updatePayrollLine` and `deletePayrollLine` load the line through `ownLine` (`requireCtx()` first, then a lookup scoped by `statement.companyId`), then `draftStatement` for the DRAFT check. Never read a record before the guard.
- **Owner and Manager are one group.** A Manager can create Managers and manage other Managers. Nobody can change, disable, reset or delete the Owner or themselves (`manageableUser`, `deleteMember`: `team.cannotChangeSelfOrOwner`). `setUserRole` accepts only `ASSIGNABLE_ROLES` (`MANAGER`, `SUPERVISOR`, `EMPLOYEE`); OWNER is never assignable.
- **`saveMember`.** Form fields `hourlyRate`/`perJob` map to `hourlyCostCents`/`perJobCents` (errors are mapped back). New members are always active and get `runOnboarding` (does nothing unless `Company.trainingAutoOnboarding` is on). On edit, the linked login's role follows the position only when that user is not an admin. Setting the profile inactive disables the linked login and deletes its sessions, unless that login is the OWNER or the signed-in admin themselves (the profile still becomes inactive; the login stays); re-activating the profile does not re-enable the login (`setUserActive` does).
- **An active field login always has an active profile.** `setUserActive` with `active=true` also reactivates the linked worker profile (`cleaner.active`) in the same transaction, because `requireWorker` does not check the profile.
- **The demo workspace never gains password logins.** In an `isDemo` company `createManager`, `createLogin` and, through `manageableUser`, `setUserRole`, `setUserActive` and `resetUserPassword` return `demo.readonlyAccount` (its logins are shared by every visitor; see the company README).
- **"Email taken" is rate limited.** `createLogin` and `createManager` share the key `team-email:<companyId>` (20 per hour) (`bookings.tooMany`) before the global email lookup, so it can't be used as an unlimited "who has an account" lookup.
- **Field roles need a worker profile.** `setUserRole` to SUPERVISOR/EMPLOYEE creates a `Cleaner` if the user has none (then `runOnboarding`) or updates its `position`; switching to MANAGER keeps the `cleanerId`. `createLogin` needs an existing profile without a login (`team.hasLogin`) and derives the role from `position`.
- **Logins.** Emails are lower-cased and checked globally (`validation.emailTaken`); temporary passwords need 8+ characters and are hashed with `hashPassword`; new logins, new Managers and resets set `mustChangePassword: true`. Disabling a login and resetting a password delete the user's `Session` rows. New users get the company's `defaultLocale`.
- **History is kept.** `deleteMember` deactivates (profile, login, sessions; toast `team.deactivated`) instead of deleting when the member has crew assignments, payroll statements or COMPLETED training; otherwise it deletes the login, the member's notifications and the profile.
- **One pay formula everywhere (`jobPay`).** An admin override (`payOverrideCents`) always wins (basis `OVERRIDE`). `PER_JOB` = flat `perJobCents`; `PERCENT` = `round(priceCents * payPercent / 100)`; anything else is hourly: `round(hourlyCostCents * minutes / 60)` with stopwatch minutes when > 0, else the scheduled `durationMin` (basis `TIMED` vs `SCHEDULED`). `workedMinutes` counts a running interval up to now. Payroll generation, `/team`, `/team/[id]`, the crew-pay rows of `/schedule/[id]` (computed in its `page.tsx`, shown by `CrewPay`), `loadJob`/`listMyEarnings` (`src/features/jobs`) and the labor figure in `src/features/billing/finance.ts` all call it, so a change here changes every pay number at once.
- **Never pay a job twice.** `generatePayroll` takes COMPLETED jobs of the company dated within the period and skips every (worker, job) pair that already has a `PayrollLine` in any statement, whatever its status; the unique key `[cleanerId, appointmentId]` is the database backstop. Statements are created one per worker inside one interactive transaction (all or none). Deleting a DRAFT statement deletes its lines, so those jobs become payable again. Line descriptions are the service name or `invoices.cleaningService` in the admin's language at generation time.
- **Statement workflow.** `TRANSITIONS`: DRAFT to APPROVED; APPROVED to DRAFT or PUBLISHED; PUBLISHED is final. APPROVED stamps `approvedAt`/`approvedBy`, going back to DRAFT clears them, PUBLISHED sets `publishedAt`. Lines, adjustments and deletion work only on DRAFT (`payroll.locked`); notes can change until PUBLISHED. After every line change `recompute` rebuilds `totalCents` and `minutes` from the lines. Adjustment amounts starting with `-` are deductions. Publishing sends no notification.
- **Worker visibility.** Workers see a statement only once PUBLISHED, and only their own (`listMyStatements`/`loadMyStatement` in `src/features/jobs/job-access.ts`). `PayrollLine.description` is shown to the worker there, so never put customer names or addresses in it. `jobCode` is shown only on the admin `/team/[id]` page.
- **Revalidation.** Team actions revalidate `/team` and/or `/team/[id]` (creating a member and `deleteMember` redirect instead; `resetUserPassword` revalidates nothing). `generatePayroll` revalidates `/team/payroll`; line, adjustment and notes actions `/team/payroll/[id]`; `setStatementStatus` both; `deleteStatement` redirects to `/team/payroll`.

## Connections

- Uses: `src/features/training/assignments.ts` (`runOnboarding`); `src/lib/db.ts`, `src/lib/context.ts` (`requireCtx`), `src/lib/auth.ts` (`hashPassword`), `src/lib/permissions.ts` (`ASSIGNABLE_ROLES`, `isAdminRole`), `src/lib/validation.ts`, `src/lib/format.ts` (`parseMoneyToCents`), `src/lib/action-helpers.ts` (`withToast`).
- Used by: `src/features/jobs` (`job-access.ts`; `crew-pay.tsx` only for `formatMinutes`), `src/features/billing/finance.ts`; routes `/team`, `/team/[id]`, `/team/payroll`, `/team/payroll/[id]`, `/schedule/[id]` (`jobPay`), `/work/jobs/[id]`, `/work/pay`, `/work/pay/[id]` (`formatMinutes`).

## Common changes

- To add a pay type: add it to `PAY_TYPES` (the `payType` enum in `memberSchema` reads it) and a `case` in `jobPay` (`payroll.ts`); if it needs new settings, add them to `Cleaner` in `prisma/schema.prisma` (then `npx prisma db push`) and to `memberSchema`/`data` in `saveMember`; update `MemberForm` in `src/app/(app)/team/team-forms.tsx` and the `payLabel` in `src/app/(app)/team/page.tsx`, add `team.payTypes.<TYPE>` (and a `jobs.basis.<TYPE>` if `jobPay` returns a new basis) to the dictionaries and to `DYNAMIC` in `scripts/check-i18n.ts`; run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To change the statement workflow: edit `TRANSITIONS` and the stamps in `setStatementStatus`, the buttons in `StatementActions` (`src/app/(app)/team/payroll/payroll-forms.tsx`), and the `payroll.status*` keys and `DYNAMIC` entries if a status is added.
- To change what a member's deactivation does: edit `saveMember` and `deleteMember` in `team-actions.ts` together; keep the OWNER and self protections.
