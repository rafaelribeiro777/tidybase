import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight, CalendarX2, Route } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays, addMonths, isDate, startOfMonth, startOfWeek, endOfMonth } from "@/lib/dates";
import { ensureGenerated } from "@/features/scheduling/recurrence";
import { AppointmentCard, type ApptView } from "@/features/scheduling/appointment-card";
import { Card, EmptyState, LinkButton, PageHeader, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.schedule") };
}

type View = "day" | "week" | "month";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const view: View = sp.view === "day" || sp.view === "month" ? sp.view : "week";
  const date = isDate(sp.date) ? sp.date : today;
  const cleanerFilter = sp.cleaner || "";

  let from: string, to: string, prev: string, next: string, title: string;
  if (view === "day") {
    from = to = date;
    prev = addDays(date, -1);
    next = addDays(date, 1);
    title = fmt.date(date, "full");
  } else if (view === "week") {
    from = startOfWeek(date);
    to = addDays(from, 6);
    prev = addDays(date, -7);
    next = addDays(date, 7);
    title = `${fmt.dayMonth(from)} – ${fmt.date(to)}`;
  } else {
    from = startOfWeek(startOfMonth(date));
    to = addDays(from, 41);
    prev = addMonths(startOfMonth(date), -1);
    next = addMonths(startOfMonth(date), 1);
    title = fmt.monthYear(date);
  }

  await ensureGenerated(ctx.companyId, to);
  const [appointments, cleaners] = await Promise.all([
    db.appointment.findMany({
      where: {
        companyId: ctx.companyId,
        date: { gte: from, lte: to },
        ...(cleanerFilter === "none" ? { cleaners: { none: {} } } : cleanerFilter ? { cleaners: { some: { cleanerId: cleanerFilter } } } : {}),
      },
      include: {
        customer: { select: { name: true } },
        property: { select: { street: true, unit: true, city: true } },
        serviceType: { select: { name: true } },
        cleaners: { include: { cleaner: { select: { id: true, name: true, color: true } } } },
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    db.cleaner.findMany({ where: { companyId: ctx.companyId, active: true }, orderBy: { name: "asc" } }),
  ]);
  const byDate = new Map<string, ApptView[]>();
  for (const a of appointments) {
    const list = byDate.get(a.date) ?? [];
    list.push(a);
    byDate.set(a.date, list);
  }

  const q = (p: Record<string, string>) => {
    const s = new URLSearchParams({ view, date, ...(cleanerFilter ? { cleaner: cleanerFilter } : {}), ...p });
    return `/schedule?${s.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title={t("nav.schedule")}
        subtitle={t("schedule.subtitle")}
        actions={
          <>
            <LinkButton href={`/schedule/routes?date=${date}`} variant="secondary" icon={Route}>
              {t("routes.title")}
            </LinkButton>
            <LinkButton href={`/schedule/new?date=${date}`} icon={CalendarPlus}>
              {t("appointments.new")}
            </LinkButton>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={q({ date: today })} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
            {t("schedule.today")}
          </Link>
          <div className="flex rounded-lg border border-gray-300 bg-white">
            <Link href={q({ date: prev })} className="px-2 py-1.5 text-gray-600 hover:bg-gray-50" aria-label={t("schedule.previous")}>
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <Link href={q({ date: next })} className="border-l border-gray-300 px-2 py-1.5 text-gray-600 hover:bg-gray-50" aria-label={t("schedule.next")}>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <h2 className="ml-1 text-base font-semibold first-letter:uppercase text-gray-900">{title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action="/schedule" className="flex items-center gap-2">
            <input type="hidden" name="view" value={view} />
            <input type="hidden" name="date" value={date} />
            <select
              name="cleaner"
              defaultValue={cleanerFilter}
              className="rounded-lg border border-gray-300 bg-white py-1.5 pl-2 pr-8 text-sm text-gray-700"
              aria-label={t("schedule.filterCleaner")}
            >
              <option value="">{t("schedule.allCleaners")}</option>
              <option value="none">{t("appointments.unassigned")}</option>
              {cleaners.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">{t("common.apply")}</button>
          </form>
          <div className="flex rounded-lg border border-gray-300 bg-white p-0.5">
            {(["day", "week", "month"] as View[]).map((v) => (
              <Link
                key={v}
                href={q({ view: v })}
                className={cn("rounded-md px-3 py-1 text-sm font-medium", v === view ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100")}
              >
                {t(`schedule.${v}`)}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {view === "day" && (
        <Card padded={false}>
          {(byDate.get(date) ?? []).length === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={t("schedule.emptyDay")}
              action={
                <LinkButton href={`/schedule/new?date=${date}`} variant="secondary" icon={CalendarPlus}>
                  {t("appointments.new")}
                </LinkButton>
              }
            />
          ) : (
            <ul className="divide-y divide-gray-100">
              {(byDate.get(date) ?? []).map((a) => (
                <li key={a.id} className="p-3 sm:p-4">
                  <AppointmentCard a={a} t={t} fmt={fmt} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {view === "week" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const list = byDate.get(d) ?? [];
            return (
              <div key={d} className={cn("min-h-[8rem] rounded-xl border bg-white p-2 shadow-soft", d === today ? "border-brand-500" : "border-gray-200")}>
                <Link href={q({ view: "day", date: d })} className="mb-2 flex items-baseline justify-between px-1 hover:underline">
                  <span className="text-xs font-medium uppercase text-gray-500">{fmt.weekday(d)}</span>
                  <span className={cn("text-sm font-semibold", d === today ? "text-brand-700" : "text-gray-900")}>{fmt.dayMonth(d)}</span>
                </Link>
                <div className="space-y-2">
                  {list.map((a) => (
                    <AppointmentCard key={a.id} a={a} t={t} fmt={fmt} compact />
                  ))}
                  {list.length === 0 && (
                    <Link href={`/schedule/new?date=${d}`} className="block rounded-lg border border-dashed border-gray-200 py-3 text-center text-xs text-gray-400 hover:border-brand-500 hover:text-brand-700">
                      + {t("common.add")}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "month" && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-soft">
          <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
            {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => (
              <div key={d} className="px-2 py-2 text-center text-xs font-medium uppercase text-gray-500">
                {fmt.weekday(d)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d) => {
              const list = byDate.get(d) ?? [];
              const inMonth = d >= startOfMonth(date) && d <= endOfMonth(date);
              return (
                <Link
                  key={d}
                  href={q({ view: "day", date: d })}
                  className={cn("min-h-[5.5rem] border-b border-r border-gray-100 p-1.5 hover:bg-gray-50", !inMonth && "bg-gray-50/60")}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs",
                      d === today ? "bg-brand-600 font-semibold text-white" : inMonth ? "text-gray-900" : "text-gray-400",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <div className="mt-1 space-y-0.5">
                    {list.slice(0, 3).map((a) => (
                      <p
                        key={a.id}
                        className={cn(
                          "truncate rounded px-1 text-[11px]",
                          a.status === "COMPLETED" ? "bg-emerald-50 text-emerald-800" : a.status === "CANCELLED" || a.status === "SKIPPED" ? "text-gray-400 line-through" : "bg-sky-50 text-sky-800",
                        )}
                      >
                        <span className="hidden sm:inline">{fmt.time(a.startTime)} </span>
                        {a.customer.name}
                      </p>
                    ))}
                    {list.length > 3 && <p className="px-1 text-[11px] text-gray-500">{t("schedule.more", { count: list.length - 3 })}</p>}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

