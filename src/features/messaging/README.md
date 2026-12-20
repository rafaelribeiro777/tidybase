# Messaging & notifications

Four separate channels live here, and they must not be mixed up:
1. **Internal staff threads** (`Message`): one thread per Supervisor/Employee with "management". Admins
   (Owner/Manager) read and write every thread on `/messages`; a worker sees only their own on `/work/messages`.
2. **Customer ↔ supervisor conversations** (`CustomerConversation`, `CustomerMessage`): the customer writes
   first on `/portal/messages`; admins reply on `/messages?tab=customers`, the assigned Supervisor on
   `/work/messages?tab=customers`. Employees have no access.
3. **In-app notifications** (`Notification`, `notify.ts`) for admins (`/notifications`), customers
   (`/portal`, `/portal/notifications`) and workers (`/work/training`), rendered in the reader's language.
   `notify.ts` also holds `audit()`, the `AuditLog` writer.
4. **Business-to-customer notices** (`customer-notify.ts`): visit confirmed/rescheduled/cancelled, invoice
   issued, payment confirmed, sent only to customers with a verified, active portal account.

**Message translation** applies to channels 1 and 2 and to the quote-request threads (`QuoteRequestMessage`,
shown by `src/features/sales/request-thread.tsx`). Every message is shown in the reader's chosen language
(`User.locale` for staff, the customer account's locale in the portal), with "Translated from … · Show
original". It is always on when `ANTHROPIC_API_KEY` is set. Without a key nothing new is translated (translations already stored are still shown); other messages are shown as written.

## Files

| File | Kind | What it does |
|---|---|---|
| `message-actions.ts` | server actions ("use server") | `sendMessage`: post in a staff thread (optional link to a job). |
| `messages.ts` | server-only data access/logic | `unreadCount(m)` (nav badge), `openThread(m, threadUserId)` (loads the newest 300 messages, `createdAt` descending + `take: 300`, then reversed so they show oldest first; marks the other side's messages read). |
| `message-thread.tsx` | client component ("use client") | `MessageThread`: chat view + composer for staff threads; posts `sendMessage`; Ctrl/Cmd+Enter submits; `router.refresh()` every 20 s. |
| `conversation-actions.ts` | server actions ("use server") | `sendCustomerMessage` (customer side, the only creator of a conversation, optional photo), `replyToCustomer` (staff side, reply only). |
| `customer-conversations.ts` | server-only data access/logic | Staff reads: `staffCustomerUnread(m)`, `listStaffConversations(m)` (max 200), `openStaffConversation(m, id)` (the newest 500 messages, loaded descending and reversed like `openThread`; marks customer messages read). |
| `customer-conversation-list.tsx` | server component | `CustomerConversationList`: staff list of conversations; deliberately no "new conversation" button. `t`/`fmt` come as props. |
| `customer-chat.tsx` | client component ("use client") | `CustomerChat`, `ChatMsg`: chat UI for both sides (`viewer` `customer` or `staff`); action injected via `action` + hidden `fields`; optional `PhotoPicker` attachment; images from `/api/portal/attachments/{messageId}`; refresh every 20 s. |
| `notify.ts` | server-only data access/logic | `notifyAdmins`, `notifyCustomer` (optional email), `notifyWorker`, `renderNotification`, `audit`, types `NotifyParams`, `Actor`. Plain helpers, not server actions. |
| `customer-notify.ts` | server-only data access/logic | `notifyAppointmentConfirmed`, `notifyAppointmentChanged`, `notifyAppointmentCancelled`, `notifyInvoiceIssued`, `notifyPaymentConfirmed`. |
| `language.ts` | pure logic (client and server) | `detectLanguage(text)` → `{ lang, words }` (type `Detection`; free, local en/es/pt guess, `lang` is `null` when unclear), `messageLang(body)` (stored on new messages), `needsTranslation(body, lang, reader)`, `parseTranslations`, type `MessageTranslation`. |
| `translation.ts` | server-only data access/logic | `localizeMessages(kind, rows, readerLocale, isOwn)` (adds `translation`, drops `lang`/`translations`, schedules missing translations with `after()`), `translateForReaders(kind, messageId)` (call right after creating a message), `translationAvailable()`. Claude call: `translateBatch` (model `TRANSLATION_MODEL`, structured output). `kind` is `staff` \| `customer` \| `request`. |
| `translated-body.tsx` | client component ("use client") | `TranslatedBody` (message text in the reader's language + "Translated from X · Show original" toggle, or "Translating…"), `useTranslationRefresh(messages)` (refreshes every 3 s, at most 8 times, while a translation is pending). |

## Screens (routes)

- `/messages` — `src/app/(app)/messages` — Owner/Manager — team tab (every Supervisor/Employee user, last message, unread) and customers tab (`CustomerConversationList`, `showSupervisor`).
- `/messages/[userId]` — `src/app/(app)/messages/[userId]` — Owner/Manager — `openThread` + `MessageThread viewerIsAdmin`; 404 for admin users' ids.
- `/messages/customers/[id]` — `src/app/(app)/messages/customers/[id]` — Owner/Manager — `openStaffConversation` + `CustomerChat viewer="staff"` posting `replyToCustomer`.
- `/work/messages` — `src/app/work/messages` — Supervisor/Employee (`requireWorker`) — own thread; `?job=` links a job only if it is in `jobScope`; Supervisors also get a customers tab.
- `/work/messages/customers/[id]` — `src/app/work/messages/customers/[id]` — Supervisor only (others are redirected) — reply in a conversation opened with them.
- `/portal/messages` — `src/app/portal/messages` — verified customer — `CustomerChat viewer="customer"` posting `sendCustomerMessage`; the page queries the current conversation itself (newest 300 messages, reversed to oldest first, then `localizeMessages`) and marks staff replies read.
- `/notifications` — `src/app/(app)/notifications` — Owner/Manager — last 100 `ADMIN` notifications, all marked read on open.
- `/portal/notifications`, `/portal` — `src/app/portal` — customer — `CUSTOMER` notifications via `renderNotification`; `/work/training` renders `WORKER` notifications.
- `/api/portal/attachments/[messageId]` — verified customer of the conversation, admins of the company, or the conversation's Supervisor.
- Badges: `src/app/(app)/layout.tsx` and `src/app/work/layout.tsx` (`unreadCount` + `staffCustomerUnread`), `/dashboard` attention list.

## Data

- `Message` — `threadUserId` (the non-admin user whose thread it is), `senderId`, `fromAdmin` (management side), `body`, optional `appointmentId`, `readAt` (read by the other side).
- `CustomerConversation` — `customerId`, `supervisorId` (a `Cleaner`; null = the office), `lastMessageAt`. No unique constraint on company + customer + supervisor.
- `CustomerMessage` — `sender` `CUSTOMER` | `SUPERVISOR` | `MANAGER`, `userId`, `senderName` (staff first name), `body`, `attachmentKey`, `readByCustomerAt`, `readByStaffAt`.
- `Notification` — `audience` `ADMIN` | `CUSTOMER` | `WORKER`, `customerId` / `cleanerId`, `kind`, `params` (JSON string), `link`, `readAt`. An `ADMIN` row has one `readAt` shared by all admins.
- `AuditLog` — `actorType` `USER` | `CUSTOMER` | `SYSTEM` | `AI`, `actorId`, `actorName`, `action`, `entityType`/`entityId`, `details` (JSON string), `ip`.
- Translation columns on `Message`, `CustomerMessage` and `QuoteRequestMessage`: `lang` (language of `body`, ISO 639-1, null = not recognized yet) and `translations` (JSON `{ [locale]: text }`; `""` means "already in that language, nothing to show"). `body` is never changed.

## Translations

Main dictionaries: `messages.*` (including the translation labels `messages.translatedFrom` / `translated` / `showOriginal` / `showTranslation` / `translating`; language names come from `Intl.DisplayNames`), `nav.messages`, `work.nav.messages`, `work.messagesSubtitle`, `work.writingAboutJob`, `roles.*`. Portal dictionaries `src/messages/portal/*.json`: `convo.*`, `messages.cannotInitiate`, `portal.messages.*`, `portal.thread.you`, `portal.notifications.*`, `notif.nav|subtitle|empty|openPortal`, `notif.admin.<kind>.*`, `notif.customer.<kind>.*`. Training dictionaries `src/messages/training/*.json`: `notif.worker.<kind>.*` and `notif.admin.trainingCompleted.*`. `renderNotification` builds `notif.${audience}.${kind}.title|body` dynamically: every kind must be in the admin/customer/worker lists of `DYNAMIC` in `scripts/check-i18n.ts`.

## Rules to keep

- Staff threads: `sendMessage` uses `requireMember()`. An admin must send a `threadUserId` of a non-admin user in the same company; a Supervisor/Employee always writes into their own thread whatever the form says. An `appointmentId` is kept only if `assertJobAccess` (`src/features/jobs/job-access.ts`) passes, otherwise silently dropped. `openThread` returns null when a non-admin asks for another thread, and marks messages read as a side effect. Workers see management as one team (`senderName` null); admins see each sender.
- The customer always writes first. `sendCustomerMessage` (guard `customerOrThrow()`, verified accounts only) is the only code that creates a `CustomerConversation`; never add a staff action that starts one or messages a customer first. Attachments are accepted only when `company.customerAttachments` is on (`savePhoto` checks type and size).
- A conversation is found by company + customer + the supervisor from `resolveSupervisor` (`src/features/portal/portal-data.ts`), with find-then-create (not race-safe). When the resolved supervisor changes, the next message starts a new conversation and `/portal/messages` shows only the current one, while the portal unread badge (`customerUnread`) counts staff replies in all of the customer's conversations.
- `replyToCustomer` (`requireMember()`): admins may reply in any conversation of the company, a Supervisor only where `supervisorId === cleanerId`; both are refused (`messages.cannotInitiate`) if the customer has not written yet. Staff names are stored as first names; sender is `MANAGER` for admins, `SUPERVISOR` otherwise.
- `staffScope` in `customer-conversations.ts` decides visibility: admins see all, a Supervisor only their own conversations with at least one customer message, everyone else nothing. Non-admins get the customer's first name + last initial and `customerId: null`; `attachmentKey` is replaced by `hasAttachment`. Keep `staffScope`, the `allowed` check in `replyToCustomer` and `src/app/api/portal/attachments/[messageId]/route.ts` in agreement.
- Notifications store `kind` + JSON `params` and are rendered at display time in the reader's language. `renderNotification` formats params by suffix: `*Date` full date, `*Time` time, `*Cents` money; other strings are shown as stored. Params must never contain home-access instructions or codes.
- `notifyCustomer` with `{ email: true }` renders the text in the account locale (else the customer locale) and sends to the account email if the account is unverified, otherwise to the customer email (account email as fallback); links get `APP_URL` prepended; `sendEmail` keeps it in the outbox when SMTP is off.
- `customer-notify.ts` notifies only when the customer's `CustomerAccount` (looked up by `customerId`) is `verified` and `active`. `notifyAppointmentChanged` does nothing unless date or start time changed; `notifyInvoiceIssued` is in-app only, the others also email. Its lookups by appointment/invoice id are not company-scoped: call them only after the action has authorized the record.
- `audit()` is used by `src/features/customers/home-access.ts`, `src/features/portal`, `src/features/sales` and `src/features/training`. Never put household access content in `details`.
- Message translation:
  - **Creating:** every place that creates a message stores `lang: messageLang(body)`. AI/SYSTEM request
    messages store the request's locale instead. Human messages then call `translateForReaders(kind, id)`,
    which translates into the languages of everyone who can read that conversation: the worker or the
    customer, the assigned Supervisor, and all active Owners/Managers.
  - **Displaying:** every loader that shows a thread passes its rows through `localizeMessages` with the
    reader's locale, and an `isOwn` predicate so readers never see their own messages translated.
    `isOwn` must identify the *person*, not the side: compare the author's user id (`Message.senderId`,
    `CustomerMessage.userId`, `QuoteRequestMessage.userId`) with the reader's, so another Owner/Manager's
    message in a different language is still translated. Older rows with no user id fall back to the
    staff first name (`senderName` / `authorName`). On the customer side, `isOwn` is `sender`/`author === "CUSTOMER"`.
  - **Adding a new message table or thread:** do the same three things: add the `lang`/`translations`
    columns, call `messageLang` + `translateForReaders` on create, and call `localizeMessages` on read.
  - **When translation runs:** only the message text is sent to Claude, never names or contact details.
    Local detection skips the call when the message is already in the reader's language. Short unclear
    messages ("ok", emoji, "📷") are never sent. Unclear texts of 3+ words go to Claude, which also
    recognizes other languages (e.g. French).
  - **Word lists:** the lists in `language.ts` deliberately leave out words that French or Italian also
    use (la, le, con, un, in, on…), so those languages stay "unclear" instead of looking like Spanish.
    The `source_language` Claude returns replaces the stored `lang` when it differs from the local guess.
  - **Failures:** any failed translation of a chunk (API error, refusal, truncated or unparsable answer,
    network error, missing item) is recorded in the in-memory `state.failed`. It isn't retried for 10
    minutes, and the reader sees the original. `markFailed` keeps that map under 5,000 entries (expired
    ones are pruned first, then the oldest). Translations are merged into the JSON inside a
    transaction, so different languages don't overwrite each other.
  - **AI budget:** before each Claude call (one per chunk of up to 20 messages), `run()` checks
    `aiBudgetExceeded(companyId)` (`src/lib/ai-budget.ts`: a shared in-memory cap of
    `AI_CALLS_PER_COMPANY_PER_DAY` Claude calls per company per day, also used by quote estimates,
    request translation and route suggestions). When it is used up, the chunk is marked failed and
    skipped, and readers see the original text.
- Send limits (in memory, `rateLimited` from `src/lib/rate-limit.ts`, answer `bookings.tooMany`): `sendCustomerMessage`
  `cmsg:<accountId>` 30 per hour, checked before the attachment is saved (and the attachment is deleted
  again if the database writes fail); staff `sendMessage` and `replyToCustomer` share `smsg:<userId>`,
  60 per hour.
- Revalidation: `sendMessage` revalidates `/messages`, `/messages/[threadUserId]` and `/work/messages`; the conversation actions revalidate `/portal/messages` and the `/messages` and `/work` layouts.

## Connections

- Uses: `src/lib/db.ts`, `src/lib/context.ts` (`requireMember`, `Member`), `src/lib/permissions.ts` (`isAdminRole`), `src/lib/storage.ts` (`savePhoto`), `src/lib/email.ts`, `src/lib/format.ts`, `src/lib/status.ts` (`describeRecurrence`), `src/lib/i18n/translate.ts`, `src/lib/i18n/config.ts` (`LOCALE_NAMES`, `isLocale`), `src/lib/i18n/client.tsx`, `src/components/form.tsx`, `src/components/ui.tsx`; `@anthropic-ai/sdk` and `after()` from `next/server` (`translation.ts`); `src/features/jobs/job-access.ts` (`assertJobAccess`); `src/features/portal/customer-auth.ts` (`customerOrThrow`), `portal-data.ts` (`resolveSupervisor`), `photo-picker.tsx`.
- Used by: `src/features/billing/invoice-actions.ts`, `src/features/scheduling/appointment-actions.ts` and `src/features/portal/portal-admin-actions.ts` (`customer-notify.ts`); `src/features/portal`, `src/features/sales`, `src/features/training`, `src/features/customers/home-access.ts` (`notify.ts`); `src/features/portal/portal-actions.ts` and `src/features/sales/request-actions.ts` (`messageLang`, `translateForReaders`), `src/features/portal/portal-data.ts` and the routes `/requests/[id]` and `/portal/messages` (`localizeMessages`), `src/features/sales/request-thread.tsx` (`TranslatedBody`, `useTranslationRefresh`); the routes above.

## Common changes

- To add a notification kind: call `notifyAdmins` / `notifyCustomer` / `notifyWorker` with the new `kind` (name params `…Date`, `…Time`, `…Cents` to get formatting), add `notif.<audience>.<kind>.title` and `.body` in en/es/pt (portal dictionaries for admin/customer, training dictionaries for worker), add the kind to the matching list in `DYNAMIC`, then run `npx tsx scripts/check-i18n.ts`.
- To send customers a new business-side notice: add a function in `customer-notify.ts` that returns early unless `portalCustomer(customerId)` passes, then calls `notifyCustomer`; call it from the action after authorization.
- To change who may see or answer customer conversations: edit `staffScope` (`customer-conversations.ts`), `replyToCustomer` (`conversation-actions.ts`) and the attachment route together.
- To change staff-thread rules: edit `sendMessage` (`message-actions.ts`) and `openThread` / `unreadCount` (`messages.ts`).
- To improve language recognition: edit the word lists or the `clear` rule in `detectLanguage` (`language.ts`). Only words used by just one of the three languages count; a word listed for two languages is ignored automatically.
- To change how translations look: `TranslatedBody` in `translated-body.tsx` (used by `MessageThread`, `CustomerChat` and `RequestThread`).
