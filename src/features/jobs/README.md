# Jobs

Doing the work on a visit: the role-aware job loader and access check, the job stopwatch, the per-visit
to-do checklist (lazy template snapshot, hand edits, template sync), job photos, per-job crew pay overrides,
and a worker's own earnings and published pay statements. Admins (Owner/Manager) use the job tools on
`/schedule/[id]`; Supervisors and Employees use them in the worker app (`/work`, `/work/jobs/[id]`,
`/work/pay`, `/work/pay/[id]`, and job references in `/work/messages`). Customers never reach this folder.
`job-access.ts` is the only loader of job data for the worker app and is security-critical.

## Files

| File | Kind | What it does |
|---|---|---|
| `job-access.ts` | server-only data access/logic | Access: `jobScope(m)`, `jobCapabilities(m)`, `assertJobAccess(m, id)` (throws `FORBIDDEN`). Checklist core: `checklistLabels`, `checklistTemplate`, `ensureChecklist`, `mergeChecklist`, `sameLabels`, `replaceChecklist`, `dropTemplateChecklists`, `syncUpcomingChecklists`. Loaders: `listWorkerJobs`, `loadJob` (+ type `JobDetail`), `listMyEarnings`, `listMyStatements`, `loadMyStatement`. |
| `job-actions.ts` | server actions ("use server") | `startTimer`, `stopTimer`, `completeJob`, `deleteTimeEntry`, `toggleChecklistItem`, `addChecklistItem`, `deleteChecklistItem`, `uploadPhotos`, `deletePhoto`, `setCrewPay`. Private `guard(permission, appointmentId)` and `refresh(id)`. |
| `job-ops.tsx` | client component ("use client") | `JobStopwatch` (start/pause/finish; `admin` prop shows time-entry delete), `JobChecklist` (tick; add/delete items when `caps.manageChecklist`), `JobPhotos` (gallery from `/api/photos/[id]`, upload form). Input is `JobDetail`. |
| `crew-pay.tsx` | client component ("use client") | `CrewPay`: each crew member's computed pay (amount, hours, basis) with a fixed-pay form posting `setCrewPay`; type `CrewPayRow`. No role check inside: render it only on admin pages. |

## Screens (routes)

- `/schedule/[id]` — `src/app/(app)/schedule/[id]` — admins — `loadJob(ctx, id)`, then `HomeAccessCard`, `JobStopwatch admin`, `CrewPay` (rows computed in the page with `jobPay`), `JobChecklist`, `JobPhotos`.
- `/schedule/[id]/edit` — `src/app/(app)/schedule/[id]/edit` — admins — uses `checklistTemplate` and `sameLabels` to show the visit's list (or the template) and an "outdated" badge.
- `/work` — `src/app/work` — Supervisor, Employee — `listWorkerJobs(m, today - 7, today + 21)`: own jobs; address line, full address and stop number only for Supervisors.
- `/work/jobs/[id]` — `src/app/work/jobs/[id]` — Supervisor, Employee (assigned jobs only) — `loadJob`: `JobStopwatch` first (only when `caps.stopwatch`), then address card or `work.addressHidden`, home access, job details with crew first names, own pay, checklist (progress bar, 44px rows), photos.
- `/work/pay` — `src/app/work/pay` — Supervisor, Employee — `listMyEarnings` (last 30 days) and `listMyStatements`, shown as phone-friendly lists (no tables).
- `/work/pay/[id]` — `src/app/work/pay/[id]` — Supervisor, Employee — `loadMyStatement` (own, PUBLISHED only).
- `/work/messages` — `src/app/work/messages` — Supervisor, Employee — `jobScope` limits which job a message may reference.
- `/api/photos/[id]` — `src/app/api/photos/[id]/route.ts` — staff with `checklistsPhotos` — serves a job photo after `assertJobAccess`.

## Data

