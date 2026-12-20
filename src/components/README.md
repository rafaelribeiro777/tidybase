# Shared UI components (`src/components`)

The feature-agnostic UI kit used by every screen: layout primitives, the client form layer that talks to Server Actions, toasts, the confirmation dialog, the provider stack mounted by each layout, the admin app shell and the language selector. Admins, workers, customers and public visitors all see these pieces. Feature-specific components do not belong here: they live in `src/features/<feature>/` (e.g. `src/features/scheduling/appointment-card.tsx`), and route-only components sit next to their `page.tsx` in `src/app/`.

## Files

| File | Kind | What it does |
|---|---|---|
| `ui.tsx` | server component (no directive; also usable from client components) | Presentational primitives: `cn` (clsx), `PageHeader`, `Card`, `buttonClass` with `btnVariants` / `btnSizes`, `LinkButton`, `Badge` and type `BadgeTone` (gray, green, gold, orange, red, ink), `EmptyState`, `Stat`, `Tabs` (link tabs), `DL`, `Table` with the `th` / `td` class strings, `Notice`. No hooks or browser APIs. |
| `form.tsx` | client component ("use client") | The Server Action form layer: `ActionForm`, `ActionButton`, `SubmitButton`, inputs `Input`, `Select`, `Textarea`, `Checkbox`, `Label`, `FieldError`, plus `FormErrors` (error context for self-managed forms) and `useFormCtx`. |
| `logo.tsx` | presentational (server or client) | `Logo` (`tone="light"` original, `tone="dark"` the monochromatic logo in cream for black backgrounds), `LogoMark` (honeycomb only, same `tone`), `Honeycomb` (fine-line background ornament), `CompanyMark` (a cleaning company's own logo or initial). Files in `public/brand`. |
| `toast.tsx` | client component ("use client") | `ToastProvider` / `useToast` (toasts auto-dismiss after 5 s; the close button's `aria-label` is `common.close`, so `ToastProvider` must stay inside `I18nProvider`) and `FlashToast`, which shows `?toast=<key>&tone=<tone>` after a redirect and removes both params from the URL with `router.replace`. |
| `confirm-dialog.tsx` | client component ("use client") | `ConfirmDialog`: in-app modal rendered with a portal into `document.body`, used instead of `window.confirm()` (some embedded/mobile browsers block it). Escape cancels; the confirm button is focused; `danger` uses the danger button style. |
| `providers.tsx` | client component ("use client") | `Providers`: `I18nProvider` (locale, messages, currency) + `ToastProvider` + `FlashToast` inside `Suspense` (it reads `useSearchParams`). |
| `app-shell.tsx` | client component ("use client") | `AppShell`: the admin sidebar / mobile drawer with the hard-coded `NAV` list, badge counts, `LanguageSwitcher` bound to `setUserLocale`, user and role footer, `logout` form and demo banner. |
| `language-switcher.tsx` | client component ("use client") | `LanguageSwitcher`: `<select>` over `LOCALES` / `LOCALE_NAMES`; calls the `onChange(locale)` it is given, then `router.refresh()`. |
| `copy-button.tsx` | client component ("use client") | `CopyButton`: copies `value` with the Clipboard API and falls back to `window.prompt`. |

## Brand and color

The palette lives in `tailwind.config.ts` and comes from the logo: black, gold `#D6AC56` and cream `#F6F3EB`.

| Token | Use it for |
|---|---|
| `ink` | Black surfaces: primary buttons, admin sidebar, worker header, own chat bubbles, today's date |
| `cream` | The page background (set in `globals.css`); cards stay white |
| `brand-500` | The logo's gold: active-item markers, counters (with `text-ink`), progress, text on `ink` |
| `brand-600` | Icons and focus outlines on light backgrounds |
| `brand-700` | Links. `brand-800` / `900`: text on `brand-50` / `100` |
| `gray-*` | Warm neutrals. Readable text needs `gray-500` or darker |

- **Never use gold (`brand-500` or lighter) for text on a light background**: the contrast is about 2:1. Text needs 4.5:1.
- On black, always use the cream monochromatic logo with the hollow honeycomb (`tone="dark"`), also for the browser icons.
  On cream or white, use the full-color logo.
- The teal of the sparkles appears only inside the full-color logo. Don't add blue, teal or violet to the interface.
- Status colors: green = done or paid, `orange` = needs attention, red = problem or cancelled, `gold` = active or sent,
  `ink` = final or special, gray = neutral. Always show the status text too. Warnings use `orange-*`, not `amber-*`, so
  they don't look like the brand gold.
- Customer pages (`/book`, `/portal`) and PDFs lead with the cleaning company's identity (`CompanyMark`); the Tidybase logo is
  only a small footer signature there.
- Use the logo files unchanged: no recoloring, stretching or effects. Originals are in `brand/original`. The browser icons are
  `src/app/favicon.ico`, `icon.svg` and `apple-icon.png`; `src/app/(auth)/opengraph-image.png` is the link preview.

## The Server Action contract (ActionForm / ActionButton)

- A Server Action used here has the signature `(prev: ActionResult | null, fd: FormData) => Promise<ActionResult>`; `ActionResult` comes from `src/lib/validation.ts`. Both components wrap it in React 19 `useActionState`.
- `ActionForm` submits manually (`preventDefault`, `new FormData(form, submitter)`, `startTransition`) instead of `action=`, so React does not clear typed values when the server returns errors. The submitter's `name` / `value` is included, so several `SubmitButton`s can share one form. The form is `noValidate`: validation happens on the server.
- When a result arrives: if it has a `message`, it is toasted as `t(message, messageVars)` with `tone`, or `success` / `error` from `ok` (`silent` hides only the success toast). On `ok`: optional `resetOnSuccess`, then `onSuccess(result)`. On errors: the first field in `errors` gets focus.
- Field errors: `ActionForm` puts `errors` and `pending` in a context; `Input`, `Select`, `Textarea` and `FieldError` read `errors[name]` and translate it, so every key in `errors` must match an input `name` (prefixed names such as `np_street` included). `Checkbox` shows no error. Forms that submit themselves (the portal quote wizard in `src/app/portal/quote/quote-wizard.tsx`) wrap their inputs in `FormErrors`.
- `SubmitButton` disables itself and shows a spinner while `pending`.
- Hidden inputs inside a `space-y-*` container get the `hidden` attribute too (`<input type="hidden" hidden …>`): Tailwind's `space-y` skips `[hidden]` elements, so they don't add a blank gap above the first visible field.
- `ActionButton` is a plain `type="button"` (not a `<form>`), so it can sit inside another form. It builds `FormData` from its `fields` prop, toasts the result `message`, calls `onSuccess` on `ok` and displays no field errors, so actions used with it should return a `message`. With `confirm` (already translated text) it opens `ConfirmDialog` first; `variant="danger"` makes the dialog's confirm button red.
- An action may also finish with `redirect(withToast(path, key))` (`src/lib/action-helpers.ts`): the page navigates and `FlashToast` shows the key.

## Flash toasts (`?toast=`)

- Any URL with `?toast=<i18nKey>&tone=success|error|info` shows a toast on load, then the two params are removed. Only a key that exists in the dictionaries is shown: if `t(key)` returns the key itself (unknown text), no toast appears, so a link can't display arbitrary words as an official message. A `tone` other than `error` or `info` becomes `success`. Used by `withToast` redirects and by `requireWorker` (`/login?toast=auth.noWorkerProfile&tone=error`).
- `FlashToast` works only under `Providers`; every layout that renders pages mounts `Providers` itself: `src/app/(app)/layout.tsx`, `src/app/(auth)/layout.tsx`, `src/app/book/[slug]/layout.tsx`, `src/app/portal/layout.tsx`, `src/app/work/layout.tsx`, plus the pages `src/app/onboarding/page.tsx` and `src/app/password/page.tsx`. The root layout does not.

## Translations

- Keys used here: `common.cancel`, `common.confirm` (dialog), `common.copy`, `common.copied`, `common.close`, `settings.language`, `auth.signOut`, `nav.*`, `nav.openMenu`, `requests.nav`, `notif.nav`, `demo.banner` (all in `src/messages/<lang>.json` or `src/messages/portal/<lang>.json`).
- `form.tsx` and `toast.tsx` translate keys that come from Server Actions or the URL, so those keys are only checked by `scripts/check-i18n.ts` where they are written (`.ts` action files, `toast=` strings).
- `AppShell` stores nav keys in the `NAV` array, not in literal `t("...")` calls, so the checker does not see them there; `nav.supplies`, `nav.team` and `nav.messages` are listed in `DYNAMIC` for that reason.

## Rules to keep

- Keep this folder feature-agnostic. Exception: `app-shell.tsx` imports the server actions `logout` (`src/features/company/auth-actions.ts`) and `setUserLocale` (`src/features/company/settings-actions.ts`). New feature UI goes in `src/features/<feature>/`.
- `ui.tsx` has no `"use client"` and is imported by server and client components: no hooks, state or browser APIs there.
- `AppShell` is not role-filtered: it is rendered only by `src/app/(app)/layout.tsx`, whose `requireCtx()` admits only Owners/Managers. The worker shell (`src/app/work/work-shell.tsx`) and portal shell (`src/app/portal/portal-shell.tsx`) are separate. The `/quotes` item also matches `/bookings`, a path with no route.
- `AppShell` badge counts are computed in `src/app/(app)/layout.tsx` (pending `BookingRequest`, unread staff + customer-conversation messages, `NEW` quote requests, unread `ADMIN` notifications); keep the `badges` prop type and the layout in sync.
- `LanguageSwitcher` does not persist anything itself: callers pass `setUserLocale` (staff), `setPublicLocale` (`src/app/(auth)/public-language.tsx`) or `setCustomerLocale` (portal shell).
- Never use `window.confirm()`; use `ActionButton confirm=` or `ConfirmDialog`.
- Show server messages through `ActionResult.message` / `errors` keys, never pre-translated strings: `form.tsx` translates them.

## Connections

- Uses: `src/lib/validation.ts` (type `ActionResult`), `src/lib/i18n/client.tsx`, `src/lib/i18n/config.ts`, `src/features/company/auth-actions.ts` and `src/features/company/settings-actions.ts` (`app-shell.tsx` only), `lucide-react`, `clsx`.
- Used by: nearly every route under `src/app/`, most feature components in `src/features/*` (e.g. `src/features/jobs/job-ops.tsx`, `src/features/messaging/customer-chat.tsx`, `src/features/customers/customer-picker.tsx`), and `src/lib/status.ts` (type `BadgeTone`). `useToast` is used directly by `src/app/(app)/schedule/routes/route-board.tsx` and `src/app/portal/quote/quote-wizard.tsx`; `CopyButton` by `src/app/(app)/quotes/page.tsx` and `src/app/(app)/requests/page.tsx`.

## Common changes

- To add an admin sidebar item: add `{ href, key, icon, match }` to `NAV` in `app-shell.tsx` and the key to all three dictionaries; if the key is not also used as a literal `t("...")` elsewhere, add it to `DYNAMIC` in `scripts/check-i18n.ts`; for a badge, extend the `badges` prop and compute it in `src/app/(app)/layout.tsx`; run `npx tsx scripts/check-i18n.ts`.
- To add a form input: read `useFormCtx().errors[name]` for the error border and render `<FieldError name={name} />`, like `Input` in `form.tsx`.
- To add a one-click action with confirmation: `<ActionButton action={myAction} fields={{ id }} confirm={t("ns.confirmKey")} variant="danger">`, with `myAction` returning an `ActionResult` that has a `message`.
- To add a badge colour: add it to `badgeTones` in `ui.tsx` (this widens `BadgeTone`), then use it in the tone maps in `src/lib/status.ts`; run `npm run typecheck`.
