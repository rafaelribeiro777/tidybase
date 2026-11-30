# Customers

The customer CRM: customers, their service addresses (properties), the encrypted Home Access & Special
Instructions of each property, and the address/geocoding helpers used across the app. Owners and Managers
(admins) manage customers on `/customers`, `/customers/new`, `/customers/[id]` and `/customers/[id]/edit`.
Pieces of this folder also appear in the schedule and quote forms (customer/property picker), on the admin
and worker job pages (home access card, maps link), and in the customer portal (address fields, home access
read by the customer).

## Files

| File | Kind | What it does |
|---|---|---|
| `customer-actions.ts` | server actions ("use server") | Admin actions: `saveCustomer` (create or edit; on create it can add a first property from `np_*` fields), `saveProperty` (add/edit), `deleteProperty`, `setCustomerArchived` (archive/restore). |
| `picker-data.ts` | server-only data access/logic | `loadPickerData(companyId)`: non-archived customers (with email, default service, standard price and all their properties), active service types with pricing, active cleaners and add-ons, frequency discounts, `defaultDurationMin` and the `geocoding` flag. Types `PickerData`, `FormCustomer`. |
| `home-access.ts` | server-only data access/logic | Encrypted Home Access storage: `readHomeAccess`, `writeHomeAccess`, `cleanHomeAccess`, `logHomeAccessView` (audit, deduplicated), `hasHomeAccess` (not imported anywhere at the moment). No authorization inside. |
| `geocode.ts` | server-only data access/logic | Mapbox lookups when `MAPBOX_TOKEN` is set: `geocodingAvailable`, `suggestAddresses`, `geocodeAddress`; plus pure helpers `formatAddress` (one line, no country) and `mapsLink` (Google Maps search URL, no unit). Type `AddressSuggestion`. |
| `address-fields.tsx` | client component ("use client") | `AddressFields`: street/unit/city/state/ZIP/country inputs with optional autocomplete through `/api/geocode`; emits `${prefix}lat`, `${prefix}lng`, `${prefix}verified` hidden fields. |
| `customer-picker.tsx` | client component ("use client") | `CustomerPropertyPicker`: pick an existing customer + saved property, or type a new customer (`nc_*`) and/or new address (`np_*`) inline. Type `PropertyFacts`. |
| `home-access-card.tsx` | server component | `HomeAccessCard({ data, hidden, t })`: prominent display of already-decrypted access instructions on a job, or a "closed" notice when `hidden`. No hooks; takes `t` as a prop. Shows no customer name, phone, email or address. |

## Screens (routes)

