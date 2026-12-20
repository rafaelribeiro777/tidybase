# Company & accounts

Creating a company, signing staff in and out, and the company's own settings. Public visitors use
`/signup` and `/login`. Owners and Managers (the admin group) go through `/onboarding` once and then manage
`/settings`. Every staff role (admins, Supervisors, Employees) can change their own language and password
and sign out everywhere (`/settings?tab=account` for admins, `/work/account` for workers, `/password` when a
change is forced). Customer portal sign-in is not here: see `src/features/portal/portal-auth-actions.ts`.

## Files

| File | Kind | What it does |
|---|---|---|
| `auth-actions.ts` | server actions ("use server") | Public staff auth: `signup` (new `Company` + first `User` in one transaction), `login` (throttled per email+IP and per email), `loginDemo(role)` (demo workspace, no password), `logout`, `setPublicLocale` (locale cookie for signed-out pages). |
| `password-reset.ts` | server-only logic | `createResetToken` / `readResetToken`: encrypted one-hour links, nothing stored; single-use because they carry a fingerprint of the current password hash. |
| `reset-actions.ts` | server actions ("use server") | `requestPasswordReset`, `resetPassword` (public, rate limited) for staff (`/forgot`, `/reset`) and, with a `slug`, portal customers (`/book/[slug]/forgot`, `/reset`). Always answers the same so accounts can't be discovered; the outbox never stores the link. Sign-in pages show the link only when email is configured. |
| `reset-forms.tsx` | client component ("use client") | `ForgotForm`, `ResetForm`. |
| `settings-actions.ts` | server actions ("use server") | Admin settings: `saveBusiness` (profile, logo, currency, timezone, tax, terms), `saveServiceType` / `deleteServiceType`, `saveAddOn` / `deleteAddOn`, `saveDiscounts`, `saveScheduling` (working hours, default duration, recurring horizon, default checklist), `saveLanguageSettings`, `saveAccount`, `completeOnboarding`. Any role: `setUserLocale`, `changePassword`, `signOutEverywhere`. |
| `constants.ts` | pure logic (safe on client and server) | `CURRENCIES` and `TIMEZONES` offered by the settings and onboarding forms. |

## Screens (routes)

- `/signup` — `src/app/(auth)/signup` — public — business sign-up form (`signup-form.tsx`) posting to `signup`.
- `/login` — `src/app/(auth)/login` — public — staff sign-in (`login`); when a company with `isDemo = true` exists, one button per role calls `loginDemo` and a link opens that company's `/book/<slug>/login`.
- `(auth)` layout — `src/app/(auth)/layout.tsx`, `public-language.tsx` — public — sends signed-in staff to `homePath(role)`; the language switcher calls `setPublicLocale`.
- `/onboarding` — `src/app/onboarding` — Owner/Manager — first-run form (`completeOnboarding`); redirects to `/dashboard` once `company.onboarded`. `src/app/(app)/layout.tsx` sends non-onboarded companies here.
- `/settings` — `src/app/(app)/settings` (`settings-forms.tsx`) — Owner/Manager — tabs `business`, `pricing`, `scheduling`, `language`, `account` save through `settings-actions.ts`; tabs `quotes` and `payments` (`portal-settings.tsx`) save through `src/features/portal/portal-admin-actions.ts`; tab `data` shows export links (`/api/export`), integration status and the last 20 `EmailLog` rows. `?tab=team` redirects to `/team`.
- `/password` — `src/app/password` — any staff role whose `mustChangePassword` is set — `PasswordForm` from `src/app/work/account/account-forms.tsx`, posting to `changePassword`.
- `/work/account` — `src/app/work/account` — Supervisor/Employee — language (`setUserLocale`), `changePassword`, `signOutEverywhere`.
- Shells: `src/components/app-shell.tsx` (admin) and `src/app/work/work-shell.tsx` (worker) call `logout` and `setUserLocale`.

## Data

