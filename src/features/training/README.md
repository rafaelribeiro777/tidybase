# Training

Training & Development for the team: company courses with versioned content (text, links, private files),
suggested course templates, an optional onboarding program for new team members, assignments with due
dates, and completion records. Owners and Managers (admins) manage everything under `/team/training/*`
and on `/team/[id]`; Supervisors and Employees see and complete only their own assignments in
`/work/training` and `/work/training/[id]`. Nothing is assigned unless the company turned automatic
onboarding on or an admin assigns it.

## Files

| File | Kind | What it does |
|---|---|---|
| `training-actions.ts` | server actions ("use server") | Admin actions. Settings: `saveTrainingSettings`. Courses: `createCourse`, `copyTemplate`, `saveCourse` (versioning), `setCourseActive`, `deleteCourse`. Onboarding program: `saveOnboardingItem`, `removeOnboardingItem`, `moveOnboardingItem`. Assignments: `assignTraining`, `requireLatestVersion`, `assignOnboardingTo`, `updateAssignment`, `removeAssignment`, `recordCompletion`. |
| `training-worker-actions.ts` | server actions ("use server") | `completeTraining`: a Supervisor/Employee completes one of their own assignments. |
| `assignments.ts` | server-only data access/logic | `assignCourse` (assigns a course's current version), `runOnboarding` (applies the onboarding program to one member), `openTrainingCount`, `unreadWorkerNotifications` (currently unused). No guard inside. |
| `training.ts` | pure logic (safe on client and server) | Types `TrainingItem`, `TrainingItemType`, `TrainingRole`; `TRAINING_ROLES`, `parseItems`, `parseRoles`, `assignmentStatus` (derives OVERDUE), `ASSIGNMENT_TONES` (currently unused), `isSafeUrl`. |
| `training-templates.ts` | pure logic (safe on client and server) | Suggested templates inline in en/es/pt: `TEMPLATE_KEYS`, type `TemplateKey`, `getTemplate(key, locale)` (falls back to English), `isTemplateKey`. |

## Screens (routes)

- `/team/training` — `src/app/(app)/team/training` — admins — team progress: open, overdue and recent completions, per-person progress (`assignmentStatus`).
- `/team/training/courses` — `src/app/(app)/team/training/courses` — admins — course list, `NewCourseForm` (`createCourse`), suggested templates (`TEMPLATE_KEYS`, `getTemplate` in the admin's locale, `copyTemplate`).
- `/team/training/courses/[id]` — `src/app/(app)/team/training/courses/[id]` — admins — `CourseEditor` (`saveCourse`), versions, assignments (`AssignForm` → `assignTraining`; `AssignmentActions` → `updateAssignment`, `recordCompletion`, `removeAssignment`), `RequireUpdateForm` (`requireLatestVersion`), `setCourseActive`, `deleteCourse`.
- `/team/training/onboarding` — `src/app/(app)/team/training/onboarding` — admins — `AutoOnboardingToggle` (`saveTrainingSettings`), `OnboardingItemForm` (`saveOnboardingItem`), `OnboardingItemControls` (`moveOnboardingItem`, `removeOnboardingItem`).
- `/team/[id]` — `src/app/(app)/team/[id]` — admins — the member's assignments, `AssignForm`, `assignOnboardingTo`.
- `/work/training` — `src/app/work/training` — Supervisor, Employee — own assignments (to do / completed); marks up to 5 unread worker notifications as read.
- `/work/training/[id]` — `src/app/work/training/[id]` — Supervisor, Employee — the exact assigned version's materials; opening an ASSIGNED assignment sets IN_PROGRESS and `startedAt`; route-local `CompleteTraining` posts `completeTraining`.
- `/work` — `src/app/work` (layout and home) — Supervisor, Employee — nav badge from `openTrainingCount`; banner for open mandatory training.
- `/api/training/files/[versionId]/[itemId]` — `src/app/api/training/files/[versionId]/[itemId]/route.ts` — admins of the company, or a member with an assignment on that version — serves a FILE item (`parseItems`).

## Data

- `TrainingCourse`: `title` (mirrors the current version), `templateKey` (set by `copyTemplate`), `active` (archived courses can't be newly assigned), `currentVersion`.
- `TrainingCourseVersion`: `version`, `title`, `description`, `estimatedMinutes`, `content` (JSON `TrainingItem[]`: `{ id, type: TEXT | LINK | FILE, title, body?, url?, fileKey?, fileName?, fileType? }`), `changeNote`, `createdByName`; `@@unique([courseId, version])`.
- `OnboardingItem`: `courseId`, `required`, `dueDays` (days after assignment), `roles` (JSON array of positions, default both), `sortOrder`; `@@unique([companyId, courseId])`.
- `TrainingAssignment`: `cleanerId`, `courseId`, `versionId` (the exact version), `source` `ONBOARDING | MANUAL | UPDATE`, `required`, `dueDate` (YYYY-MM-DD), `status` `ASSIGNED | IN_PROGRESS | COMPLETED` (OVERDUE is derived, never stored), `assignedByName`, `startedAt`, `completedAt`, `completedByName`, `completionNote`, `sortOrder`. No unique key.
- `Company.trainingAutoOnboarding` (default false). Also writes `Notification` and `AuditLog` rows through `src/features/messaging/notify.ts`.

## Translations

Folder `src/messages/training/{en,es,pt}.json` (deep-merged into each language; a key may exist in only one merged file, or `scripts/check-i18n.ts` reports DUPLICATE): `training.*` (including `training.errors.*`), `notif.worker.{trainingAssigned,trainingUpdated,onboardingAssigned}`, `notif.admin.trainingCompleted`, `work.nav.training`, `validation.documentType`, `validation.documentSize`. Main dictionaries supply `settings.saved`, `validation.*`, `common.notFound`. Keys built dynamically and listed in `DYNAMIC`: `training.statuses.*` (incl. OVERDUE), `training.sources.*`, `training.itemTypes.*`, the notification keys above, `work.nav.*`. Template content is not in the dictionaries: it lives in `training-templates.ts`, typed `Record<Locale, …>`. The `trainingLog.*` strings are `AuditLog.action` identifiers, not dictionary keys.

## Rules to keep

- **Authorization.** Every action in `training-actions.ts` starts with `requireCtx()` and scopes by `ctx.companyId`. `completeTraining` uses `requireWorker()` and only matches the caller's own assignment (`companyId` + `cleanerId: m.cleanerId`); it also requires the posted `acknowledged` checkbox (`training.errors.acknowledge`). `assignments.ts` has no guard: call it only after one. Worker pages query by `cleanerId: m.cleanerId` and never list other people's training.
- **Versions keep history.** `saveCourse` edits the current version in place only if no assignment points at it. Otherwise one interactive transaction creates version `currentVersion + 1`, updates the course, and moves every non-COMPLETED assignment of the course to the new version; COMPLETED assignments keep the version that was completed. Moved people are not notified; asking people who completed an older version to redo it is the manager's decision (`requireLatestVersion`, source `UPDATE`, notification `trainingUpdated`).
- **Completed training is permanent.** `updateAssignment` and `removeAssignment` refuse COMPLETED (`training.completedLocked`); `deleteCourse` archives (`active: false`, `training.archivedInstead`) a course that was ever assigned; `deleteMember` in `src/features/team` deactivates members with completed training. `recordCompletion` and `completeTraining` are idempotent and fill `startedAt` if missing.
- **`assignCourse`.** Only active courses of the company and active members of the company; always the course's current version. Skips a member who already has this version (any status) or any open assignment of the course, so a member has at most one open assignment per course. It checks then creates without a transaction or unique key. Each new assignment notifies the member (`trainingAssigned`, or `trainingUpdated` for `UPDATE`) unless `notify: false`.
- **Onboarding is opt-in.** `runOnboarding` returns 0 unless `Company.trainingAutoOnboarding` is on or `force: true` (`assignOnboardingTo`). It walks `OnboardingItem`s of active courses in `sortOrder`, keeps those whose `roles` include the member's `position`, sets `dueDate` = today in the company time zone + `dueDays`, suppresses per-course notifications and sends one `onboardingAssigned` notification plus a SYSTEM audit entry. It is called when a member is created (`saveMember`) and when `setUserRole` creates a worker profile (`src/features/team/team-actions.ts`).
- **Templates are suggestions.** `copyTemplate` copies a template (in the admin's locale) into the company as an ordinary course with TEXT items and assigns nothing. Templates are never assigned automatically.
- **Course content validation (`saveCourse`).** At most 50 items; item ids must match `^[\w-]{6,64}$` (otherwise a new UUID); title required (cut to 200 characters); TEXT body max 10000 (`validation.tooLong`), LINK/FILE notes cut to 2000; LINK urls must pass `isSafeUrl` (http/https only, also re-checked when rendering on `/work/training/[id]`); FILE items upload `file_<id>` with `saveDocument`, or keep a file only if the same id, type FILE and `fileKey` exist in the current version (`training.errors.fileMissing`), so a form can't point at another course's file. Errors are returned per item as `item_<id>`.
- **Private files.** FILE items are served only by `/api/training/files/[versionId]/[itemId]`: the version's course must belong to the caller's company, and non-admins need an assignment on that exact version.
- **Assigning.** `assignTraining` and `requireLatestVersion` reject a due date before today (`validation.pastDate`); `assignTraining` with `everyone=true` takes all active members, optionally filtered by the posted `roles`. `saveOnboardingItem` needs an active course and at least one role from `TRAINING_ROLES` (`training.errors.roles`) and upserts by `[companyId, courseId]`.
- **Side effects.** Admin actions write audit entries with `audit(...)` (`trainingLog.*`), except `setCourseActive`, `removeOnboardingItem`, `moveOnboardingItem`, `updateAssignment` and `deleteCourse` when it archives instead of deleting; `assignOnboardingTo` is audited by `runOnboarding` only when something was assigned. `completeTraining` audits `trainingLog.completed` and notifies admins (`trainingCompleted`). `refresh()` revalidates the `/team/training` layout, the course page and the `/work` layout; member-specific actions also revalidate `/team/[id]`.

## Connections

- Uses: `src/features/messaging/notify.ts` (`audit`, `notifyWorker`, `notifyAdmins`); `src/lib/db.ts`, `src/lib/context.ts` (`requireCtx`, `requireWorker`), `src/lib/storage.ts` (`saveDocument`), `src/lib/dates.ts` (`addDays`, `todayIn`), `src/lib/validation.ts`, `src/lib/action-helpers.ts` (`withToast`), `src/lib/i18n/config.ts` (type `Locale`).
- Used by: `src/features/team/team-actions.ts` (`runOnboarding`); routes `/team/training`, `/team/training/courses`, `/team/training/courses/[id]`, `/team/training/onboarding`, `/team/[id]`, `/work` (layout), `/work/training`, `/work/training/[id]`, `/api/training/files/[versionId]/[itemId]`; `prisma/demo-training.ts` (`getTemplate`, type `TrainingItem`).

## Common changes

- To add a suggested template: add the key to `TEMPLATE_KEYS` and an entry to each of the `en`, `es` and `pt` objects in `training-templates.ts` (typed `Record<TemplateKey, Template>`, so a missing language fails the typecheck); run `npm run typecheck`.
- To add a material type: extend `TrainingItemType`/`TrainingItem` in `training.ts`, add a branch in `saveCourse` (`training-actions.ts`), the editor in `src/app/(app)/team/training/training-forms.tsx` and the rendering in `src/app/work/training/[id]/page.tsx`, add `training.itemTypes.<TYPE>` to `src/messages/training/*.json` and to `DYNAMIC` in `scripts/check-i18n.ts`; run `npx tsx scripts/check-i18n.ts`.
- To change who receives the onboarding program: edit `runOnboarding` in `assignments.ts` (role filter, due date) and `TRAINING_ROLES` in `training.ts`.
- To change versioning: edit the `inUse` decision and the `updateMany` of open assignments in `saveCourse`; keep COMPLETED assignments on their version.
