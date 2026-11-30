import Link from "next/link";
import { CalendarDays, ChevronRight, ClipboardList, CreditCard, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/features/portal/customer-auth";
import { endTime } from "@/lib/dates";
import { formatAddress } from "@/features/customers/geocode";
import { describeRecurrence, APPOINTMENT_TONES } from "@/lib/status";
import { REQUEST_TONES, requestStatus } from "@/features/portal/portal-constants";
import { listMyAppointments, listMyRequests, resolveSupervisor } from "@/features/portal/portal-data";
import { renderNotification } from "@/features/messaging/notify";
import { Badge, Card, LinkButton } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.home") };
}

export default async function PortalHome() {
  const c = await requireCustomer();
  const { t, fmt } = c;
  const [upcoming, requests, notes, supervisor] = await Promise.all([
    listMyAppointments(c, "upcoming", 1),
    listMyRequests(c),
    db.notification.findMany({ where: { companyId: c.companyId, audience: "CUSTOMER", customerId: c.customerId, readAt: null }, orderBy: { createdAt: "desc" }, take: 3 }),
    c.verified ? resolveSupervisor(c.companyId, c.customerId, c.today) : Promise.resolve(null),
  ]);
  const next = upcoming[0];
  const plan = c.customer.planFrequency ? describeRecurrence(t, { frequency: c.customer.planFrequency, interval: c.customer.planInterval ?? 1, intervalUnit: "WEEK" }) : null;
  const openRequests = requests.filter((r) => !["DECLINED", "REJECTED"].includes(r.status) && !(r.status === "ACCEPTED" && next));
  const first = c.account.name.trim().split(/\s+/)[0];

  const quick = [
    { href: "/portal/schedule", icon: CalendarDays, label: t("portal.home.quickSchedule") },
    { href: "/portal/messages", icon: MessageCircle, label: t("portal.home.quickSupervisor") },
    { href: "/portal/profile", icon: UserRound, label: t("portal.home.quickProfile") },
    { href: "/portal/payments", icon: CreditCard, label: t("portal.home.quickPayments") },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.home.hello", { name: first })}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("portal.home.subtitle", { company: c.company.name })}</p>
      </div>

      {next ? (
        <Card className="overflow-hidden" padded={false}>
          <div className="bg-brand-600 px-5 py-4 text-white">
            <p className="text-xs font-medium uppercase tracking-wide text-brand-100">{t("portal.home.nextCleaning")}</p>
            <p className="mt-1 text-xl font-semibold first-letter:uppercase">{fmt.date(next.date, "full")}</p>
            <p className="text-brand-50">
              {fmt.time(next.startTime)} – {fmt.time(endTime(next.startTime, next.durationMin))}
            </p>
          </div>
          <dl className="grid gap-3 px-5 py-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-500">{t("portal.schedule.service")}</dt>
              <dd className="text-gray-900">{next.serviceType?.name ?? t("invoices.cleaningService")}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-gray-500">{t("portal.schedule.frequency")}</dt>
              <dd className="text-gray-900">{next.series ? describeRecurrence(t, next.series) : (plan ?? t("frequency.ONE_TIME"))}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-gray-500">{t("portal.schedule.address")}</dt>
              <dd className="text-gray-900">{formatAddress(next.property)}</dd>
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <Badge tone={APPOINTMENT_TONES[next.status]}>{t(`portal.visitStatus.${next.status}`)}</Badge>
              {next.scheduleRequests.length > 0 && <Badge tone="amber">{t("portal.schedule.changeRequested")}</Badge>}
            </div>
          </dl>
          <div className="border-t border-gray-100 px-5 py-3">
            <Link href={`/portal/schedule/${next.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
              {t("portal.home.visitDetails")} <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <p className="font-medium text-gray-900">{requests.some((r) => r.status === "ACCEPTED") ? t("portal.home.awaitingFirst") : t("portal.home.noVisits")}</p>
                <p className="text-sm text-gray-600">{requests.some((r) => r.status === "ACCEPTED") ? t("portal.home.awaitingFirstText", { company: c.company.name }) : t("portal.home.noVisitsText")}</p>
              </div>
            </div>
            <LinkButton href="/portal/quote" size="lg" className="w-full sm:w-auto">
              {t("portal.home.requestQuote")}
            </LinkButton>
          </div>
        </Card>
      )}

      {notes.length > 0 && (
        <Card title={t("portal.home.notifications")} actions={<Link href="/portal/notifications" className="text-sm text-brand-700 hover:underline">{t("common.viewAll")}</Link>} padded={false}>
          <ul className="divide-y divide-gray-100">
            {notes.map((n) => {
              const r = renderNotification(t, fmt, "customer", n.kind, n.params);
              return (
                <li key={n.id}>
                  <Link href={n.link ?? "/portal/notifications"} className="block px-5 py-3 hover:bg-gray-50">
                    <p className="text-sm font-medium text-gray-900">{r.title}</p>
                    <p className="text-sm text-gray-600">{r.body}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {openRequests.length > 0 && (
        <Card title={t("portal.home.myQuotes")} padded={false} actions={<Link href="/portal/quote" className="text-sm text-brand-700 hover:underline">+ {t("portal.home.newRequest")}</Link>}>
          <ul className="divide-y divide-gray-100">
            {openRequests.map((r) => {
              const st = requestStatus(r, c.today);
              return (
                <li key={r.id}>
                  <Link href={`/portal/quotes/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-gray-50">
                    <span className="flex min-w-0 items-center gap-3">
                      <ClipboardList className="h-5 w-5 shrink-0 text-gray-400" />
                      <span className="min-w-0">
                        <span className="block font-medium text-gray-900">{t("portal.quote.requestNumber", { number: r.number })}</span>
                        <span className="block truncate text-sm text-gray-500">
                          {t(`portal.cleaningTypes.${r.cleaningType}`)} · {t(`portal.frequencies.${r.frequency}`)}
                        </span>
                      </span>
                    </span>
                    <Badge tone={REQUEST_TONES[st]}>{t(`portal.requestStatus.${st}`)}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        {quick.map((q) => (
          <Link key={q.href} href={q.href} className="flex min-h-[5.5rem] flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-soft transition hover:border-brand-500">
            <q.icon className="h-6 w-6 text-brand-600" />
            <span className="text-sm font-medium text-gray-900">{q.label}</span>
          </Link>
        ))}
      </div>
      {supervisor && <p className="text-center text-xs text-gray-500">{t("portal.home.yourSupervisor", { name: supervisor.name.split(" ")[0] })}</p>}
    </div>
  );
}
