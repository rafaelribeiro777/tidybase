# Routes (`src/app`)

Next.js App Router screens and API handlers. The folder path is the URL: `(app)` and `(auth)` are route groups (no URL segment), `[id]` / `[slug]` / `[...key]` are dynamic segments. Pages fetch data through `src/features/<feature>/` and `src/lib/`; in the tables below a feature name such as `billing` means `src/features/billing`. Moving or renaming a route folder changes its URL and breaks every link, redirect and `revalidatePath` that names it (and stored `Notification.link` values), so screens stay here even though their logic lives in `src/features`.

## How access works

- `src/middleware.ts` only checks that a cookie exists. Public prefixes (`/login`, `/signup`, `/forgot`, `/reset`, `/api/health`, the brand files `/brand/`, `/icon`, `/apple-icon`, `/opengraph-image`, `/book`, `/api/files`, `/api/geocode`, `/api/public`, `/api/portal`, `/_next`, `/favicon`, matched with `startsWith`) pass; `/portal` needs `tb_customer` (else redirect to `/book/<tb_portal slug>/login` or `/login`); everything else needs `tb_session` (else redirect to `/login`).
- Real checks happen in the layouts, in each non-public page (and its `generateMetadata`) and in each API handler: `requireCtx` / `requireMember` / `requireWorker` / `getCtx` / `getMember` from `src/lib/context.ts`, and `requireCustomer` / `getCustomer` from `src/features/portal/customer-auth.ts`. A layout's guard does not protect the server actions a page calls; each action guards itself.
- The root `layout.tsx` sets the font, `globals.css`, the title template and `<html lang>`, but no providers; each area mounts `Providers` (`src/components/providers.tsx`) itself. `/` (`page.tsx`) redirects a signed-in staff member to `homePath(role)`, anyone else to `/login`.

## Admin app (`(app)` group): Owners and Managers

`(app)/layout.tsx` calls `requireCtx()` (Supervisors/Employees go to `/work`), sends a company with `onboarded = false` to `/onboarding`, computes the sidebar badges and renders `AppShell`. Every page calls `requireCtx()` again.