- `Company` — the tenant and most settings: `slug` @unique, `currency`, `timezone`, `defaultLocale`, `workingHours` (JSON string `{"mon":["08:00","17:00"]}`; a missing day = closed), `defaultDurationMin`, `recurringHorizonDays` (30–730 accepted), `frequencyDiscounts` (JSON string with keys `WEEKLY`, `BIWEEKLY`, `MONTHLY`, plus `TRIWEEKLY` written by `saveQuotePricing`; the schema comment shows lower-case keys, the code uses upper case), `taxRatePct` (Float), `paymentTerms` (days), `quoteValidityDays`, `paymentInstructions`, `logoPath` (storage key), `defaultChecklist` (newline-separated; `null` = built-in `defaults.checklist`), `bookingEnabled` (gates portal sign-up on `/book/[slug]`), `onboarded`, `isDemo`.
- `User` — `email` @unique across ALL companies; `role` string `OWNER` | `MANAGER` | `SUPERVISOR` | `EMPLOYEE` (default `OWNER`); `locale`; `active`; `mustChangePassword`; `lastLoginAt`.
- `Session` — `id` is the sha256 of the cookie token (`src/lib/auth.ts`); deleted by `changePassword` and `signOutEverywhere`.
- `ServiceType` — `basePriceCents`, `perBedroomCents`, `perBathroomCents`, `minPriceCents` (Int cents), `perSqftCents` (Float, cents per sq ft), `defaultDurationMin`, `active`, `sortOrder`, `checklist` (newline-separated).
- `AddOn` — `name`, `priceCents`, `active`.
- `completeOnboarding` may also create the first `Cleaner` (name only).

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `settings.*` (returned keys such as `settings.saved`, `settings.deleted`, `settings.serviceDeactivated`, `settings.passwordChanged`, `settings.checklistSynced` with `{count}`), `auth.*`, `onboarding.*` (toast `onboarding.done`), `defaults.*` (names given to the service types and add-ons created at sign-up), `demo.readonlyAccount`, `validation.*`, `common.notFound`. Keys built dynamically on the settings screens and listed in `DYNAMIC` in `scripts/check-i18n.ts`: `settings.tabs.*`, `settings.exportCsv.*`, `email.status.*`, `weekdays.*`, `countries.*`, `frequency.*`, and `pset.tabs.*` (portal dictionaries).

## Rules to keep

