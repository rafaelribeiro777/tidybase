import Link from "next/link";
import {
  AlertCircle,
  Ban,
  BadgeCheck,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Circle,
  CreditCard,
  FilePlus2,
  Hourglass,
  Inbox,
  MapPin,
  MessageSquare,
  PiggyBank,
  ReceiptText,
  Repeat,
  TrendingUp,
  UserCheck,
  UserPlus,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
  const alerts: { n: number; key: string; href: string; icon: LucideIcon }[] = [
    { n: newRequests, key: "dashboard.attention.newRequests", href: "/requests?status=NEW", icon: Inbox },
    { n: requestReplies, key: "dashboard.attention.replies", href: "/requests", icon: MessageSquare },
    { n: toSchedule, key: "dashboard.attention.toSchedule", href: "/requests?status=ACCEPTED", icon: CalendarPlus },
    { n: scheduleReqs, key: "dashboard.attention.scheduleRequests", href: "/notifications", icon: CalendarClock },
    { n: addressChanges, key: "dashboard.attention.addressChanges", href: "/notifications", icon: MapPin },
    { n: paymentsToVerify, key: "dashboard.attention.payments", href: "/notifications", icon: CreditCard },
    { n: accountsToConfirm, key: "dashboard.attention.accounts", href: "/notifications", icon: UserCheck },
    { n: customerUnread, key: "dashboard.attention.messages", href: "/messages?tab=customers", icon: MessageSquare },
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
        <Card
          title={
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-orange-600" aria-hidden />
              {t("dashboard.attention.title")}
            </span>
          }
        >
          <ul className="grid gap-2 sm:grid-cols-2">
            {alerts.map((a) => (
              <li key={a.key}>
                <Link
                  href={a.href}
                  className="group flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 transition hover:border-orange-300 hover:bg-orange-50/60"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-700">
                    <a.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 font-medium">{t(a.key, { count: a.n })}</span>
                  <span className="rounded-full bg-orange-700 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">{a.n}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-orange-700" aria-hidden />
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
        {quick.map((q, i) => (
          <Link
            key={q.href}
            href={q.href}
            className={cn(
              "group flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-800 shadow-soft transition hover:-translate-y-px hover:border-brand-500 hover:shadow-lift",
              i === quick.length - 1 && "col-span-2 sm:col-span-1",
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 transition group-hover:bg-ink group-hover:text-brand-500">
              <q.icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 leading-tight">{q.label}</span>
          </Link>
        ))}
      </div>

      <section>
        <SectionTitle icon={CalendarDays}>{t("dashboard.today")}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label={t("dashboard.scheduledToday")} value={active.length} icon={CalendarCheck2} />
          <Stat label={t("dashboard.completed")} value={completed} tone={completed ? "good" : "default"} icon={CheckCircle2} />
          <Stat label={t("dashboard.pending")} value={pending} icon={Hourglass} />
          <Stat label={t("dashboard.cancelled")} value={cancelled} icon={Ban} />
          <div className="col-span-2 md:col-span-1">
            <Stat label={t("dashboard.next7")} value={next7Count} icon={CalendarRange} />
          </div>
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
                      <span className="w-16 shrink-0 text-sm font-medium tabular-nums text-gray-500">{fmt.time(a.startTime)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{a.customer.name}</span>
                        <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
                      </span>
                      <span className="flex w-full items-center justify-between gap-2 pl-20 sm:w-auto sm:justify-end sm:pl-0">
                        <CleanerDots cleaners={a.cleaners} t={t} />
                        <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
                      </span>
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
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">
                        {c.name.charAt(0)}
                        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ backgroundColor: c.color }} />
                      </span>
                      <span className="truncate font-medium text-gray-900">{c.name}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">{t("dashboard.jobsCount", { count: c.jobs.length })}</span>
                  </li>
                ))}
                {unassigned > 0 && (
                  <li className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-orange-700">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-50">
                        <AlertCircle className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="font-medium">{t("appointments.unassigned")}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium">{t("dashboard.jobsCount", { count: unassigned })}</span>
                  </li>
                )}
              </ul>
            )}
          </Card>
        </div>
      </section>

      <section>
        <SectionTitle icon={Wallet}>{t("dashboard.money")}</SectionTitle>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Stat label={t("dashboard.revenueToday")} value={fmt.money(fin.revenueToday)} icon={Wallet} />
          <Stat label={t("dashboard.revenueMonth")} value={fmt.money(fin.revenueMonth)} icon={TrendingUp} />
          <Stat
            label={t("dashboard.outstanding")}
            value={fmt.money(fin.outstanding)}
            hint={fin.overdueCount ? t("dashboard.overdueHint", { count: fin.overdueCount, amount: fmt.money(fin.overdueCents) }) : t("dashboard.invoicesCount", { count: fin.outstandingCount })}
            tone={fin.overdueCount ? "warn" : "default"}
            icon={ReceiptText}
          />
          <Stat label={t("dashboard.paidInvoices")} value={fin.paidCount} hint={fmt.money(fin.paidCents)} icon={BadgeCheck} />
          <div className="col-span-2 md:col-span-1">
          <Stat
            label={t("dashboard.profit")}
            value={fmt.money(fin.profit)}
            hint={t("dashboard.profitHint", { labor: fmt.money(fin.laborCents), expenses: fmt.money(fin.expenseCents) })}
            tone={fin.profit > 0 ? "good" : "default"}
            icon={PiggyBank}
          />
          </div>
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
                      <span className="w-24 shrink-0 text-sm">
                        <span className="block font-medium first-letter:uppercase text-gray-900">{fmt.weekday(a.date)} {fmt.dayMonth(a.date)}</span>
                        <span className="block text-xs tabular-nums text-gray-500">{fmt.time(a.startTime)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{a.customer.name}</span>
                        <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
                      </span>
                      <span className="flex w-full items-center justify-between gap-2 pl-28 sm:w-auto sm:justify-end sm:pl-0">
                        <CleanerDots cleaners={a.cleaners} t={t} />
                        <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
                      </span>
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
                    <Link href={`/invoices/${i.id}`} className="-mx-2 flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition hover:bg-gray-50">
                      <span>
                        <span className="block font-medium text-gray-900">{i.customer.name}</span>
                        <span className="block text-xs text-gray-500">{t("invoices.dueOn", { date: fmt.date(i.dueDate) })}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-gray-900">{fmt.money(i.totalCents - i.paidCents)}</span>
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


function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-gray-600">
      <Icon className="h-4 w-4 text-brand-600" aria-hidden />
      {children}
      <span className="ml-2 h-px flex-1 bg-gray-200" aria-hidden />
    </h2>
  );
}