- `ChecklistItem`: `appointmentId`, `label`, `done`, `doneAt`, `doneById`, `doneByName` (first name), `sortOrder`; index on `appointmentId`, no unique key.
- `Appointment.checklistCustomized` (Boolean, default false): the list was edited by hand, so template changes no longer replace it.
- `TimeEntry`: one row per start/stop interval (`startedAt`, `endedAt` null = running, `startedById`, `companyId`).
- `JobPhoto`: `key` (storage key), `kind` `BEFORE | AFTER | ISSUE`, `uploadedById`, `uploadedByName`, `companyId`.
- `AppointmentCleaner.payOverrideCents` (cents; null = the worker's normal pay settings), written by `setCrewPay`.
- `Appointment.status`: `startTimer` moves SCHEDULED to IN_PROGRESS; `completeJob` sets COMPLETED and `completedAt`.
- Read, owned elsewhere: `Cleaner` pay settings and `PayrollStatement`/`PayrollLine` (`src/features/team`), `HomeAccess` (`src/features/customers/home-access.ts`). `loadJob` writes `AuditLog` rows through `logHomeAccessView`.

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `jobs.*` (labels and toasts such as `jobs.notActive`, `jobs.checklistIncomplete`, `jobs.photosUploaded`, `jobs.paySaved`), `work.*` (worker pages), `status.appointment.*`, `roles.*`, `defaults.checklist` (built-in template text, read in the company's `defaultLocale`), plus `auth.forbidden`, `common.*`, `validation.*`. Keys built dynamically and listed in `DYNAMIC` of `scripts/check-i18n.ts`: `jobs.kind.${kind}` (`JobPhotos`), `jobs.basis.${basis}` (`CrewPay`, `/work/jobs/[id]`), `roles.${position}` (`CrewPay`), `status.appointment.${status}`.

## Rules to keep

- **Row scope.** Every job query for a member goes through `jobScope(m)`: admins get `{ companyId }`; a member without `cleanerId` matches nothing (`id: "__none__"`); everyone else only matches appointments where `cleaners.some.cleanerId = m.cleanerId`. `assertJobAccess`, `listWorkerJobs`, `loadJob` and `listMyEarnings` all use it. Never load appointments for a worker without it.
- **Role-aware column selection.** `jobCapabilities(m)` derives `seeAddress` (`customerAddresses`), `stopwatch`/`complete` (`jobStopwatch`), `checklistPhotos`, `manageChecklist` (= `m.isAdmin`), `seeCustomer`, `seeAllPay` from `src/lib/permissions.ts`. `listWorkerJobs` and `loadJob` pick the Prisma `select` from it: for Employees the property `select` has no street/unit/city/state/zip at all (only `id`, or bedrooms/bathrooms/size/pets/access notes in `loadJob`); Supervisors get address columns, and only for their assigned jobs. `routeOrder`, `addressLine`, `fullAddress` and `address` are null without `seeAddress`. Customer name and contact columns are never selected in this file. When adding a field, put it in the `select` only for roles allowed to see it; filtering after the query is not enough.
- **Money and people.** `priceCents` is read only to compute percentage pay (`loadJob` reads it in a separate `priceRow` query; `listMyEarnings` selects it) and is never returned. `myPay` is computed only for `m.cleanerId` when that worker is on the crew; other workers' pay settings are never loaded. Workers get crew first names only.
- **Home access.** `loadJob` decrypts `HomeAccess` (`readHomeAccess`) for admins always, and for assigned workers (Employees included) only while the job is SCHEDULED or IN_PROGRESS (`homeAccessHidden` otherwise). The legacy `property.accessInstructions` fills `entry` when the encrypted data has none. Each view (only when there is something to show) is audited with `logHomeAccessView` (deduplicated per actor and property for 10 minutes). Rendering a job page therefore writes to the database.
- **Action guard.** `guard(permission, id)` = `requireMember()` + `scopeOf(role, permission) !== false` + `assertJobAccess`; failures return `auth.forbidden` (no throw, no redirect). `jobStopwatch` (start, stop, complete): admins and Supervisors on assigned jobs, not Employees. `checklistsPhotos` (tick, upload, delete own photo): every role on assigned jobs. `employeeManagement` (`setCrewPay`): admins only. `addChecklistItem`/`deleteChecklistItem` also require `m.isAdmin`; `deleteTimeEntry` is admin-only and company-scoped; `deletePhoto` allows admins or the uploader. Items and photos are looked up by id first and then authorized through their `appointmentId`: never write before `guard` passes. `guard` is a thin wrapper over `guardJob(permission, id, opts)`, which returns `{ m }` or `{ denied }`.
- **Finished jobs are read-only for workers.** `toggleChecklistItem`, `uploadPhotos`, `deletePhoto` and `stopTimer` call `guardJob(..., { activeOnly: true })`: a Supervisor or Employee is refused with `jobs.notActive` unless the job is SCHEDULED or IN_PROGRESS, so the checklist, photo evidence and stopwatch of a COMPLETED, CANCELLED or SKIPPED job can't be changed from the field. Admins can still correct finished jobs. Any new worker-facing job write must use `activeOnly` too.
- **Stopwatch and completion.** `startTimer` refuses COMPLETED/CANCELLED/SKIPPED jobs, opens an entry only if none is running, and moves SCHEDULED to IN_PROGRESS. `completeJob` requires SCHEDULED or IN_PROGRESS and zero unticked items (`jobs.checklistIncomplete` with `count`), then in one batch transaction closes running entries and sets COMPLETED + `completedAt`. Keep the `remaining > 0` check in `JobStopwatch` in sync (its Finish button is shown only while the job is IN_PROGRESS). `setAppointmentStatus` in `src/features/scheduling` bypasses these checks.
- **Checklist template.** `checklistTemplate(service.checklist, company)` = the service's checklist, else `Company.defaultChecklist`, else `defaults.checklist` in `company.defaultLocale`. `checklistLabels` = one label per line, trimmed, at most 60 items of 200 characters.
- **Lazy snapshot (`ensureChecklist`).** A visit has no `ChecklistItem` rows until it is first opened; `loadJob` calls `ensureChecklist`, which copies the template only while the visit is SCHEDULED or IN_PROGRESS, has no rows and `checklistCustomized` is false (an intentionally empty custom list stays empty; COMPLETED, CANCELLED and SKIPPED visits never get a list copied). There is no unique key, so it serializes itself: inside an interactive transaction it first runs a no-op `updateMany` on the visit row (which takes the write lock and re-checks status/customized), then re-counts the rows before `createMany`. Keep that lock-first order. The edit page shows the template without storing it.
- **`checklistCustomized`.** Set true by `addChecklistItem` and `deleteChecklistItem` (same batch transaction as the item change) and by `saveVisitChecklist` when the labels differ from the template; set false by a reset or a save identical to the template.
- **`replaceChecklist(id, labels, { customized, onlyIfFollowsTemplate })`** runs in one interactive transaction. With `onlyIfFollowsTemplate` it first re-checks `FOLLOWS_TEMPLATE` (status SCHEDULED, not customized, no ticked item) inside the transaction, so a tick or hand edit made a moment earlier is never overwritten. It then reads the existing items, deletes them, recreates rows from `mergeChecklist(labels, existing)` and stores `checklistCustomized`.
- **`mergeChecklist(labels, existing)`**: a task whose text is unchanged (ignoring case and spacing) keeps its tick and who/when, even if it moved; new or reworded tasks start unticked; each old tick is used once.
- **`dropTemplateChecklists(ids)`** deletes the stored items of visits that still match `FOLLOWS_TEMPLATE`, so they copy the new service's template when next opened (`updateAppointment` calls it when the service changes).
- **`syncUpcomingChecklists(companyId, today, scope)`** refreshes visits that are SCHEDULED, dated today or later, not customized, have at least one item and none ticked, for one service (`{ serviceTypeId }`) or for the company default (`{ companyDefault: true }`: no service, or a service whose `checklist` is null or empty). Identical lists are skipped; each replacement uses `onlyIfFollowsTemplate`. Returns the number changed. `src/features/company/settings-actions.ts` calls it only when the template text really changed.
- **Photos.** `uploadPhotos` takes at most 10 non-empty files, kind BEFORE/AFTER/ISSUE (default AFTER), stored with `savePhoto`; it stops at the first file that fails and earlier files stay saved. If the `jobPhoto` row can't be created, the just-saved file is deleted again (no orphan files). `deletePhoto` deletes the row, then the file. Photos are only served through `/api/photos/[id]`.
- **Pay statements.** `listMyStatements`/`loadMyStatement` return only the caller's own PUBLISHED statements; `loadMyStatement` strips a trailing ` · #XXXXXX` job reference from line descriptions. `listMyEarnings` marks `inPayroll` only when the line's statement is PUBLISHED.
- **Revalidation.** Every action calls `refresh(id)` (`/schedule/[id]`, `/work/jobs/[id]`, `/work`); `completeJob` also revalidates `/dashboard`.

## Connections

- Uses: `src/features/team/payroll.ts` (`jobPay`, `workedMinutes`, `formatMinutes`), `src/features/customers/home-access.ts` (`readHomeAccess`, `logHomeAccessView`), `src/features/portal/portal-constants.ts` (`HOME_ACCESS_FIELDS`); `src/lib/db.ts`, `src/lib/context.ts` (`requireMember`, `Member`), `src/lib/permissions.ts` (`scopeOf`), `src/lib/storage.ts` (`savePhoto`, `deleteFile`), `src/lib/format.ts`, `src/lib/i18n/translate.ts`, `src/lib/i18n/client.tsx`, `src/components/form.tsx`, `src/components/ui.tsx`.
- Used by: `src/features/scheduling/appointment-actions.ts` (checklist helpers), `src/features/company/settings-actions.ts` (`syncUpcomingChecklists` and helpers), `src/features/messaging/message-actions.ts` (`assertJobAccess`); routes `/schedule/[id]`, `/schedule/[id]/edit`, `/work`, `/work/jobs/[id]`, `/work/pay`, `/work/pay/[id]`, `/work/messages`, `/api/photos/[id]`.

## Common changes

- To show a new job field to workers: add it to the `select` in `loadJob` (or `listWorkerJobs`) in `job-access.ts`, inside the `caps.seeAddress` branch if it identifies the place, map it into the returned object, then render it in `src/app/work/jobs/[id]/page.tsx`; run `npm run typecheck`.
- To change who may run the stopwatch, tick items or upload photos: edit the `jobStopwatch` / `checklistsPhotos` rows in `src/lib/permissions.ts`; `guard`, `jobCapabilities` and `/api/photos/[id]` all read them.
- To change completion rules: edit `completeJob` in `job-actions.ts` and the `remaining` logic in `JobStopwatch` (`job-ops.tsx`) together.
- To add a photo kind: extend the list in `uploadPhotos` and in `JobPhotos`, add `jobs.kind.<KIND>` to the three main dictionaries and to the `jobs.kind.*` line of `DYNAMIC` in `scripts/check-i18n.ts`; run `npx tsx scripts/check-i18n.ts`.
- To change which ticks survive an edited list: edit `mergeChecklist` in `job-access.ts`.
