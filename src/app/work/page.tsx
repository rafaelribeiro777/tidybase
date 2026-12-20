import Link from "next/link";
import { CalendarX2, CheckCircle2, ChevronRight, ExternalLink, GraduationCap, MapPin, Route } from "lucide-react";
import { db } from "@/lib/db";
import { requireWorker } from "@/lib/context";
import { addDays, endTime } from "@/lib/dates";
import { mapsRouteLink } from "@/features/scheduling/routing";
import { APPOINTMENT_TONES } from "@/lib/status";
import { listWorkerJobs } from "@/features/jobs/job-access";
import { Badge, Card, EmptyState, cn } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await requireWorker();
  return { title: t("work.nav.jobs") };
}

export default async function WorkHome() {
  const m = await requireWorker();
  const { t, fmt, today } = m;
  const jobs = await listWorkerJobs(m, addDays(today, -7), addDays(today, 21));
  // Own mandatory training still to do (shown as a reminder).
  const training = await db.trainingAssignment.findMany({ where: { companyId: m.companyId, cleanerId: m.cleanerId, status: { not: "COMPLETED" }, required: true }, select: { dueDate: true } });
  // Today and later (including jobs finished today, which stay in place marked as done); earlier finished jobs below.
  const upcoming = jobs.filter((j) => j.date >= today);
  const recent = jobs.filter((j) => j.date < today && j.status === "COMPLETED").reverse().slice(0, 8);
  const byDate = new Map<string, typeof upcoming>();
  for (const j of upcoming) byDate.set(j.date, [...(byDate.get(j.date) ?? []), j]);
  // Supervisors: today's remaining stops, in route order, as one Google Maps route.
  const todayStops = upcoming
    .filter((j) => j.date === today && j.status !== "COMPLETED" && j.fullAddress)
    .sort((a, b) => (a.routeOrder ?? 999) - (b.routeOrder ?? 999) || a.startTime.localeCompare(b.startTime));
  const todayRoute = mapsRouteLink(todayStops.map((j) => j.fullAddress!));

  const JobRow = ({ j }: { j: (typeof jobs)[number] }) => {
    const done = j.status === "COMPLETED";
    const badge = <Badge tone={APPOINTMENT_TONES[j.status]}>{t(`status.appointment.${j.status}`)}</Badge>;
    return (
      <Link
        href={`/work/jobs/${j.id}`}
        className={cn("flex min-h-[4.5rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 active:bg-gray-100", done && "bg-emerald-50/40")}
      >
        <div className={cn("w-[4.75rem] shrink-0 border-r pr-3 tabular-nums", done ? "border-emerald-200" : j.status === "IN_PROGRESS" ? "border-orange-300" : "border-brand-300")}>
          <p className={cn("text-sm font-semibold", done ? "text-gray-500" : "text-gray-900")}>{fmt.time(j.startTime)}</p>
          <p className="text-xs text-gray-500">{fmt.time(endTime(j.startTime, j.durationMin))}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("flex items-center gap-1.5 text-sm font-medium", done ? "text-gray-500" : "text-gray-900")}>
            {done && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
            {j.routeOrder != null && (
              <span className="shrink-0 rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-semibold leading-none text-brand-100">{t("work.stop", { n: j.routeOrder })}</span>
            )}
            <span className="truncate">{j.serviceName ?? t("invoices.cleaningService")}</span>
          </p>
          {j.addressLine && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">{j.addressLine}</span>
            </p>
          )}
          {/* Phones: the status sits under the title so the title and address get the full width. */}
          <div className="mt-1.5 sm:hidden">{badge}</div>
        </div>
        <div className="hidden shrink-0 sm:block">{badge}</div>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
      </Link>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("work.myJobs")}</h1>
        <p className="mt-1 text-sm text-gray-500">{m.role === "SUPERVISOR" ? t("work.supervisorIntro") : t("work.employeeIntro")}</p>
      </div>
      {training.length > 0 && (
        <Link href="/work/training" className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-gray-900 shadow-soft hover:border-brand-500">
          <GraduationCap className="h-5 w-5 shrink-0 text-brand-600" />
          <span className="flex-1 text-sm font-medium">
            {t("training.homeBanner", { count: training.length })}
            {training.some((a) => a.dueDate && a.dueDate < today) && <span className="ml-1 font-normal text-red-700">· {t("training.someOverdue")}</span>}
          </span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      )}
      {todayRoute && (
        <a
          href={todayRoute}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900 hover:bg-brand-100"
        >
          <Route className="h-5 w-5 shrink-0 text-brand-700" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{t("work.todayRoute")}</span>
            <span className="block text-xs text-brand-800">{t("work.todayRouteStops", { count: todayStops.length })}</span>
          </span>
          <ExternalLink className="h-4 w-4 shrink-0" />
        </a>
      )}
      {byDate.size === 0 ? (
        <Card>
          <EmptyState icon={CalendarX2} title={t("work.noUpcoming")} />
        </Card>
      ) : (
        [...byDate.entries()].map(([date, list]) => (
          <section key={date}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-700">
              {date === today && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-brand-100">{t("schedule.today")}</span>}
              <span className="inline-block first-letter:uppercase">{fmt.date(date, "full")}</span>
            </h2>
            <Card padded={false}>
              <ul className="divide-y divide-gray-100">
                {list.map((j) => (
                  <li key={j.id}>
                    <JobRow j={j} />
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ))
      )}
      {recent.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-700">{t("work.recentlyCompleted")}</h2>
          <Card padded={false}>
            <ul className="divide-y divide-gray-100">
              {recent.map((j) => (
                <li key={j.id}>
                  <JobRow j={j} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
