import Link from "next/link";
import { CalendarDays, ChevronRight, Clock } from "lucide-react";
import { requireCustomer, type CustomerCtx } from "@/features/portal/customer-auth";
import { endTime } from "@/lib/dates";
import { formatAddress } from "@/features/customers/geocode";
import { APPOINTMENT_TONES, describeRecurrence } from "@/lib/status";
import { listMyAppointments } from "@/features/portal/portal-data";
import { Badge, EmptyState, LinkButton, Notice, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.schedule") };
}

type Appt = Awaited<ReturnType<typeof listMyAppointments>>[number];

function Row({ a, c, past }: { a: Appt; c: CustomerCtx; past?: boolean }) {
  const { t, fmt } = c;
  return (
    <li>
      <Link
        href={`/portal/schedule/${a.id}`}
        className="group flex items-center gap-4 rounded-2xl border border-gray-200/80 bg-white p-4 shadow-soft transition-[border-color,box-shadow] hover:border-brand-300 hover:shadow-lift"
      >
        <span
          className={cn(
            "flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl ring-1 ring-inset",
            past ? "bg-gray-50 text-gray-500 ring-gray-200" : "bg-brand-50 text-brand-800 ring-brand-100",
          )}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide">{fmt.weekday(a.date)}</span>
          <span className="text-xl font-semibold leading-none">{a.date.slice(8, 10)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold first-letter:uppercase", past ? "text-gray-700" : "text-gray-900")}>{fmt.date(a.date, "long")}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-600">
            <Clock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
            <span className="truncate">
              {fmt.time(a.startTime)} – {fmt.time(endTime(a.startTime, a.durationMin))}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-sm text-gray-500">
            {a.serviceType?.name ?? t("invoices.cleaningService")}
            {a.series ? ` · ${describeRecurrence(t, a.series)}` : ""}
          </span>
          <span className="block truncate text-xs text-gray-500">{formatAddress(a.property)}</span>
          <span className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`portal.visitStatus.${a.status}`)}</Badge>
            {a.scheduleRequests.length > 0 && <Badge tone="orange">{t("portal.schedule.changeRequested")}</Badge>}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-400" aria-hidden />
      </Link>
    </li>
  );
}

/** Visits grouped under a month heading ("December 2026"), keeping their order. */
function ByMonth({ list, c, past }: { list: Appt[]; c: CustomerCtx; past?: boolean }) {
  const groups: { month: string; items: Appt[] }[] = [];
  for (const a of list) {
    const key = a.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === key) last.items.push(a);
    else groups.push({ month: key, items: [a] });
  }
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.month}>
          <h3 className="mb-2 px-1 text-sm font-medium text-gray-700 first-letter:uppercase">{c.fmt.monthYear(`${g.month}-01`)}</h3>
          <ul className="space-y-2.5">
            {g.items.map((a) => (
              <Row key={a.id} a={a} c={c} past={past} />
            ))}
          </ul>
        </div>
      ))}
    </div>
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
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">{t("portal.schedule.upcoming")}</h2>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-gray-200/80 bg-white shadow-soft">
            <EmptyState icon={CalendarDays} title={t("portal.schedule.noUpcoming")} text={t("portal.schedule.noUpcomingText")} action={<LinkButton href="/portal/quote">{t("portal.home.requestQuote")}</LinkButton>} />
          </div>
        ) : (
          <ByMonth list={upcoming} c={c} />
        )}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">{t("portal.schedule.past")}</h2>
          <ByMonth list={past} c={c} past />
        </section>
      )}
    </div>
  );
}