- `/customers` — `src/app/(app)/customers` (`page.tsx`, `customer-form.tsx`) — Owner/Manager — list with search `?q=` (name, email, phone, any property's street/city/ZIP), `?service=` filter and `?show=archived`. `CustomerForm` posts to `saveCustomer`.
- `/customers/new` — `src/app/(app)/customers/new` — Owner/Manager — create form with active service types, `geocodingAvailable()` and the optional first-property section.
- `/customers/[id]` — `src/app/(app)/customers/[id]` (`page.tsx`, `property-manager.tsx`, `portal-panels.tsx`) — Owner/Manager — profile hub: non-archived properties (`saveProperty` / `deleteProperty`), home access per property (decrypted on each render and logged with `logHomeAccessView` for every property that has data), the last 8 `homeAccess.viewed`/`homeAccess.updated` audit rows, archive/restore, plus portal panels whose actions live in `src/features/portal/portal-admin-actions.ts` (`saveHomeAccessAdmin`, `setCustomerSupervisor`, `confirmAccountLink`, `separateAccount`, `setPortalAccess`, `reviewAddressChange`).
- `/customers/[id]/edit` — `src/app/(app)/customers/[id]/edit` — Owner/Manager — edit form (no first-property section).
- `/api/geocode` — `src/app/api/geocode/route.ts` — public (listed in `PUBLIC_PREFIXES` in `src/middleware.ts`, no session check, because the signed-out `/book/[slug]/register` form uses it) — returns `{ available, suggestions }` from `suggestAddresses`, catching its errors. Rate limit: 100 lookups per 10 minutes per IP (first `x-forwarded-for` entry, so it trusts the proxy to set that header), in an in-process `Map` pruned of expired entries; over the limit it answers 429 with empty suggestions.
- Other users of this folder: `/schedule/new`, `/schedule/[id]/edit`, `/quotes/new`, `/quotes/[id]/edit` (`loadPickerData`, `CustomerPropertyPicker`); `/schedule/[id]` and `/work/jobs/[id]` (`HomeAccessCard` fed by `loadJob`, `mapsLink`); `/book/[slug]/register`, `/portal/profile`, `/portal/quote` (`AddressFields` with prefix `a_`); `/portal/profile` also calls `readHomeAccess`; many pages call `formatAddress`.

## Data

- `Customer` — `companyId`, `name`, `email?`, `phone?`, `locale` (language of the customer's quote/invoice PDFs and document emails; notification emails prefer the portal account's `locale`), `serviceTypeId?` (default service), `standardPriceCents?` (cents), `notes`, `archived`, `status` (`ACTIVE` | `LEAD`; portal sign-ups start as `LEAD`), `supervisorId?`, plan fields `planQuoteId` / `planFrequency` / `planInterval` (set by `respondToQuote` in `src/features/portal/portal-actions.ts`), `preferredFrequency` / `preferredServices` (JSON array) / `servicePreferences` (written by the portal's `savePreferences`).
- `Property` — `companyId`, `customerId`, address (`street`, `unit?`, `city`, `state`, `zip`, `country` default `US`), `lat?`/`lng?`, `verified`, `sizeSqft?`, `bedrooms?`, `bathrooms?` (Float), `accessInstructions?` (legacy plain text), `petsNotes?`, `label?`, `propertyType?`, `floors?`, `isPrimary`, `archived` (replaced by a portal address change; kept for history), `createdByAccountId?`. Properties are also created by `resolveCustomerProperty` (`src/lib/action-helpers.ts`), `materialize` in `src/features/sales/booking-actions.ts` and the portal actions.
- `HomeAccess` — one per property (`propertyId` @unique); `data` is encrypted JSON (`encryptText` / `decryptText` in `src/lib/crypto.ts`); `updatedByType` (`CUSTOMER` | `USER`), `updatedByName`.
- `AddressChange` is shown on `/customers/[id]` but written and reviewed by `src/features/portal`.

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `customers.*`, `properties.*` (including `bedroomsCount` / `bathroomsCount` / `sqftCount` with `{count}`), `address.*`, `countries.*` (built from `COUNTRIES` in `address-fields.tsx`; listed in `DYNAMIC` in `scripts/check-i18n.ts`), `common.*`. Portal dictionaries `src/messages/portal/*.json`: `portal.access.title`, `portal.access.fields.<field>` (built dynamically; in `DYNAMIC`), and `work.accessClosed` / `work.accessConfidential` used by `HomeAccessCard`.

## Rules to keep

- Every action in `customer-actions.ts` calls `requireCtx()` (admins only) and scopes by `companyId`; `saveProperty` also checks that an edited property belongs to the given customer. `serviceTypeId` from the form is re-checked with `ownedServiceTypeId`.
- `loadPickerData`, everything in `home-access.ts` and `geocode.ts` do NO authorization. `loadPickerData` returns customer emails, standard prices and service pricing: use it only on admin pages after `requireCtx()`. It does not filter out archived properties.
- Home access may be read only by: admins (`requireCtx`), the customer for their own property (portal guards, `listMyProperties` on `/portal/profile`), and workers assigned to the job while it is `SCHEDULED` or `IN_PROGRESS` (`loadJob` in `src/features/jobs/job-access.ts`, which also falls back to the legacy `accessInstructions` as `entry`). The caller decides; `HomeAccessCard` must only receive data the caller already authorized.
- Every staff view must call `logHomeAccessView` (audit action `homeAccess.viewed` via `audit` in `src/features/messaging/notify.ts`, at most once per actor and property every 10 minutes). `/customers/[id]` and `loadJob` do this.
- Home access content must never go into notifications, audit details, emails or logs; the portal's `saveMyHomeAccess` audits only the names of changed fields. `cleanHomeAccess` keeps only `HOME_ACCESS_FIELDS` (`src/features/portal/portal-constants.ts`), trimmed and cut to 1000 characters. `readHomeAccess` returns `null` when decryption or parsing fails and hides `_updatedBy` when the customer made the last change.
- `deleteProperty` refuses a property that has appointments (`properties.inUse`).
- `setCustomerArchived` with `archived=true` deactivates all the customer's recurring series and hard-deletes series-generated `SCHEDULED` appointments dated today (`ctx.today`) or later. Restoring does not reactivate the series.
- Form field contract (also parsed by `resolveCustomerProperty` in `src/lib/action-helpers.ts`): `customerMode` / `customerId`, `nc_name` / `nc_email` / `nc_phone` / `nc_locale`, `propertyMode` / `propertyId`, `np_*` address and details. `AddressFields` sends `lat`, `lng`, `verified`, and the server stores them as sent (`addressSchema`), so `verified` is a client hint, not a server check. Any manual edit in the form resets `verified` to false and clears the coordinates.
- `saveCustomer` maps the form field `standardPrice` to `standardPriceCents` (and maps the error back); it creates the first property only when one of street/city/state/ZIP is filled.
- `suggestAddresses` needs at least 4 characters and does not catch network errors (the `/api/geocode` handler does); `geocodeAddress` returns `null` on any error. Both put `MAPBOX_TOKEN` in the request URL: call them only on the server.
- Country lists: `COUNTRIES` in `address-fields.tsx`, the inline list in the business form of `src/app/(app)/settings/settings-forms.tsx`, and the `countries.*` line of `DYNAMIC` must stay equal. `addressSchema` (`src/lib/validation.ts`) enforces 5/9-digit ZIPs only for `US` (3–10 letters, digits, spaces or hyphens otherwise).

## Connections

- Uses: `src/lib/db.ts`, `src/lib/context.ts`, `src/lib/validation.ts` (`addressSchema`, `parseForm`, `formToObject`), `src/lib/action-helpers.ts` (`ownedServiceTypeId`, `propertyDetailsSchema`, `withToast`, `zLocale`), `src/lib/crypto.ts`, `src/features/messaging/notify.ts` (`audit`), `src/features/portal/portal-constants.ts` (`HOME_ACCESS_FIELDS`, `SENSITIVE_ACCESS_FIELDS`), `src/features/sales/pricing.ts` (`parseDiscounts`), `src/components/form.tsx`, `src/components/ui.tsx`.
- Used by: `src/features/jobs/job-access.ts` (`readHomeAccess`, `logHomeAccessView`), `src/features/portal/portal-actions.ts` (`cleanHomeAccess`, `readHomeAccess`, `writeHomeAccess`, `formatAddress`), `src/features/portal/portal-admin-actions.ts` (`cleanHomeAccess`, `writeHomeAccess`), `src/features/scheduling/route-day.ts` (`geocodeAddress`, `formatAddress`), `src/features/documents/documents.ts` (`formatAddress`); the routes listed above.

## Common changes

- To add a customer field: add it to `Customer` in `prisma/schema.prisma` (`npx prisma db push`), to `customerSchema` in `customer-actions.ts`, to `src/app/(app)/customers/customer-form.tsx`, and show it in `src/app/(app)/customers/[id]/page.tsx`; add `customers.*` keys in en/es/pt; run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To add a property detail: add the column to `Property`, the field to `propertyDetailsSchema` in `src/lib/action-helpers.ts` (shared by `saveCustomer`, `saveProperty` and `resolveCustomerProperty`), add `<field>: d.data.<field> ?? null` to the `data` object in `saveProperty` (otherwise clearing the field on edit leaves the old value, because Prisma ignores `undefined`), and the `np_<field>` input in `src/app/(app)/customers/[id]/property-manager.tsx`, `customer-form.tsx` and, if wanted, `customer-picker.tsx`.
- To add a country: add it to `COUNTRIES` in `address-fields.tsx` and to the business-form list in `settings-forms.tsx`, add `countries.<CODE>` to all three main dictionaries and to `DYNAMIC` in `scripts/check-i18n.ts`.
- To add a Home Access field: add it to `HOME_ACCESS_FIELDS` (and to `SENSITIVE_ACCESS_FIELDS` if it is a code or key) in `src/features/portal/portal-constants.ts`, add `portal.access.fields.<f>` and `portal.access.placeholders.<f>` to the portal dictionaries and to the matching `DYNAMIC` line.
