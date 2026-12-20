# Billing

Invoices, manually recorded payments, the monthly financial overview and the (not yet implemented)
online payment-provider registry. Only Owners and Managers (admins) use it, on `/invoices`,
`/invoices/new`, `/invoices/[id]`, `/invoices/[id]/edit`, the money cards of `/dashboard` and the payments
tab of `/settings`. Customers see their issued invoices on `/portal/payments`, but those reads and the
"I've sent this payment" flow live in `src/features/portal`. Supervisors and Employees never reach billing.

## Files

| File | Kind | What it does |
|---|---|---|
| `invoice-actions.ts` | server actions ("use server") | `saveInvoice` (create/edit with JSON line items), `sendInvoice` (email with PDF), `markInvoiceSent`, `recordPayment` (money received outside the app), `deletePayment`, `cancelInvoice`, `deleteInvoice`. Private: `refresh(id?)` (revalidation), class `PaymentRefused` (rolls a payment transaction back). |
| `invoice-loaders.ts` | server-only data access/logic | `loadInvoiceCustomers(ctx, includeAppointmentId?)`: non-archived customers with up to 20 completed, not-yet-invoiced visits each, labelled in the customer's language. No auth inside. |
| `finance.ts` | server-only data access/logic | `getFinancials(companyId, today)`: this month's cash revenue, outstanding/overdue/upcoming invoices, estimated labor, expenses and estimated profit. No auth inside. |
| `payments/index.ts` | server-only data access/logic | Provider registry: `PaymentProvider`, `CheckoutRequest`, `PROVIDERS` (only a Stripe stub with `implemented: false`), `providerFor(kind)`, `onlinePaymentsAvailable()`. |

## Screens (routes)

- `/invoices` — `src/app/(app)/invoices` (`page.tsx`) — Owner/Manager — list with status filter and search, plus stat cards from `getFinancials`.
- `/invoices/new` — `src/app/(app)/invoices/new` (+ `../invoice-form.tsx`) — Owner/Manager — `InvoiceForm` posting to `saveInvoice`; `?appointmentId=` prefills customer, job and one line; `?customerId=` preselects.
- `/invoices/[id]/edit` — `src/app/(app)/invoices/[id]/edit` — Owner/Manager — same form; redirects to the detail page for `PAID`/`CANCELLED` invoices.
- `/invoices/[id]` — `src/app/(app)/invoices/[id]` (`page.tsx`, `payment-form.tsx`) — Owner/Manager — preview, send/mark sent/cancel/delete, payment history, `PaymentForm` (`recordPayment`), pending customer payment submissions (confirmed or rejected with `reviewPaymentSubmission` from `src/features/portal/portal-admin-actions.ts`), email history.
- `/api/invoices/[id]/pdf` — `src/app/api/invoices/[id]/pdf` — admins only (`getCtx`) — the PDF from `invoicePdf`.
- `/dashboard` — `src/app/(app)/dashboard` — Owner/Manager — money cards from `getFinancials`.
- `/settings?tab=payments` and `?tab=data` — `src/app/(app)/settings` — Owner/Manager — `providerFor` / `onlinePaymentsAvailable` show whether card methods can be paid online.
- `/portal/payments` — `src/app/portal/payments` — customer (portal) — calls `providerFor` to label card / Apple Pay / in-app methods "not available online yet".

## Data

