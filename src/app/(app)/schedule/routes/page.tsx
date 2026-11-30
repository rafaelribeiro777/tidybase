import { requireCtx } from "@/lib/context";
import { isDate } from "@/lib/dates";
import { geocodingAvailable } from "@/features/customers/geocode";
import { loadRouteDay } from "@/features/scheduling/route-day";
import { routeAiAvailable } from "@/features/scheduling/route-ai";
import { PageHeader } from "@/components/ui";
import { RouteBoard } from "./route-board";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("routes.title") };
}

// Route planning for Owners and Managers (the ADMIN group). Supervisors only see their own route.
export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date: raw } = await searchParams;
  const ctx = await requireCtx();
  const date = isDate(raw) ? raw : ctx.today;
  const { jobs, supervisors } = await loadRouteDay(ctx, date);
  return (
    <div>
      <PageHeader title={ctx.t("routes.title")} subtitle={ctx.t("routes.subtitle")} back={{ href: `/schedule?view=day&date=${date}`, label: ctx.t("nav.schedule") }} />
      <RouteBoard
        key={date + jobs.map((j) => `${j.id}:${j.currentSupervisorId}`).join(",")}
        date={date}
        today={ctx.today}
        jobs={jobs}
        supervisors={supervisors}
        aiAvailable={routeAiAvailable()}
        geocoding={geocodingAvailable()}
      />
    </div>
  );
}
