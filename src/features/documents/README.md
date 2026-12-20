# Documents

Customer-facing documents: quote and invoice PDFs, the plain-text bodies of document emails, the shared
parser for quote/invoice line items, and the per-document email history. Everything a customer receives is
rendered in the CUSTOMER's language (`Customer.locale`, or the booking request's `locale`), never the
admin's interface language. Owners and Managers (admins) download PDFs from `/quotes/[id]` and
`/invoices/[id]` and see what was emailed; customers download their own sent quotes and issued invoices from
the portal (`/portal/quotes/[id]`, `/portal/payments`). This folder has no screens of its own: it is called
by the sales and billing actions and by the PDF API routes.

## Files

| File | Kind | What it does |
|---|---|---|
| `documents.ts` | server-only data access/logic | `invoicePdf(companyId, id)` and `quotePdf(companyId, id)` load the record (scoped by the given `companyId`) and return `{ bytes, filename, invoice \| quote }` or `null`; `emailText(kind, locale, company, vars)` returns `{ subject, text }` with the company signature appended. |
| `pdf.ts` | server-only data access/logic | `renderDocumentPdf(input: PdfDocInput)`: Letter-size PDF with pdf-lib (logo, company details, bill-to and service address, items table, totals, notes, payment instructions, footer on every page). Type `PdfDocInput`. |
| `line-items.ts` | pure logic (safe on client and server) | `parseItems(raw)` parses and validates the JSON line-item list posted by the quote and invoice forms; type `ParsedItem`. |
| `email-history.tsx` | server component | `EmailHistory({ companyId, relatedType, relatedId })`: async component listing the last 10 `EmailLog` rows of one quote, invoice or booking; calls `requireCtx()` and reads `db`, so it is server-only. |

## Screens (routes)

- `/api/quotes/[id]/pdf` — `src/app/api/quotes/[id]/pdf/route.ts` — Owner/Manager (`getCtx`, 401 otherwise) — `quotePdf(ctx.companyId, id)` served inline, `Cache-Control: private, no-store`.
- `/api/invoices/[id]/pdf` — `src/app/api/invoices/[id]/pdf/route.ts` — Owner/Manager (`getCtx`) — `invoicePdf(ctx.companyId, id)` served inline.
- `/api/portal/documents/[kind]/[id]` — `src/app/api/portal/documents/[kind]/[id]/route.ts` — customer (`getCustomer`) — own quotes only when sent (`sentAt` set, status not `DRAFT`, inside `requestScope`); own invoices only for a verified account and status `SENT` or `PAID`.
- `/quotes/[id]`, `/invoices/[id]`, `/quotes/requests/[id]` — `src/app/(app)/quotes/[id]`, `src/app/(app)/invoices/[id]`, `src/app/(app)/quotes/requests/[id]` — Owner/Manager — render `EmailHistory` with `relatedType` `quote`, `invoice` or `booking`; the quote and invoice pages also have the PDF download link (bookings have no PDF).

## Data

- No model of its own. Reads `Invoice` (items, customer with its oldest property, appointment with its property, company) and `Quote` (items, customer, property, service type, company).
- `EmailLog` (shared with messaging) — written by `sendEmail` in `src/lib/email.ts` for every attempt: `status` `SENT` | `NOT_CONFIGURED` | `FAILED`, `error`, `relatedType` (`quote`, `invoice`, `booking`, `notification`) and `relatedId`. Read by `EmailHistory` and by the data tab of `/settings`.
- Company fields printed: `name`, `street`/`unit`/`city`/`state`/`zip`, `phone`, `email`, `website`, `logoPath`, `currency` (money format); `timezone` decides the displayed status (`todayIn`); `paymentInstructions` only on invoices.
- Money is integer cents. Line amount = `Math.round(quantity × unitPriceCents)` (same as `sumItems` in `src/features/sales/pricing.ts`); the totals rows are built by `invoicePdf` / `quotePdf`, not by `renderDocumentPdf`.

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `pdf.*` (also used as labels by many admin pages: quotes, invoices, requests, payroll, supplies, settings), `emailTemplates.<kind>.subject` / `.body` for `invoice`, `quote`, `bookingReceived`, `bookingConfirmed`, `bookingDeclined`, `ownerNewBooking` (built dynamically; listed in `DYNAMIC`), `status.invoice.*` and `status.quote.*` (dynamic, in `DYNAMIC`), `email.history`, `email.status.*` (dynamic, in `DYNAMIC`), `properties.bedroomsCount` / `bathroomsCount` / `sqftCount`, `common.durationValue`, and `frequency.*` / `recurrence.custom` / `appointments.units.*` through `describeRecurrence`. Portal dictionaries: `qdoc.duration`, `qdoc.terms`. `parseItems` returns `validation.items`, `validation.itemDescription` or `validation.positive`.

## Rules to keep