- Guards: every admin action calls `requireCtx()` first. `setUserLocale`, `changePassword` and `signOutEverywhere` use `requireMember({ allowPasswordChange: true })` (both refuse in the demo workspace), so any role, including a user who must change their password, can reach them. `auth-actions.ts` is public by design.
- Tenant scoping: company updates use `where: { id: ctx.companyId }`; service types and add-ons use `updateMany`/`deleteMany` with `{ id, companyId }` or a scoped `findFirst` before writing by id (`saveServiceType`, `deleteServiceType`). Keep this for new actions.
- `signup` creates the Company and its User in one `$transaction`; the user gets no explicit role, so the Prisma default `OWNER` applies. Slug = slugified business name + 4 random hex characters; currency `BRL` when the sign-up locale is `pt`, else `USD`; working hours Mon–Fri 08:00–17:00; three service types WITHOUT prices and four add-ons named with `defaults.*` in the sign-up locale (stored as data, never re-translated). Then it redirects to `/onboarding`.
- `login`: in-memory, per-process throttle from `src/lib/auth.ts` with two keys: `<email>|<ip>` (8 failures within 15 minutes) and the lower-cased `<email>` alone (`tooManyAttempts(email, 30)`), so a stranger can't lock the real user out by typing their email from elsewhere; failures count on both, success clears both. The password is checked with `verifyPasswordOrDummy`, so an unknown email takes as long as a known one. Rejects inactive users (`auth.accountDisabled`); redirects to `/password` when `mustChangePassword`, else `homePath(role)`.
- The demo workspace never gains password logins: `login` refuses any user of an `isDemo` company with the generic `auth.invalidCredentials` (they are entered only through `loginDemo`), and `changePassword`, `signOutEverywhere` and `saveAccount`'s email change return `demo.readonlyAccount` there (as do the team login actions in `src/features/team/team-actions.ts`).
- `resetPassword` clears the sign-in lock after a successful reset (staff: `<email>` and `<email>|<ip>`; customer: `c:<companyId>:<email>` and `c:<companyId>:<phone>`, each also with `|<ip>`), so the real owner always has a way back in.
- `loginDemo` signs in WITHOUT a password as one active user with that role (`take: 1`, no ordering) of the first company with `isDemo = true`; unknown roles fall back to `OWNER`. There is no environment guard in this file, so never set `isDemo` on a real company.
- `changePassword` verifies the current password, refuses an unchanged one, deletes ALL the user's sessions, then creates a new one for this device and clears `mustChangePassword`; when the change was required it redirects to `homePath(role)?toast=settings.passwordChanged`.
- `saveAccount` refuses email changes in demo companies (`demo.readonlyAccount`), asks for the current password when the email changes (field `current`: `validation.required` / `auth.wrongPassword`; password resets go to that email, so a borrowed session must not be able to change it) and checks the global email uniqueness (`validation.emailTaken`).
- `saveDiscounts` merges into the stored JSON so keys it does not own (`TRIWEEKLY`) survive. Any code writing `frequencyDiscounts` must do the same.
- Checklists: `saveServiceType` and `saveScheduling` call `syncUpcomingChecklists` (`src/features/jobs/job-access.ts`) only when `sameLabels` says the template really changed; they always revalidate `/settings` and revalidate the `/schedule` layout only when at least one visit was updated. A default checklist identical to the built-in list (in the company language) is stored as `null` so it keeps following `defaultLocale`.
- `deleteServiceType` only deactivates a service used by appointments, quotes or recurring series (`settings.serviceDeactivated`); otherwise it deletes it.
- Form-to-column mapping: `basePrice`/`perBedroom`/`perBathroom`/`minPrice` → `*Cents` (field errors are mapped back to the form names); `perSqft` is typed per sq ft in currency units and stored ×100 as `perSqftCents`; add-on `price` → `priceCents`.
- The currency list exists three times: `CURRENCIES` in `constants.ts` and the `z.enum([...])` in both `businessSchema` and `onboardingSchema` in `settings-actions.ts`. Timezones are validated with `Intl.DateTimeFormat` (`validTimezone`), so any IANA zone is accepted; `TIMEZONES` only fills the select.
- The business-address country select in `src/app/(app)/settings/settings-forms.tsx` has its own inline list; keep it equal to `COUNTRIES` in `src/features/customers/address-fields.tsx`.
- Logo: `saveImage` (`src/lib/storage.ts`: PNG/JPEG, 2 MB, magic bytes checked); the old file is deleted with `deleteFile` when replaced or removed, but only AFTER the company update succeeded (if the update fails, the new upload is deleted instead), so `logoPath` never points at a missing file. The logo is printed on PDFs by `src/features/documents/pdf.ts`.
- Locale changes set the `tb_locale` cookie (`LOCALE_COOKIE`, one year). `setUserLocale` and `saveLanguageSettings` also call `revalidatePath("/", "layout")`; `setPublicLocale` only sets the cookie (the `LanguageSwitcher` in `src/components/language-switcher.tsx` calls `router.refresh()` after every change). `saveLanguageSettings` sets the admin's own `locale` plus the company `defaultLocale` and `bookingEnabled`.
- `completeOnboarding` writes everything in one `$transaction` (company profile, `onboarded = true`, the user's locale, `basePriceCents` from fields `price_<serviceTypeId>`, optional first cleaner) and redirects to `/dashboard?toast=onboarding.done`.

## Connections

- Uses: `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/context.ts` (`requireCtx`, `requireMember`, `getPublicLocale`), `src/lib/permissions.ts` (`ROLES`, `homePath`), `src/lib/validation.ts`, `src/lib/action-helpers.ts` (`zLocale`), `src/lib/storage.ts`, `src/lib/dates.ts` (`WEEKDAY_KEYS`, `isTime`), `src/lib/i18n/config.ts`, `src/lib/i18n/translate.ts`, `src/features/jobs/job-access.ts` (`checklistLabels`, `checklistTemplate`, `sameLabels`, `syncUpcomingChecklists`).
- Used by: routes `src/app/(auth)`, `src/app/onboarding`, `src/app/(app)/settings`, `src/app/work/account`, `src/app/password` (through `account-forms.tsx`); `src/components/app-shell.tsx`, `src/app/work/work-shell.tsx`.

## Common changes

- To add a company setting: add the column to `Company` in `prisma/schema.prisma` and run `npx prisma db push`; add the field to the zod schema and `data` of the matching action in `settings-actions.ts` (e.g. `businessSchema` / `saveBusiness`); add the input in `src/app/(app)/settings/settings-forms.tsx`; add `settings.*` keys in en/es/pt; run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To add a currency: add it to `CURRENCIES` in `constants.ts` and to the `currency` `z.enum` in both `businessSchema` and `onboardingSchema` in `settings-actions.ts`.
- To change what a new company starts with: edit `signup` in `auth-actions.ts` (and the `defaults.*` keys in all three main dictionaries).
- To add a settings tab: extend `TABS` in `src/app/(app)/settings/page.tsx` and render its body there, add `settings.tabs.<tab>` in en/es/pt and to the `settings.tabs.*` line of `DYNAMIC` in `scripts/check-i18n.ts`, then run the i18n check.