| URL | Folder | Who (guard) | Features |
|---|---|---|---|
| `/dashboard` | `(app)/dashboard` | Owner/Manager (`requireCtx`) | scheduling, billing, customers, messaging |
| `/customers` | `(app)/customers` | Owner/Manager (`requireCtx`) | customers |
| `/customers/new` | `(app)/customers/new` | Owner/Manager (`requireCtx`) | customers |
| `/customers/[id]` | `(app)/customers/[id]` | Owner/Manager (`requireCtx`) | customers, portal |
| `/customers/[id]/edit` | `(app)/customers/[id]/edit` | Owner/Manager (`requireCtx`) | customers |
| `/schedule` | `(app)/schedule` | Owner/Manager (`requireCtx`) | scheduling |
| `/schedule/new` | `(app)/schedule/new` | Owner/Manager (`requireCtx`) | scheduling, customers, sales |
| `/schedule/[id]` | `(app)/schedule/[id]` | Owner/Manager (`requireCtx`) | scheduling, jobs, team, customers, portal |
| `/schedule/[id]/edit` | `(app)/schedule/[id]/edit` | Owner/Manager (`requireCtx`) | scheduling, jobs, customers, sales |
| `/schedule/routes` | `(app)/schedule/routes` | Owner/Manager (`requireCtx`) | scheduling, customers |
| `/requests` | `(app)/requests` | Owner/Manager (`requireCtx`) | sales (direct `db` queries), portal |
| `/requests/[id]` | `(app)/requests/[id]` | Owner/Manager (`requireCtx`) | sales, portal, customers, messaging (`localizeMessages`) |
| `/quotes` | `(app)/quotes` | Owner/Manager (`requireCtx`) | sales (direct `db` queries; also the legacy `BookingRequest` tab) |
| `/quotes/new` | `(app)/quotes/new` | Owner/Manager (`requireCtx`) | sales, customers |
| `/quotes/[id]` | `(app)/quotes/[id]` | Owner/Manager (`requireCtx`) | sales, documents, customers |
| `/quotes/[id]/edit` | `(app)/quotes/[id]/edit` | Owner/Manager (`requireCtx`) | sales, customers |
| `/quotes/requests/[id]` | `(app)/quotes/requests/[id]` | Owner/Manager (`requireCtx`) | sales (legacy `BookingRequest`), documents, customers |
| `/invoices` | `(app)/invoices` | Owner/Manager (`requireCtx`) | billing |
| `/invoices/new` | `(app)/invoices/new` | Owner/Manager (`requireCtx`) | billing, sales |
| `/invoices/[id]` | `(app)/invoices/[id]` | Owner/Manager (`requireCtx`) | billing, portal, documents, customers |
| `/invoices/[id]/edit` | `(app)/invoices/[id]/edit` | Owner/Manager (`requireCtx`) | billing, sales |
| `/supplies` | `(app)/supplies` | Owner/Manager (`requireCtx`) | supplies |
| `/supplies/new`, `/supplies/[id]/edit` | `(app)/supplies/new`, `(app)/supplies/[id]/edit` | Owner/Manager (`requireCtx`) | supplies |
| `/team` | `(app)/team` | Owner/Manager (`requireCtx`) | team |
| `/team/[id]` | `(app)/team/[id]` | Owner/Manager (`requireCtx`) | team, training |
| `/team/payroll`, `/team/payroll/[id]` | `(app)/team/payroll`, `(app)/team/payroll/[id]` | Owner/Manager (`requireCtx`) | team |
| `/team/training` (+ `/courses`, `/courses/[id]`, `/onboarding`) | `(app)/team/training/...` | Owner/Manager (`requireCtx`) | training |
| `/messages` | `(app)/messages` | Owner/Manager (`requireCtx`) | messaging |
| `/messages/[userId]` | `(app)/messages/[userId]` | Owner/Manager (`requireCtx`) | messaging |
| `/messages/customers/[id]` | `(app)/messages/customers/[id]` | Owner/Manager (`requireCtx`) | messaging |
| `/notifications` | `(app)/notifications` | Owner/Manager (`requireCtx`) | messaging |
| `/settings` | `(app)/settings` | Owner/Manager (`requireCtx`); `?tab=team` redirects to `/team` | company, sales, scheduling, supplies, billing, portal, customers |

## Staff sign-in, onboarding and password

| URL | Folder | Who (guard) | Features |
|---|---|---|---|
| `/login` | `(auth)/login` | Public; `(auth)/layout.tsx` sends a signed-in member (`getMember`) to `homePath(role)` | company (`login`, `loginDemo`) |
| `/signup` | `(auth)/signup` | Public (same layout) | company (`signup`) |
| `/onboarding` | `onboarding` | Owner/Manager (`requireCtx`); goes to `/dashboard` once onboarded | company (`completeOnboarding`) |
| `/password` | `password` | Any staff member (`requireMember({ allowPasswordChange: true })`); goes to `homePath(role)` unless `mustChangePassword` | company (`changePassword` via `work/account/account-forms.tsx`) |

## Worker app (`/work`): Supervisors and Employees

