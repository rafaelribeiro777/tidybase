import Link from "next/link";
import { CalendarPlus, CheckCircle2, Circle, FilePlus2, Inbox, ReceiptText, Repeat, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays, nowTimeIn } from "@/lib/dates";
import { ensureGenerated } from "@/features/scheduling/recurrence";
import { getFinancials } from "@/features/billing/finance";
import { formatAddress } from "@/features/customers/geocode";
import { APPOINTMENT_TONES } from "@/lib/status";
import { Badge, Card, EmptyState, Notice, Stat, cn } from "@/components/ui";
import { CleanerDots } from "@/features/scheduling/appointment-card";
import { staffCustomerUnread } from "@/features/messaging/customer-conversations";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.dashboard") };
}

export default async function DashboardPage() {
  const ctx = await requireCtx();
  const { t, fmt, today, companyId } = ctx;
  await ensureGenerated(companyId, addDays(today, 31));

  const apptInclude = {
    customer: { select: { name: true } },
    property: true,
    cleaners: { include: { cleaner: { select: { id: true, name: true, color: true } } } },
  } as const;
  const [attention, customerUnread] = await Promise.all([
    Promise.all([
      db.quoteRequest.count({ where: { companyId, status: "NEW" } }),
      db.quoteRequestMessage.count({ where: { companyId, author: "CUSTOMER", readAt: null } }),
      db.quoteRequest.count({ where: { companyId, status: "ACCEPTED", quote: { appointmentId: null } } }),
      db.scheduleRequest.count({ where: { companyId, status: "PENDING" } }),
      db.addressChange.count({ where: { companyId, status: "PENDING" } }),
      db.paymentSubmission.count({ where: { companyId, status: "PENDING" } }),
      db.customerAccount.count({ where: { companyId, verified: false, active: true } }),
    ]),
    staffCustomerUnread(ctx),
  ]);
  const [newRequests, requestReplies, toSchedule, scheduleReqs, addressChanges, paymentsToVerify, accountsToConfirm] = attention;
  const alerts = [
    { n: newRequests, key: "dashboard.attention.newRequests", href: "/requests?status=NEW" },
    { n: requestReplies, key: "dashboard.attention.replies", href: "/requests" },
    { n: toSchedule, key: "dashboard.attention.toSchedule", href: "/requests?status=ACCEPTED" },
    { n: scheduleReqs, key: "dashboard.attention.scheduleRequests", href: "/notifications" },
    { n: addressChanges, key: "dashboard.attention.addressChanges", href: "/notifications" },
    { n: paymentsToVerify, key: "dashboard.attention.payments", href: "/notifications" },
    { n: accountsToConfirm, key: "dashboard.attention.accounts", href: "/notifications" },
    { n: customerUnread, key: "dashboard.attention.messages", href: "/messages?tab=customers" },
  ].filter((a) => a.n > 0);
  const [todayAppts, upcoming, next7Count, cleaners, fin, pendingBookings, setup] = await Promise.all([
    db.appointment.findMany({ where: { companyId, date: today }, include: apptInclude, orderBy: { startTime: "asc" } }),
    db.appointment.findMany({
      where: { companyId, date: { gt: today, lte: addDays(today, 14) }, status: "SCHEDULED" },
      include: apptInclude,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 8,
    }),
    db.appointment.count({ where: { companyId, date: { gt: today, lte: addDays(today, 7) }, status: "SCHEDULED" } }),
    db.cleaner.findMany({ where: { companyId, active: true }, orderBy: { name: "asc" } }),
    getFinancials(companyId, today),
    db.bookingRequest.count({ where: { companyId, status: "PENDING" } }),
    Promise.all([
      db.serviceType.count({ where: { companyId, basePriceCents: { gt: 0 } } }),
      db.cleaner.count({ where: { companyId } }),
      db.customer.count({ where: { companyId } }),
      db.appointment.count({ where: { companyId } }),
    ]),
  ]);

  const active = todayAppts.filter((a) => a.status !== "CANCELLED" && a.status !== "SKIPPED");
  const completed = todayAppts.filter((a) => a.status === "COMPLETED").length;
  const pending = todayAppts.filter((a) => a.status === "SCHEDULED" || a.status === "IN_PROGRESS").length;
  const cancelled = todayAppts.length - active.length;
  const perCleaner = cleaners
    .map((c) => ({ ...c, jobs: active.filter((a) => a.cleaners.some((x) => x.cleanerId === c.id)) }))
    .filter((c) => c.jobs.length > 0);
  const unassigned = active.filter((a) => a.cleaners.length === 0).length;

  const steps = [
    { done: setup[0] > 0, label: t("dashboard.setup.prices"), href: "/settings?tab=pricing" },
    { done: setup[1] > 0, label: t("dashboard.setup.cleaner"), href: "/team" },
    { done: setup[2] > 0, label: t("dashboard.setup.customer"), href: "/customers/new" },
    { done: setup[3] > 0, label: t("dashboard.setup.appointment"), href: "/schedule/new" },
  ];
  const now = nowTimeIn(ctx.company.timezone);
  const hour = Number(now.slice(0, 2));
  const greeting = hour < 12 ? "dashboard.goodMorning" : hour < 18 ? "dashboard.goodAfternoon" : "dashboard.goodEvening";

  const quick = [
    { href: "/customers/new", label: t("dashboard.quick.customer"), icon: UserPlus },
    { href: "/schedule/new", label: t("dashboard.quick.cleaning"), icon: CalendarPlus },
    { href: "/quotes/new", label: t("dashboard.quick.quote"), icon: FilePlus2 },
    { href: "/invoices/new", label: t("dashboard.quick.invoice"), icon: ReceiptText },
    { href: "/schedule/new?frequency=WEEKLY", label: t("dashboard.quick.recurring"), icon: Repeat },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t(greeting, { name: ctx.user.name.split(" ")[0] })}</h1>
        <p className="mt-1 text-sm first-letter:uppercase text-gray-500">{fmt.date(today, "full")}</p>
      </div>

      {steps.some((s) => !s.done) && (
        <Card title={t("dashboard.setup.title")}>
          <p className="mb-3 text-sm text-gray-500">{t("dashboard.setup.text")}</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm", s.done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-gray-200 hover:bg-gray-50")}>
                  {s.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-gray-300" />}
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {alerts.length > 0 && (
        <Card title={t("dashboard.attention.title")}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {alerts.map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="flex items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2.5 text-sm text-orange-900 hover:bg-orange-100">
                  <span>{t(a.key, { count: a.n })}</span>
                  <span className="rounded-full bg-orange-200 px-2 text-xs font-semibold">{a.n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {pendingBookings > 0 && (
        <Notice tone="warn">
          <Link href="/quotes?tab=requests" className="flex items-center gap-2 font-medium hover:underline">
            <Inbox className="h-4 w-4" /> {t("dashboard.pendingBookings", { count: pendingBookings })}
          </Link>
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {quick.map((q) => (
          <Link key={q.href} href={q.href} className="flex items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-800 shadow-soft transition hover:border-brand-500 hover:text-brand-700">
            <q.icon className="h-4 w-4 text-brand-600" />
            {q.label}
          </Link>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("dashboard.today")}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label={t("dashboard.scheduledToday")} value={active.length} />
          <Stat label={t("dashboard.completed")} value={completed} tone={completed ? "good" : "default"} />
          <Stat label={t("dashboard.pending")} value={pending} />
          <Stat label={t("dashboard.cancelled")} value={cancelled} />
          <Stat label={t("dashboard.next7")} value={next7Count} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card title={t("dashboard.todaysJobs")} padded={false} className="lg:col-span-2">
            {todayAppts.length === 0 ? (
              <EmptyState title={t("dashboard.noJobsToday")} />
            ) : (
              <ul className="divide-y divide-gray-100">
                {todayAppts.map((a) => (
                  <li key={a.id}>
                    <Link href={`/schedule/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-gray-50">
                      <span className="w-16 text-sm font-medium tabular-nums text-gray-500">{fmt.time(a.startTime)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{a.customer.name}</span>
                        <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
                      </span>
                      <CleanerDots cleaners={a.cleaners} t={t} />
                      <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t("dashboard.assignments")}>
            {perCleaner.length === 0 && unassigned === 0 ? (
              <p className="text-sm text-gray-500">{t("dashboard.noAssignments")}</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {perCleaner.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </span>
                    <span className="text-gray-500">{t("dashboard.jobsCount", { count: c.jobs.length })}</span>
                  </li>
                ))}
                {unassigned > 0 && (
                  <li className="flex items-center justify-between gap-2 text-orange-700">
                    <span>{t("appointments.unassigned")}</span>
                    <span>{t("dashboard.jobsCount", { count: unassigned })}</span>
                  </li>
                )}
              </ul>
            )}
          </Card>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("dashboard.money")}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Stat label={t("dashboard.revenueToday")} value={fmt.money(fin.revenueToday)} />
          <Stat label={t("dashboard.revenueMonth")} value={fmt.money(fin.revenueMonth)} />
          <Stat
            label={t("dashboard.outstanding")}
            value={fmt.money(fin.outstanding)}
            hint={fin.overdueCount ? t("dashboard.overdueHint", { count: fin.overdueCount, amount: fmt.money(fin.overdueCents) }) : t("dashboard.invoicesCount", { count: fin.outstandingCount })}
            tone={fin.overdueCount ? "warn" : "default"}
          />
          <Stat label={t("dashboard.paidInvoices")} value={fin.paidCount} hint={fmt.money(fin.paidCents)} />
          <Stat
            label={t("dashboard.profit")}
            value={fmt.money(fin.profit)}
            hint={t("dashboard.profitHint", { labor: fmt.money(fin.laborCents), expenses: fmt.money(fin.expenseCents) })}
            tone={fin.profit > 0 ? "good" : "default"}
          />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card title={t("dashboard.upcomingSchedule")} padded={false} className="lg:col-span-2" actions={<Link href="/schedule" className="text-sm text-brand-700 hover:underline">{t("common.viewAll")}</Link>}>
            {upcoming.length === 0 ? (
              <EmptyState title={t("dashboard.noUpcoming")} />
            ) : (
              <ul className="divide-y divide-gray-100">
                {upcoming.map((a) => (
                  <li key={a.id}>
                    <Link href={`/schedule/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-gray-50">
                      <span className="w-24 text-sm">
                        <span className="block font-medium first-letter:uppercase text-gray-900">{fmt.weekday(a.date)} {fmt.dayMonth(a.date)}</span>
                        <span className="block text-xs tabular-nums text-gray-500">{fmt.time(a.startTime)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{a.customer.name}</span>
                        <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
                      </span>
                      <CleanerDots cleaners={a.cleaners} t={t} />
                      <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t("dashboard.upcomingPayments")} actions={<Link href="/invoices?status=SENT" className="text-sm text-brand-700 hover:underline">{t("common.viewAll")}</Link>}>
            {fin.upcomingPayments.length === 0 ? (
              <p className="text-sm text-gray-500">{t("dashboard.noUpcomingPayments")}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {fin.upcomingPayments.map((i) => (
                  <li key={i.id}>
                    <Link href={`/invoices/${i.id}`} className="flex items-center justify-between gap-2 hover:underline">
                      <span>
                        <span className="block text-gray-900">{i.customer.name}</span>
                        <span className="block text-xs text-gray-500">{t("invoices.dueOn", { date: fmt.date(i.dueDate) })}</span>
                      </span>
                      <span className="tabular-nums">{fmt.money(i.totalCents - i.paidCents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </section>
    </div>
  );
}