- `Invoice` — `number` with `@@unique([companyId, number])`, taken from `Company.nextInvoiceNumber` (default 1001); `status` `DRAFT` | `SENT` | `PAID` | `CANCELLED` (`OVERDUE` is derived by `invoiceStatus` in `src/lib/status.ts`: `SENT` and `dueDate < today`); `issueDate`/`dueDate` and `paidAt` are `YYYY-MM-DD` strings, `sentAt` is a DateTime; `subtotalCents`, `discountCents`, `taxCents`, `totalCents`, `paidCents` are integer cents; `taxRatePct` Float; optional `appointmentId`.
- `InvoiceItem` — `description`, `quantity` (Float), `unitPriceCents`, `sortOrder`.
- `Payment` — `amountCents`, `date` (`YYYY-MM-DD`), `method` `CASH` | `CHECK` | `CARD` | `BANK_TRANSFER` | `ZELLE` | `VENMO` | `OTHER`, `source` `MANUAL` (`STRIPE` reserved), `externalId` (for a future provider), `note`.
- Read here but written elsewhere: `Expense` (written by `src/features/supplies`), `PaymentSubmission` and `CompanyPaymentMethod` (written by `src/features/portal`). Company fields used: `nextInvoiceNumber`, `paymentTerms`, `taxRatePct`, `paymentInstructions`, `currency`.

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `invoices.*`, `payments.methods.*`, `status.invoice.*`, `dashboard.*` (money cards), `pdf.*`, `email.*` (send results), `emailTemplates.invoice.*` (through `emailText`), `validation.dueBeforeIssue`, `common.*`. Portal dictionaries `src/messages/portal/*.json`: `cadmin.payment.*` (submission review on `/invoices/[id]`), `portal.payments.*`, `pset.payments.*`, and the `notif.customer.invoiceIssued` / `paymentConfirmed` kinds. Keys built dynamically (listed in `DYNAMIC` in `scripts/check-i18n.ts`): `status.invoice.${s}`, `payments.methods.${m}`, `emailTemplates.${k}.subject|body`, `portal.payments.methods.${k}`, `portal.payments.invoiceStatus.${s}`.

## Rules to keep

- Every action calls `requireCtx()` (admins only) and scopes by `companyId` (`findFirst`/`updateMany`/`deleteMany` with `companyId`). `getFinancials` and `loadInvoiceCustomers` check nothing: callers must call `requireCtx()` first (all current callers do). The `financialReports` permission in `src/lib/permissions.ts` is not checked anywhere in code.
- Invoice numbers: `saveInvoice` increments `nextInvoiceNumber` inside an interactive `$transaction` and uses `nextInvoiceNumber - 1`. Keep that pattern.
- Totals are always recomputed on the server with `invoiceTotals` (`src/features/sales/pricing.ts`: discount clamped to between 0 and the subtotal, tax on subtotal minus discount) from items parsed by `parseItems` (`src/features/documents/line-items.ts`). Editing replaces all items in one transaction.
- `PAID` and `CANCELLED` invoices cannot be edited (`invoices.locked`); an edit may not bring the total below `paidCents` (`invoices.totalBelowPaid`). A linked appointment from another customer, or one already billed on another invoice, is silently dropped (`appointmentId = null`). A negative subtotal is refused (`validation.positive` on `items`). An invoice with payments (`paidCents > 0`) or a `PENDING` `PaymentSubmission` can't be moved to another customer (`invoices.locked` on `customerId`; re-checked in the write's `where`).
- `sendInvoice` moves `DRAFT` to `SENT` (and calls `notifyInvoiceIssued`) only when `sendEmail` returns `SENT`; with SMTP off (`NOT_CONFIGURED`) the invoice stays `DRAFT`. The email states the balance, and both email and PDF use the customer's locale. `markInvoiceSent` only works on `DRAFT` and also calls `notifyInvoiceIssued`.
- `recordPayment` records money received outside the app (`source: "MANUAL"`). It rejects `CANCELLED` invoices (`invoices.locked`) and amounts `<= 0` or above the balance, moves `DRAFT` to `SENT`, sets `PAID` and `paidAt` (the payment date) when fully paid, fills `sentAt` if missing, then calls `notifyPaymentConfirmed`.
- `paidCents` is only ever changed atomically: `recordPayment` (and `reviewPaymentSubmission` in portal) `increment` it inside an interactive transaction and re-check the cap on the row returned by that update (`paidCents > totalCents` or `CANCELLED` throws a local `PaymentRefused` / `ReviewRefused`, which rolls the transaction back); `deletePayment` uses `decrement`. Never write `paidCents` as a value computed from an earlier read. `saveInvoice` and `cancelInvoice` re-check status and `paidCents` in the write's own `where` (`invoices.changedMeanwhile` / `invoices.hasPayments`).
- `deletePayment` turns `PAID` back into `SENT` and clears `paidAt`; in the same transaction it puts a `PaymentSubmission` whose `paymentId` points to the deleted payment back to `PENDING` (clearing `paymentId`, `reviewedAt`, `reviewedByName`) so the manager reviews it again, and it writes a `payment.deleted` audit row. `cancelInvoice` requires `paidCents` 0; `deleteInvoice` only deletes `DRAFT` invoices with `paidCents` 0.
- Never store `OVERDUE`; derive it with `invoiceStatus`.
- Customer notifications go through `src/features/messaging/customer-notify.ts`, which only notifies verified, active portal accounts; `notifyInvoiceIssued` is in-app only.
- No payment provider is implemented: `providerFor` returns null, nothing calls `createCheckout`, nothing is charged or simulated. Card numbers and security codes must never reach this app (hosted checkout only); store only provider IDs (`Payment.externalId`, `Payment.source`).
- `invoice-loaders.ts` imports the `InvoiceCustomer` type from `src/app/(app)/invoices/invoice-form.tsx`; changing that type changes the loader.
- `getFinancials`: revenue is cash basis (`Payment.date` in the month); outstanding/overdue/upcoming use `SENT` invoices (`totalCents - paidCents`), upcoming = due within 14 days (first 5); labor uses `jobPay`/`workedMinutes` from `src/features/team/payroll.ts` over `COMPLETED` visits; profit = revenue − labor − expenses (an estimate).
- Revalidation: every action in `invoice-actions.ts` calls the private `refresh(id?)` (`/invoices/[id]` when an id is known, `/invoices`, `/dashboard`) before returning or redirecting. Use it in new invoice actions too. `reviewPaymentSubmission` (portal) revalidates `/invoices/[id]`, `/invoices` and, through its own `refresh`, `/dashboard`.