`work/layout.tsx` calls `requireWorker()` (admins go to `/dashboard`; users without a worker profile go to `/login` with a toast) and renders `work/work-shell.tsx`. Every page calls `requireWorker()` again and scopes its queries to the worker (`jobScope(m)`, `m.cleanerId`, the worker's own message thread).

| URL | Folder | Who (guard) | Features |
|---|---|---|---|
| `/work` | `work` | Supervisor/Employee (`requireWorker`) | jobs, scheduling |
| `/work/jobs/[id]` | `work/jobs/[id]` | Supervisor/Employee (`requireWorker`; `loadJob` matches assigned jobs only) | jobs, team, customers |
| `/work/pay`, `/work/pay/[id]` | `work/pay`, `work/pay/[id]` | Supervisor/Employee (`requireWorker`) | team, jobs |
| `/work/training`, `/work/training/[id]` | `work/training`, `work/training/[id]` | Supervisor/Employee (`requireWorker`) | training, messaging |
| `/work/messages` | `work/messages` | Supervisor/Employee (`requireWorker`) | messaging, jobs |
| `/work/messages/customers/[id]` | `work/messages/customers/[id]` | Supervisor only (`requireWorker`, then `group !== "SUPERVISOR"` redirects to `/work/messages`) | messaging |
| `/work/account` | `work/account` | Supervisor/Employee (`requireWorker`) | company (`setUserLocale`, `changePassword`, `signOutEverywhere`) |

## Customer side (`/book/[slug]` and `/portal`)

`book/[slug]/layout.tsx` loads the company by slug (404 if unknown) and uses the public locale. `portal/layout.tsx` calls `requireCustomer()`, which accepts only a customer session; every portal page calls it again and scopes queries to `c.companyId` / `c.customerId`, mostly through `src/features/portal/portal-data.ts`.

| URL | Folder | Who (guard) | Features |
|---|---|---|---|
| `/book/[slug]` | `book/[slug]` | Public (`getCustomer` only to show portal links) | portal |
| `/book/[slug]/login` | `book/[slug]/login` | Public | portal (`loginCustomer`, `loginDemoCustomer`) |
| `/book/[slug]/register` | `book/[slug]/register` | Public | portal, customers |
| `/portal` | `portal` | Customer (`requireCustomer`) | portal, messaging, customers |
| `/portal/quote` | `portal/quote` | Customer (`requireCustomer`) | portal, customers |
| `/portal/quotes/[id]` | `portal/quotes/[id]` | Customer (`requireCustomer`) | portal, sales, customers |
| `/portal/schedule`, `/portal/schedule/[id]` | `portal/schedule`, `portal/schedule/[id]` | Customer (`requireCustomer`) | portal, customers |
| `/portal/messages` | `portal/messages` | Customer (`requireCustomer`) | portal, messaging |
| `/portal/payments` | `portal/payments` | Customer (`requireCustomer`) | portal, billing |
| `/portal/profile` | `portal/profile` | Customer (`requireCustomer`) | portal, customers |
| `/portal/notifications` | `portal/notifications` | Customer (`requireCustomer`) | portal, messaging |

## API handlers (`api/**/route.ts`, GET only)

Handlers answer 401/403/404 instead of redirecting (but without any `tb_session` cookie the middleware redirects non-public API paths to `/login` before the handler runs). `/api/portal/*` is public in the middleware, so those handlers check the session themselves.

| URL | Folder | Who (guard) | Features |
|---|---|---|---|
| `/api/export?format=json` or `?format=csv&entity=` | `api/export` | Owner/Manager (`getCtx`) | none (direct `db` queries) |
| `/api/invoices/[id]/pdf`, `/api/quotes/[id]/pdf` | `api/invoices/[id]/pdf`, `api/quotes/[id]/pdf` | Owner/Manager (`getCtx`) | documents |
| `/api/photos/[id]` | `api/photos/[id]` | Staff (`getMember` + `scopeOf(role, "checklistsPhotos")` + `assertJobAccess`) | jobs |
| `/api/training/files/[versionId]/[itemId]` | `api/training/files/[versionId]/[itemId]` | Staff (`getMember`): admins of the company, or a worker assigned that version | training |
| `/api/files/[...key]` | `api/files/[...key]` | Public: company logos only (`readFile` key pattern) | none (`src/lib/storage.ts`) |
| `/api/health` | `api/health` | Public: `{ ok }`, 503 when the database is unreachable | none |
| `/api/geocode?q=&country=` | `api/geocode` | Public, no session check; 100 lookups per 10 minutes per IP (429 above) | customers |
| `/api/portal/photos/[id]` | `api/portal/photos/[id]` | Admin of the company (`getCtx`) or the customer (`getCustomer` + `requestScope`) | portal |
| `/api/portal/avatar/[accountId]` | `api/portal/avatar/[accountId]` | The account's customer (`getCustomer`) or an admin of the company (`getCtx`) | portal |
| `/api/portal/attachments/[messageId]` | `api/portal/attachments/[messageId]` | Verified customer of the conversation, an admin, or the conversation's supervisor | portal |
| `/api/portal/documents/[kind]/[id]` | `api/portal/documents/[kind]/[id]` | Customer (`getCustomer`): sent quotes; invoices only when verified and SENT/PAID | portal, documents |

## Colocated route components

- Files other than `page.tsx`, `layout.tsx` and `route.ts` are not routes; they hold components used only by that screen, e.g. `(app)/schedule/appointment-form.tsx` (shared by `/schedule/new` and `/schedule/[id]/edit`), `(app)/customers/customer-form.tsx`, `(app)/quotes/quote-form.tsx`, `(app)/invoices/invoice-form.tsx`, `(app)/settings/settings-forms.tsx`, `(app)/team/training/training-forms.tsx`, `portal/quote/quote-wizard.tsx`, and the shells `work/work-shell.tsx` and `portal/portal-shell.tsx`. Most are `"use client"` and call Server Actions from `src/features/*/*-actions.ts`.
- Cross-route imports exist: `password/page.tsx` imports `PasswordForm` from `work/account/account-forms.tsx`; `book/[slug]/layout.tsx` imports `PublicLanguageSwitcher` from `(auth)/public-language.tsx`; `(app)/team/[id]/page.tsx` imports `../training/training-forms`; `src/features/billing/invoice-loaders.ts` imports the `InvoiceCustomer` type from `(app)/invoices/invoice-form.tsx`. Update them if you move those files.
- A component reused by more than one feature's screens belongs in `src/features/<feature>/` (or `src/components/` if feature-agnostic), not here.

## Rules to keep

- Page files export only the default component and `metadata` / `generateMetadata`; call the guard in both.
- Some pages write on render: `/dashboard` and `/schedule` call `ensureGenerated` (recurring visits); `/customers/[id]` and `loadJob` (used by `/schedule/[id]` and `/work/jobs/[id]`) write a home-access audit entry when the property has home-access data, and `loadJob` creates the visit's checklist from its template on first open while it is SCHEDULED or IN_PROGRESS (`ensureChecklist`); `/notifications`, `/portal/notifications`, `/work/training`, `/requests/[id]`, `/portal/quotes/[id]`, `/portal/messages` and the thread pages `/messages/[userId]`, `/work/messages` (`openThread`), `/messages/customers/[id]`, `/work/messages/customers/[id]` (`openStaffConversation`) mark items read; `/work/training/[id]` moves an `ASSIGNED` assignment to `IN_PROGRESS`; every page that shows a message thread may save translations after the response (`localizeMessages`).
- Never load customer names, addresses or money in `/work` screens beyond what `src/features/jobs/job-access.ts` selects for the role.

## Common changes

- To add an admin screen: create `src/app/(app)/<name>/page.tsx` calling `requireCtx()` in the page and in `generateMetadata`, put queries and actions in `src/features/<feature>/`, add a `NAV` entry in `src/components/app-shell.tsx`, then run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To add a worker screen: create `src/app/work/<name>/page.tsx` calling `requireWorker()`, scope every query by `m.cleanerId` / `jobScope(m)`, add it to `NAV` in `src/app/work/work-shell.tsx` (keys `work.nav.*`, listed in `DYNAMIC` in `scripts/check-i18n.ts`).
- To add a portal screen: create `src/app/portal/<name>/page.tsx` calling `requireCustomer()` and read data through `src/features/portal/portal-data.ts`.
- To add an API handler: create `src/app/api/<path>/route.ts`, start with `getCtx()` / `getMember()` / `getCustomer()` and return a status code when access fails; add the prefix to `PUBLIC_PREFIXES` in `src/middleware.ts` only if it must work without a staff cookie.
