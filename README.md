# Tidybase — cleaning business management platform

A multilingual (English / Español / Português) SaaS foundation for small residential cleaning companies (1–30 cleaners).
One administrative dashboard to run the business — schedule, customers, quotes & online bookings, invoices, supply price comparison, team, payroll, messages, settings — plus a restricted portal for supervisors and employees.

## Quick start

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
npm run setup               # generate Prisma client, create the SQLite DB, load the demo workspace
npm run dev                 # http://localhost:3000
```

* **Create a real account** at `/signup`. A short first-time setup asks for business details, language, currency, time zone, starting prices and a first cleaner.
* **Explore sample data**: on the login page, under *Explore the demo workspace*, pick **Owner**, **Manager**, **Supervisor** or **Employee** to try each access level. The demo is a **separate company** (`isDemo = true`) — demo records never mix with real businesses. Re-run `npm run db:seed` to reset it.
* **Add your team**: *Team & Payroll → Add team member*, then *Create login* with a temporary password. Managers are added under *Owner & managers*. Every new login must choose its own password at first sign-in.
* **Public booking page**: `/book/<company-slug>` (demo: `/book/demo`). Add `?lang=es` or `?lang=pt` to share a link in another language.

Other scripts: `npm run build`, `npm start`, `npm run typecheck`, `npx tsx scripts/check-i18n.ts` (verifies every translation key exists in every language).

## Tech stack

| Concern | Choice |
|---|---|
| Frontend + backend | Next.js 15 (App Router, React Server Components, Server Actions), TypeScript |
| UI | Tailwind CSS, lucide icons, small in-house component kit (`src/components`; feature components live in `src/features/*`) |
| Database | Prisma ORM. SQLite for development; switch `provider` to `postgresql` in `prisma/schema.prisma` for production |
| Auth | Email + password (bcrypt), opaque session tokens stored hashed in the DB, httpOnly cookies, sign-in rate limiting |
| Validation | Zod on the server for every action; error messages are i18n keys, so they appear in the owner's language |
| i18n | JSON dictionaries in `src/messages/{en,es,pt}.json`, `Intl` for dates, numbers and currency |
| Files | `src/lib/storage.ts` (local disk; swap for S3/R2 in production), magic-byte checked. Logos (PNG/JPG) are public; job photos (JPG/PNG/WebP, ≤ 10 MB) are private and served only through a permission check |
| PDF | `pdf-lib` — invoices and quotes rendered server-side in the **customer's** language |
| Email | `nodemailer` when SMTP is configured; otherwise messages go to an in-app outbox and are clearly marked *not delivered* |

## Access levels

There are three permission groups. **Owner and Manager are one group (ADMIN)** — not two groups with similar permissions — so they always have identical, unrestricted access through the same interface. The only difference is the account designation: the Owner account can't be demoted or disabled (protection against lock-outs), and nobody can change their own role.

| Permission | Owner | Manager | Supervisor | Employee |
|---|---|---|---|---|
| Full business dashboard | Yes | Yes | No | No |
| All customer information | Yes | Yes | No | No |
| All customer addresses | Yes | Yes | Assigned only | No |
| Company scheduling | Yes | Yes | No | No |
| Assigned job schedule | Yes | Yes | Yes | Yes |
| Employee management | Yes | Yes | No | No |
| Individual job compensation | Yes | Yes | Own only | Own only |
| Company payroll | Yes | Yes | No | No |
| Personal payroll | Yes | Yes | Own only | Own only |
| Company financial reports | Yes | Yes | No | No |
| Customer payments | Yes | Yes | No | No |
| Job stopwatch | Yes | Yes | Assigned jobs | No |
| Checklists and photographs | All jobs | All jobs | Assigned jobs | Assigned jobs |
| Messages with management | Yes | Yes | Yes | Yes |
| Customer communication | Yes | Yes | No | No |
| Account and company settings | Yes | Yes | No | No |
| User permissions management | Yes | Yes | No | No |

**How it's enforced (server side, not just hidden menus):**

* `src/lib/permissions.ts` holds this table once. `OWNER` and `MANAGER` both map to the `ADMIN` entry, so the two can't drift apart. A Manager created by an Owner *or* by another Manager gets full access immediately.
* `requireCtx()` guards every administrative page, server action and API route (PDFs, exports) and admits only the ADMIN group. Supervisors and Employees are redirected to their portal (`/work`) or receive 401.
* `requireWorker()` guards the portal. All portal data goes through `src/features/jobs/job-access.ts`, whose queries only match jobs the person is assigned to and only **select** the columns their role may see: Employee queries never load customer names or addresses; Supervisor queries load the address of assigned jobs only. Pay statements are loaded only for the signed-in worker, and only once published.
* Job actions (stopwatch, checklist, photos), photo downloads and messages re-check both the permission and the job assignment on every request.
* Disabled accounts lose access on their next request; role changes apply immediately.

## Team, pay and payroll

* **Team & Payroll** (admins): team members with role (Supervisor/Employee), pay type (per hour, per job, or percent of the job price), login management, and job/hour records. Any job can also have a fixed amount for a specific person.
* **Job tools**: a stopwatch (Supervisors on assigned jobs, admins everywhere), a checklist created from the service's template or the company default (*Settings → Scheduling*), and before/after/issue photos.
* **To-do checklists**: changing the default checklist or a service's checklist also updates upcoming scheduled cleanings that haven't started and have nothing ticked. Each cleaning's list can be edited on its *Edit cleaning* page; a hand-edited list is kept when the default changes later (*Use the default checklist again* puts it back). Finished, cancelled and skipped cleanings keep their list as a record.
* **No double bookings**: the server refuses a cleaning (or a change to one, or a recurring series) that would overlap another cleaning at the same address, including future visits of recurring series not shown on the calendar yet. This also stops a form from being saved twice.
* **Payroll**: create draft statements for a period from completed jobs (pay = stopwatch time if recorded, otherwise scheduled time, per the person's pay settings), adjust or add bonuses/deductions, approve, then publish. A job is never paid twice (unique key on worker + job). Workers only see their own statements, and only once published.
* **Messages**: each Supervisor/Employee has one private thread with management; admins see all threads.
* **Automatic message translation**: messages in every conversation are shown in the language each reader chose:
  * staff ↔ management threads, customer ↔ supervisor chat, and quote-request threads
  * each message is labelled *Translated from Spanish · Show original*, one click away from the original
  * the language is recognized automatically
  * each message is translated once per language and saved
  * a reader's own messages are never translated
  * it is always on when `ANTHROPIC_API_KEY` is set; without the key nothing new is translated, so messages are shown as written (translations saved earlier still appear)
* The dashboard's estimated profit uses the same pay rules for labor cost.
* **Invoices** and **Supplies** are separate pages in the menu (supply price comparison and the shopping list live under *Supplies*).

## Training & onboarding (optional)

*Team & Payroll → Training* (Owners and Managers only). Each company decides whether to use it; nothing is forced.

* **Courses** — create your own courses or copy one of seven **suggested templates** (Company Introduction, Cleaning Standards, Chemical & Equipment Safety, Bathroom & Kitchen Procedures, Customer Property Security, Final Inspection Standards, Customer Service & Professional Conduct). Copying a template only creates an editable course in your language; it is never assigned or added to onboarding by itself. Materials can be text, links/videos and files (PDF or images, stored privately and served only to admins and to people assigned that version). Add, edit, reorder, replace or remove materials; archive courses you no longer use (courses with history are archived, never deleted).
* **Versions, not overwrites** — every assignment points at a specific course version. Editing a course nobody has been assigned changes it in place; once someone has it, saving creates a **new version**: open assignments move to it, completed records stay on the version that was completed. The course page then lists everyone who completed an older version so the Owner/Manager can decide who must complete the new one (*Assign version N*) — anyone left unticked keeps their record.
* **Onboarding program** (*Onboarding & settings*) — choose the courses, their order, mandatory/optional, deadline (days after assignment) and roles (Supervisor, Employee). **Automatic onboarding is off by default.** When it's on, creating a team member assigns the program for their role and notifies them; when it's off, creating a team member assigns nothing. Admins can still assign the program to anyone from their team page.
* **Assign and follow up** — assign any course to chosen people or the whole team, mandatory or optional, with a deadline. *Progress* shows each person's status (Not started, In progress, Completed, Overdue) and recent completions; admins can change deadlines, remove open assignments, or record a completion done in person (their name is recorded). Completed training can't be edited or removed.
* **For Supervisors and Employees** — a *Training* tab in their portal shows only their own assignments, the materials of the assigned version, deadlines and a notice when a course was assigned or updated. They confirm *I have read and understood this training* to complete it; management is notified. The demo workspace includes courses, an onboarding program (automatic onboarding on), an updated course waiting for a decision, and an overdue course for Joana.

## Routes for supervisors

*Schedule → Routes* (Owners and Managers only — enforced on the server; Supervisors and Employees are redirected and the actions refuse them).

* Pick a day; each job card has a **Route** selector to put it on a supervisor's route (team members with the *Supervisor* position). Employees on a job are never changed — only the crew lead. Jobs already in progress or completed keep their supervisor.
* Each route shows its stops in time order with the estimated drive between them, warns when a supervisor would be at two jobs at once (blocked on save) or doesn't have enough time to drive between jobs, and links to the whole route in Google Maps.
* **Suggest best routes** plans the whole day: a built-in optimizer assigns jobs so no supervisor has overlapping jobs, everyone has time to drive between stops, total driving is as low as possible and work is spread fairly. Jobs that can't fit anyone's route are listed as *Not on a route*. The suggestion is shown as unsaved changes to review and adjust before saving.
* **AI route assistant (optional)**: with `ANTHROPIC_API_KEY` set, the optimizer's plan is reviewed by Claude (`claude-opus-5-5`), which can improve it by reading the actual addresses (keeping each supervisor in a compact area) and writes a short summary plus a one-line note per route. Its answer is checked against the same hard rules before it is shown; if it breaks one, fails or declines, the optimizer's plan is used and the page says why. **Only** job times, addresses/coordinates and supervisors' first names are sent — never customer names, contact details, notes or prices.
* Saving stores each job's supervisor and stop number. Supervisors then see **Stop 1, 2, 3…** on *My jobs* and a one-tap *Today's route in Google Maps* link.
* Drive times are estimates: map distance adjusted for roads at city speeds when the address has a map position (set via the Mapbox address lookup, filled in automatically when you suggest routes), otherwise a rough estimate from ZIP code and city. The demo workspace includes approximate map positions and a busy day (tomorrow) with two supervisors to try it on.

## Customer portal

A separate experience for customers at `/book/<your-slug>` (public page: sign up / sign in) and `/portal` (signed in): **Home, My Schedule, Messages, Payments, My Profile**, plus notifications. Mobile-first, in English, Spanish and Portuguese (the customer's choice is remembered and also used for their quotes, invoices and emails). Customers are a separate account class with their own sessions: a customer session never opens the business or worker interfaces, and staff sessions never open the portal. Try it in the demo with **Explore as a demo customer** on `/book/demo/login` (or the *Customer portal* link on the login page).

* **Sign-up** needs name, phone (the sign-in ID), password and the service address; email, language and a profile photo are optional. If the phone or email matches an existing customer, the account is linked to that record instead of creating a duplicate — but it stays **unverified** (it sees only what it creates in the portal) until an Owner/Manager confirms the link on the customer's page (*Yes, it's this customer* / *No, it's someone else*).
* **Request a quote** — 7 steps: contact & address, the home (bedrooms, bathrooms, size, type, floors), areas and type of cleaning, frequency (one-time, weekly, every 2 or 3 weeks, monthly, custom) and scheduling preferences, photos (camera or gallery, previews, per-photo area and note, replace/remove; resized on the phone before upload, stored privately), extra notes, and a review page. Submitting creates a numbered request, notifies management and shows the confirmation. **It never books a visit.**
* **Quote Requests** (management): statuses *New, Under Review, Additional Information Required, Preliminary Estimate Sent, Approved by Manager, Sent to Customer, Accepted/Rejected by Customer, Expired* (and *Declined*). Managers see everything the customer sent, chat with them on the request (optionally setting *Additional Information Required*), keep internal notes, prepare a preliminary estimate, and **Create official quote**, which opens the normal quote editor prefilled from the estimate (services, charges, discount, frequency, duration, terms, expiry). An official quote must be **approved** by an Owner/Manager before it can be sent; editing it afterwards requires approval again. The customer accepts or declines in the portal (recorded with time and IP in the audit log). Accepting sets the customer's plan and status, and the office then confirms the first visit from the quote — the customer sees it in *My Schedule* once scheduled.
* **AI-assisted quoting (opt-in, Settings → Quotes & AI)** — off by default, with separate switches for automatic preliminary estimates, review-before-the-customer-sees-it, and automated follow-ups, and a master switch that turns it all off without affecting manual requests. Every amount comes from the company's pricing settings (service-type prices, cleaning-type surcharges, area/floor/pet charges, condition adjustments, frequency discounts, discount and surcharge limits, rounding): the assistant can only rate the home's condition and pick add-ons from the company's list. With `ANTHROPIC_API_KEY`, Claude (`claude-opus-5-5`) reviews the request's facts, notes and photos (never the customer's name, phone, email or address); without it, estimates use the price rules only and follow-ups use standard questions. Estimates are labelled *preliminary* everywhere; the AI never approves prices, confirms visits, changes pricing or charges anyone. Managers can also translate a request's free-text answers into their language (needs the key; the original is always kept).
* **My Schedule** — upcoming and past visits with service, address and frequency. Customers can **request** a reschedule or cancellation; managers handle it on the visit (edit date, cancel, mark handled or decline with a message). Nothing changes on the schedule until the office does it. No employee details or pay are shown.
* **Messages** — the customer always writes first (*Contact the supervisor*): the first message creates the conversation with their supervisor (set on the customer page, otherwise the supervisor of their next visit; the office if none). Supervisors see and reply only in conversations customers opened with them, Owners/Managers see all, Employees none. There is no staff action that can start a conversation, and the server refuses replies anywhere else. Optional photo attachments (*Settings → Quotes & AI*). Phone numbers and emails are never shown to the other side.
* **Payments** — enabled methods (Settings → Payment methods), open invoices (with PDF), payment history. For Zelle and other manual methods the customer can report *I've sent a payment*; the invoice is only marked paid after a manager confirms it on the invoice. Card, Apple Pay and in-app payments are listed as not available online until a payment provider is implemented in `src/features/billing/payments` (Stripe-ready interface; card data never touches this app; nothing is simulated).
* **My Profile** — personal info, photo, language, password, service preferences and saved addresses. Changing a service address is recorded (old/new, time), management is notified, the dashboard shows it, and upcoming visits are **flagged, not moved**: the manager chooses *Move upcoming cleanings to the new address* or *Keep scheduled cleanings at the old address*.
* **Home Access & Special Instructions** — how to enter, keys, lockbox, gate code, alarm, parking, pets, areas needing attention, products, other notes. Stored **encrypted** (AES-256-GCM; set `DATA_ENCRYPTION_KEY` in production — in development a key is created in `./.data-key`). Shown prominently on the job page to the Owner/Manager and to the Supervisor and Employees **assigned to that job while it's scheduled or in progress** — without the customer's name or address for Employees. Never included in notifications. Every view and change is recorded in the audit log (customer page → *Access record*).
* **Notifications** — in-app for customers (bell) and management (*Notifications* page + dashboard *Needs your attention*), rendered in each reader's language; important customer ones are also emailed when SMTP is configured.

## Architecture

The code is organized **by feature**. Every feature folder and the shared folders (`src/app`, `src/lib`,
`src/components`, `src/messages`, `prisma`) have a `README.md` describing their files, screens, data,
rules and common changes; `CLAUDE.md` at the project root is the entry point for coding agents.

```
src/
  app/                   Next.js routes — the folder IS the URL, so routes stay here (see src/app/README.md)
    (auth)/              login, signup (public)
    (app)/               administrative interface (Owner & Manager): dashboard, schedule, customers, requests,
                         quotes, invoices, supplies, team & payroll (+ training), messages, notifications, settings
    work/                Supervisor / Employee portal: my jobs, job page, my pay, training, messages, account
    book/[slug]/         public customer page: landing, sign-up, sign-in
    portal/              customer portal (separate customer session)
    onboarding/, password/   first-time setup; required password change
    api/                 PDFs, logo files, private photos and documents, address lookup, data export
  features/              everything feature-specific: server actions (*-actions.ts), data access, domain logic,
                         and the feature's components
    company/             sign-up/sign-in actions, company settings (incl. checklist sync), currencies & time zones
    customers/           customers, properties, addresses & geocoding, encrypted home access, customer picker
    sales/               quote requests, quotes, AI-assisted estimates, pricing engines, legacy booking requests
    scheduling/          appointments, recurring series, double-booking guard, route planning
    jobs/                role-aware job data access, stopwatch, to-do checklists, photos, crew pay
    documents/           quote & invoice line items, PDFs, email bodies, email history
    billing/             invoices, payments, finance overview, payment-provider interface (payments/)
    team/                team members & logins, pay rules, payroll statements
    training/            courses, versions, onboarding program, assignments, suggested templates
    supplies/            supply catalog, price comparison, shopping list, expenses
    messaging/           staff threads, customer conversations, automatic message translation, in-app
                         notifications, customer notifications
    portal/              customer portal: customer session, portal data, portal actions, portal admin
  lib/                   shared infrastructure only: db, auth/session, context guards, permissions, crypto,
                         storage, email, dates, formatting, validation, statuses, action helpers, i18n/
  components/            shared, feature-agnostic UI kit: ui, form (ActionForm), toast, dialogs, shell, providers
  messages/              translations (main + portal/ + training/, merged per language)
prisma/schema.prisma     data model; prisma/seed.ts (+ demo-*.ts) demo workspace
scripts/check-i18n.ts    translation check
```

**Data model:** Company → Customers → Properties → Appointments (+ RecurringSeries) → Quotes → Invoices (+ Payments), plus Users (role), Cleaners (team members with pay settings), TimeEntries, ChecklistItems, JobPhotos, Messages, PayrollStatements (+ lines), ServiceTypes, AddOns, BookingRequests, Expenses, SupplyProducts, ShoppingListItems, EmailLog. Customer portal: CustomerAccounts (+ sessions), QuoteRequests (+ photos, estimates, messages), HomeAccess (encrypted), AddressChanges, ScheduleRequests, CustomerConversations (+ messages), Notifications, AuditLogs, CompanyPaymentMethods, PaymentSubmissions. Training: TrainingCourses (+ versions), OnboardingItems, TrainingAssignments. Money is stored in cents.

**Multi-tenancy:** every business table has `companyId`, and every query filters by the signed-in user's company; IDs submitted from forms (customer, property, cleaner, service…) are re-checked for ownership before use.

**Recurring appointments:** a `RecurringSeries` stores the rule (weekly, every 2 weeks, monthly, or every N days/weeks/months, optional end date). Visits are materialized as normal appointments up to a planning horizon (default 120 days, configurable) and extended automatically when the calendar is viewed further ahead. A unique key `(seriesId, originalDate)` makes generation idempotent — no duplicates. Editing offers *this visit only* (stored as an exception), *this and future visits* (the series is split at that date) or *the entire series* (completed visits are never changed). Skipping a visit keeps the series. Dates are stored as wall-clock values in the business time zone so a 9:00 cleaning stays at 9:00 across daylight-saving changes.

**Money on the dashboard** is computed from records only: revenue = recorded payments; outstanding = unpaid balance of sent invoices; overdue is derived from the due date; estimated profit = revenue − labor (each worker's pay for completed jobs, same rules as payroll) − recorded expenses (e.g. supplies marked as bought).

## Integrations and honesty rules

| Integration | Status | How to enable |
|---|---|---|
| Email | Works with any SMTP provider | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Without it, nothing is reported as sent; invoices/quotes stay in their current status and the message is kept in *Settings → Data → Email outbox* |
| Address autocomplete & verification | Mapbox Geocoding | Set `MAPBOX_TOKEN`. Without it, the address form works with manual entry and ZIP validation, and route drive times are rough ZIP/city estimates |
| AI route assistant | Claude (Anthropic API) | Set `ANTHROPIC_API_KEY`. Without it, *Suggest best routes* uses the built-in optimizer only. See *Routes for supervisors* for exactly what is sent |
| Message translation | Claude (Anthropic API), always on when the key is set | Set `ANTHROPIC_API_KEY`. Only the text of a message is sent, and only when its language differs from a reader's or can't be recognized locally (texts of 3+ words); names, contact details and other records are never sent. Without the key, nothing new is translated and messages are shown as written |
| AI quoting assistant | Claude (Anthropic API), opt-in per company | Set `ANTHROPIC_API_KEY` **and** turn it on in *Settings → Quotes & AI*. Without the key, preliminary estimates come from the price rules only. See *Customer portal* for exactly what is sent |
| Online payments | Prepared, not active | `src/features/billing/payments` defines the provider interface (Stripe stub, not implemented). Customers can report Zelle/other manual payments, which count only after a manager confirms them; owners **record** payments they received. Nothing is presented as an online charge |
| Sensitive-field encryption | Built in | Set `DATA_ENCRYPTION_KEY` (32 bytes, base64 or hex) in production. Development creates `./.data-key`; keep it — losing the key makes saved home-access instructions unreadable |
| Live retailer prices | Not connected | Register an authorized provider (e.g. Walmart Affiliate API, Amazon Product Advertising API) in `LIVE_PROVIDERS` in `src/features/supplies/supplies.ts`. No scraping. Until then owners enter the price they saw plus the date they checked; the app computes unit prices (per fl oz / oz / item / roll), flags prices older than 30 days, and links to each store's search page. Demo prices carry a **Demo price** badge and the note *“Sample data from {date} — not a real price”* |

## Production checklist

* Switch Prisma to PostgreSQL and use `prisma migrate deploy`; schedule automatic database backups with your host. Owners can also download a full JSON backup or CSV exports from *Settings → Data*.
* Access control is enforced in the server's data-access layer on every request. Once on PostgreSQL, you can add row-level security policies keyed on company and role as a second, database-level line of defense (SQLite, used for development, has no row-level security).
* Set `APP_URL` (used in booking links and owner emails), configure SMTP, and serve over HTTPS (session cookies become `Secure` in production).
* Replace `src/lib/storage.ts` with object storage if you run more than one server.
* The in-memory sign-in and booking rate limiters are per process; use Redis or your platform's rate limiting when scaling out.

## Scope

Included: everything above, including the Owner/Manager/Supervisor/Employee access levels, team pay, payroll statements, job stopwatch, checklists, photos and internal messages. The Supervisor/Employee portal is a responsive web app (it works on phones) rather than a separate native app. Not included yet: payroll provider integrations (tax filing, direct deposit), AI receptionist, commercial-cleaning management, multi-location.