## Connections

- Uses: `src/lib/db.ts`, `src/lib/context.ts`, `src/lib/email.ts`, `src/lib/format.ts`, `src/lib/dates.ts`, `src/lib/validation.ts`, `src/lib/action-helpers.ts` (`withToast`), `src/lib/i18n/translate.ts`; `src/features/sales/pricing.ts` (`invoiceTotals`), `src/features/documents` (`parseItems`, `invoicePdf`, `emailText`), `src/features/messaging/customer-notify.ts`, `src/features/team/payroll.ts`, `src/features/portal/portal-constants.ts` (`PaymentMethodKind` type).
- Used by: routes `/invoices*`, `/dashboard`, `/settings`, `/portal/payments`; `src/features/portal/portal-admin-actions.ts` creates `Payment` rows and updates invoices when a payment submission is confirmed.

## Common changes

- To add an invoice field: add the column to `Invoice` in `prisma/schema.prisma` (`npx prisma db push`), add it to `invoiceSchema` and `data` in `saveInvoice`, to `src/app/(app)/invoices/invoice-form.tsx` and the `initial` object in `src/app/(app)/invoices/[id]/edit/page.tsx`, show it in `src/app/(app)/invoices/[id]/page.tsx` and in `invoicePdf` (`src/features/documents/documents.ts`) if printed; add `invoices.*` keys in en/es/pt; run `npm run typecheck` and `npx tsx scripts/check-i18n.ts`.
- To add a manual payment method: add it to the `method` enum in `paymentSchema` (`invoice-actions.ts`) and to `METHODS` in `src/app/(app)/invoices/[id]/payment-form.tsx` (the two lists must match), add `payments.methods.<X>` in en/es/pt and to the `payments.methods` line of `DYNAMIC`.
- To change a dashboard money figure: edit `getFinancials` in `finance.ts`, then its readers `src/app/(app)/dashboard/page.tsx` and `src/app/(app)/invoices/page.tsx`.
- To add an online payment provider: implement `PaymentProvider` in `payments/` (e.g. `stripe.ts`), register it in `PROVIDERS`, and set `implemented: true` only once real checkout and webhook confirmation exist; a caller of `createCheckout` and a webhook route still have to be written.
