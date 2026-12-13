import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { requireCustomer, type CustomerCtx } from "@/features/portal/customer-auth";
import { endTime } from "@/lib/dates";
import { formatAddress } from "@/features/customers/geocode";
import { APPOINTMENT_TONES, describeRecurrence } from "@/lib/status";
import { listMyAppointments } from "@/features/portal/portal-data";
import { Badge, EmptyState, LinkButton, Notice } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.schedule") };
}

type Appt = Awaited<ReturnType<typeof listMyAppointments>>[number];

function Row({ a, c, past }: { a: Appt; c: CustomerCtx; past?: boolean }) {
  const { t, fmt } = c;
  return (
    <li>
      <Link href={`/portal/schedule/${a.id}`} className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-soft transition hover:border-brand-500">
        <span className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl ${past ? "bg-gray-100 text-gray-600" : "bg-brand-50 text-brand-800"}`}>
          <span className="text-[11px] font-medium uppercase">{fmt.weekday(a.date)}</span>
          <span className="text-lg font-semibold leading-none">{a.date.slice(8, 10)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-gray-900 first-letter:uppercase">
            {fmt.date(a.date, "long")} · {fmt.time(a.startTime)}–{fmt.time(endTime(a.startTime, a.durationMin))}
          </span>
          <span className="block truncate text-sm text-gray-600">
            {a.serviceType?.name ?? t("invoices.cleaningService")}
            {a.series ? ` · ${describeRecurrence(t, a.series)}` : ""}
          </span>
          <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`portal.visitStatus.${a.status}`)}</Badge>
            {a.scheduleRequests.length > 0 && <Badge tone="orange">{t("portal.schedule.changeRequested")}</Badge>}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-gray-300" />
      </Link>
    </li>
  );
}

export default async function MySchedulePage() {
  const c = await requireCustomer();
  const { t } = c;
  if (!c.verified) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.schedule")}</h1>
        <Notice tone="warn">{t("portal.pending.schedule", { company: c.company.name })}</Notice>
      </div>
    );
  }
  const [upcoming, past] = await Promise.all([listMyAppointments(c, "upcoming", 60), listMyAppointments(c, "past", 30)]);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.schedule")}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("portal.schedule.subtitle")}</p>
      </div>
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.schedule.upcoming")}</h2>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white">
            <EmptyState icon={CalendarDays} title={t("portal.schedule.noUpcoming")} text={t("portal.schedule.noUpcomingText")} action={<LinkButton href="/portal/quote">{t("portal.home.requestQuote")}</LinkButton>} />
          </div>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((a) => (
              <Row key={a.id} a={a} c={c} />
            ))}
          </ul>
        )}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{t("portal.schedule.past")}</h2>
          <ul className="space-y-3">
            {past.map((a) => (
              <Row key={a.id} a={a} c={c} past />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
