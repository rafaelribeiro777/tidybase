# Translations (`src/messages`)

Every string a person sees exists in English (`en`), Spanish (`es`) and Portuguese (`pt`). Code never
hard-codes visible text: it calls `t("namespace.key", vars)` or returns a message key from a server action,
and the key is translated for the reader. Staff see their own `User.locale`. Customers see the portal in
their `CustomerAccount.locale`; their PDFs and document emails use `Customer.locale`, and notification
emails prefer the account's locale. Signed-out pages use `getPublicLocale()` in `src/lib/context.ts`
(cookie `tb_locale`, then the browser's `Accept-Language`, else `en`).

## Files

| File | Contents |
|---|---|
| `en.json`, `es.json`, `pt.json` | Main dictionary: admin app, worker app, sign-in, settings, documents (`pdf.*`, `emailTemplates.*`) and shared enums (`status.*`, `frequency.*`, `countries.*`, `weekdays.*`, `roles.*`). |
| `portal/en.json`, `portal/es.json`, `portal/pt.json` | Customer portal and the portal-related admin screens: `portal.*`, `requests.*`, `qdoc.*`, `estimate.*`, `notif.*` (admin and customer kinds), `pset.*`, `cadmin.*`, `convo.*`, plus a few keys inside main namespaces (`dashboard.attention.*`, `messages.cannotInitiate`, `work.accessClosed`, `work.accessConfidential`). |
| `training/en.json`, `training/es.json`, `training/pt.json` | Training & development: `training.*`, `notif.worker.*`, `notif.admin.trainingCompleted`, `work.nav.training`, `validation.documentType`, `validation.documentSize`. |

All three languages must have exactly the same keys; the check below enforces it.

## How they are merged

- `src/lib/i18n/config.ts` imports the nine files statically and builds `MESSAGES[locale] = deepMerge(deepMerge(main, portal), training)`. Objects merge recursively, so one namespace may be split across files (`notif`, `work`, `dashboard`, `messages`, `validation` are). A leaf key must live in ONE file only; the check reports a key defined twice as `DUPLICATE`.
- `Messages` is the type of the merged English files (`typeof en & typeof enPortal & typeof enTraining`).
- `createTranslator(locale)` (`src/lib/i18n/translate.ts`) resolves dotted keys, falls back to English and then to the key itself (a missing string never crashes a page), and replaces every `{name}` with `vars.name`.
- Server code gets `t` from the guards (`ctx.t`, `m.t`, `c.t`) or calls `createTranslator(customerLocale)` for customer-facing text. Client components get it from `useT()` / `useI18n()` (`src/lib/i18n/client.tsx`); each layout passes the whole merged `MESSAGES[locale]` to `Providers` (`src/components/providers.tsx`), which hands it to `I18nProvider`.

## Key conventions

- Keys are dotted paths: a top-level namespace per area, camelCase leaf names (`settings.checklistSynced`). Enum values are leaf keys equal to the stored string, usually UPPER_CASE (`status.quote.SENT`, `portal.areas.KITCHEN`, `roles.MANAGER`), so they can be built as `` t(`status.quote.${q.status}`) ``.
- Errors and toasts are keys, never text: actions return `{ message: "settings.saved" }` or `{ errors: { email: "validation.email" } }` (`fail()` in `src/lib/validation.ts` adds `common.fixErrors`), and redirects carry `?toast=<key>` via `withToast` (`src/lib/action-helpers.ts`).
- Plurals use the "(s)" style, no plural rules: `"{count} job(s)"`, `"{count} limpieza(s) próxima(s)"`.
- Placeholders are `{name}` and must be the same set in every language for a key. `emailText` always provides `{company}`. Notification parameters whose name ends in `Date`, `Time` or `Cents` are formatted before substitution (`renderNotification` in `src/features/messaging/notify.ts`), e.g. `{totalCents}` shows as money.
- `routes.*` is the route-planning namespace (`/schedule/routes`), not URL routes.
- PDFs use standard Helvetica fonts: characters outside Windows-1252 print as `?` (`src/features/documents/pdf.ts`). Keep `pdf.*` and `emailTemplates.*` texts free of emoji and exotic symbols.

## Top-level namespaces

| Namespace | File | Used by |
|---|---|---|
| `nav`, `common` | main | `src/components/app-shell.tsx`, page titles; `common.*` everywhere |
| `validation` | main + training | `src/lib/validation.ts`, `src/lib/action-helpers.ts`, `src/lib/storage.ts`, all feature actions |
| `auth`, `onboarding`, `settings`, `defaults`, `demo`, `weekdays` | main | `src/features/company` and its screens (`defaults.checklist` also in `src/features/jobs/job-access.ts`; `settings.saved` is reused as a toast elsewhere) |
| `dashboard` | main + portal | `src/app/(app)/dashboard` |
| `schedule`, `appointments`, `recurrence`, `frequency` | main | `src/features/scheduling`; `recurrence` / `frequency` also through `describeRecurrence` in `src/lib/status.ts` |
| `status` | main | `src/lib/status.ts` users: scheduling, sales, billing, documents |
| `customers`, `properties`, `address`, `countries` | main | `src/features/customers` (also the quote and appointment forms, PDFs) |
| `quotes`, `bookings` | main | `src/features/sales` |
| `booking` | main | no code reference found (old public booking form) |
| `invoices`, `payments` | main | `src/features/billing` |
| `supplies` | main | `src/features/supplies` |
| `team`, `payroll`, `roles` | main | `src/features/team`; `roles.*` also in shells, jobs, messaging, login |
| `jobs` | main | `src/features/jobs` |
| `messages` | main + portal | `src/features/messaging` (`messages.placeholder` / `send` also in `src/features/sales/request-thread.tsx`) |
| `routes` | main | `src/features/scheduling` route planning; `routes.ai.*` also in `src/features/sales/quote-ai.ts` |
| `work` | main + portal + training | worker app `src/app/work`; `work.accessClosed` / `accessConfidential` in `src/features/customers/home-access-card.tsx` |
| `email` | main | `src/lib/email.ts`, `src/features/documents/email-history.tsx`, send actions in sales and billing, `/settings` outbox |
| `pdf`, `emailTemplates` | main | `src/features/documents` (`pdf.*` labels are also reused by several admin and portal pages, e.g. `/invoices/[id]`) |
| `portal` | portal | `src/features/portal`, `/book/*`, `/portal/*`; also customers (`portal.access.*`), sales (`portal.areas`, `portal.cleaningTypes`, `portal.thread`) |
| `requests`, `qdoc`, `estimate` | portal | `src/features/sales` (`qdoc.duration` / `qdoc.terms` also in `src/features/documents/documents.ts`) |
| `notif` | portal + training | `src/features/messaging/notify.ts` (`notif.<audience>.<kind>.title` / `.body`), `/notifications`, `src/features/training` |
| `pset` | portal | `/settings` quotes and payments tabs, `src/features/portal/portal-admin-actions.ts` |
| `cadmin` | portal | admin panels for portal data: `src/features/portal`, `/customers/[id]`, `/schedule/[id]`, `/invoices`, `/requests` |
| `convo` | portal | `src/features/messaging` (customer conversations) |
| `training` | training | `src/features/training`, `src/features/team`, `/team/training/*`, `/work/training` |

## The check script

Run `npx tsx scripts/check-i18n.ts` after every text change (exit code 1 on problems; `--used` prints the keys it found in code). It merges each `<lang>.json` with every `src/messages/<folder>/<lang>.json` and reports:

- `MISSING <file>: <key>` — a key used in code is absent from a language, or a key of `en.json` is absent from another language;
- `EXTRA <file>: <key>` — a key exists in a language but not in English;
- `PLACEHOLDERS <file>: <key>` — the `{...}` placeholders differ from English;
- `DUPLICATE <file>: <key>` — the same key is defined in the main file and in a subfolder file.

It finds used keys from: literal `t("...")` / `ctx.t("...")` calls in all `.ts`/`.tsx` files; string literals starting with one of its known namespaces (`validation`, `auth`, `common`, `email`, `appointments`, `customers`, `properties`, `quotes`, `invoices`, `bookings`, `supplies`, `settings`, `onboarding`, `demo`, `team`, `payroll`, `jobs`, `messages`, `work`, `routes`, `portal`, `requests`, `qdoc`, `estimate`, `notif`, `pset`, `cadmin`, `convo`, `dashboard`, `training`) in `.ts` files and in `src/lib`; `toast=<key>` anywhere; and the `DYNAMIC` list. It does NOT report unused keys.

Add a key to `DYNAMIC` when the check cannot see it: keys built with template strings (`` `status.invoice.${s}` ``, `` `notif.${audience}.${kind}.title` ``, `` `emailTemplates.${kind}.body` ``), keys written as plain strings in `.tsx` files (e.g. `dashboard.attention.*` in `src/app/(app)/dashboard/page.tsx`), and keys assembled from stored data (notification kinds such as `quoteReady` become `notif.customer.quoteReady.title` / `.body`). Each `DYNAMIC` line lists the enum values next to the key pattern, so it must change whenever the enum changes (for example `COUNTRIES` in `src/features/customers/address-fields.tsx` ↔ `countries.*`).

## Add a key

1. Choose the file that already holds the namespace (main, `portal/` or `training/`, see the table above). Portal and training text lives in its subfolder.
2. Add the key at the same path in all three languages, with the same `{placeholders}` and the "(s)" plural style.
3. Use it with `t("ns.key", vars)`, return it as `message` / `errors`, or pass it to `withToast`.
4. If the key is built dynamically or stored as a plain string in a `.tsx` file, add it (or its enum values) to `DYNAMIC` in `scripts/check-i18n.ts`.
5. Run `npx tsx scripts/check-i18n.ts` and `npm run typecheck`.

## Add a language

1. Create `src/messages/<code>.json`, `src/messages/portal/<code>.json` and `src/messages/training/<code>.json` with exactly the keys of the English files.
2. In `src/lib/i18n/config.ts`, import the three files and add the code to `LOCALES`, `LOCALE_NAMES`, `LOCALE_TAGS` (BCP-47 tag for `Intl` formatting) and `MESSAGES`.
3. Add the language to `ALL` in `src/features/training/training-templates.ts` and to `WORDS` in `src/features/messaging/language.ts` (both typed `Record<Locale, ...>`, so the typecheck fails until you do; in `language.ts` also extend the `score` object and the hard-coded `["en", "es", "pt"]` loop in `detectLanguage`), despite the comment in `config.ts` saying nothing else needs to change.
4. Review locale-specific defaults, such as the sign-up currency in `signup` (`src/features/company/auth-actions.ts`: `BRL` for `pt`, else `USD`).
5. Run `npm run typecheck` and `npx tsx scripts/check-i18n.ts` (the check picks up the new files by name automatically).