- No authorization inside `documents.ts` and `pdf.ts`: `invoicePdf` / `quotePdf` trust the `companyId` argument. Callers must pass the guarded tenant: `ctx.companyId` after `requireCtx()` / `getCtx()`, or `c.companyId` after the portal guard AND their own customer/visibility check (as the portal route does before calling them).
- `EmailHistory` filters by its `companyId` PROP, not by `ctx.companyId`; always pass the signed-in company's id. Its `requireCtx()` redirects non-admins, so never render it on worker or portal pages.
- Always render customer documents in the customer's locale: `invoicePdf` / `quotePdf` use `customer.locale`; callers of `emailText` pass `customer.locale` (quotes, invoices) or the booking request's `locale`. Format money with `makeFormatters(locale, company.currency)`.
- Statuses on PDFs are derived with `invoiceStatus` / `quoteStatus` from `src/lib/status.ts` (`OVERDUE`, `EXPIRED`) in the company time zone, not stored values.
- The invoice bill-to address is the customer's OLDEST property (`orderBy createdAt`, archived ones included); the service address is the linked appointment's property.
- `pdf.ts` uses the standard Helvetica fonts, so text is limited to WinAnsi/CP1252: `clean()` turns any other character (emoji, most non-Latin scripts, also line breaks) into `?`, so `wrap()` splits into lines before cleaning. Check new translations with accents or symbols in a real PDF.
- The logo is read with `readFile` (`src/lib/storage.ts`); PNG is embedded as PNG, anything else as JPEG, and an unreadable logo is skipped silently. The items table header is drawn only on the first page; `ensure()` adds a page before an item row or the totals that would not fit. A notes/payment-instructions `block()` is kept together on one page when it fits on one; a block taller than a page starts on a fresh page and is split line by line (`ensure(13)` before each line). A single item row taller than a page still runs off the bottom.
- `parseItems` rules: `kind` `SERVICE` | `ADDON` | `CUSTOM` (default `CUSTOM`), description 1–300 characters, quantity > 0 and ≤ 10000, `unitPriceCents` an integer within ±100,000,000 (negative lines allowed), at least one item and at most 200 (`validation.tooManyItems`). Errors are i18n keys.
- `emailText` always adds `{company}` to the vars and appends a signature (company name, phone, email). The `bookingReceived` and `ownerNewBooking` kinds are currently not called by any code.
- Sending and logging are not done here: `sendEmail` in `src/lib/email.ts` stores every attempt in `EmailLog` and reports `NOT_CONFIGURED` when SMTP is missing; callers (`sendQuote`, `sendInvoice`, `declineBooking`, `sendBookingConfirmation`) decide what a `SENT` result changes.

## Connections

- Uses: `src/lib/db.ts`, `src/lib/context.ts` (`requireCtx` in `EmailHistory`), `src/lib/i18n/translate.ts`, `src/lib/format.ts` (`makeFormatters`), `src/lib/status.ts`, `src/lib/dates.ts` (`todayIn`), `src/lib/storage.ts` (`readFile`), `src/features/customers/geocode.ts` (`formatAddress`), `src/components/ui.tsx`, the `pdf-lib` package.
- Used by: `src/features/sales/quote-actions.ts` (`parseItems`, `quotePdf`, `emailText`), `src/features/sales/booking-actions.ts` (`emailText`), `src/features/billing/invoice-actions.ts` (`parseItems`, `invoicePdf`, `emailText`); routes `src/app/api/quotes/[id]/pdf`, `src/app/api/invoices/[id]/pdf`, `src/app/api/portal/documents/[kind]/[id]`, `src/app/(app)/quotes/[id]`, `src/app/(app)/invoices/[id]`, `src/app/(app)/quotes/requests/[id]`.

## Common changes

- To add a line to the quote PDF: add it to the `notes` array or `meta` in `quotePdf` (`documents.ts`) with a new `pdf.*` key in en/es/pt; run `npx tsx scripts/check-i18n.ts`.
- To change the PDF layout: edit `renderDocumentPdf` in `pdf.ts`; if it needs new data, add it to `PdfDocInput` and pass it from both `invoicePdf` and `quotePdf`.
- To add an email kind: add it to the `kind` union of `emailText`, add `emailTemplates.<kind>.subject` and `.body` to all three main dictionaries and the kind to the `emailTemplates` line of `DYNAMIC` in `scripts/check-i18n.ts`; call `sendEmail` with a `relatedType` so `EmailHistory` can show it.
- To accept another line-item kind: extend the `kind` enum in `line-items.ts`, the `Item` type in `src/app/(app)/quotes/quote-form.tsx`, the `QuoteItem.kind` comment in `prisma/schema.prisma`, and the `quotes.kind.*` keys plus their `DYNAMIC` line. (`InvoiceItem` has no `kind` column; `saveInvoice` drops it.)
