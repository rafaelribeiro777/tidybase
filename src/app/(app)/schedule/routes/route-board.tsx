"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Car, ChevronLeft, ChevronRight, ExternalLink, Loader2, MapPinOff, Save, Sparkles, Undo2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { addDays, endTime } from "@/lib/dates";
import { mapsRouteLink, summarizeRoute, type RouteLeg } from "@/features/scheduling/routing";
import { APPOINTMENT_TONES } from "@/lib/status";
import type { RouteBoardJob } from "@/features/scheduling/route-day";
import { saveRoutes, suggestRoutes, type RouteSuggestion } from "@/features/scheduling/route-actions";
import { ActionForm, SubmitButton } from "@/components/form";
import { useToast } from "@/components/toast";
import { Badge, Card, EmptyState, Notice, buttonClass, cn } from "@/components/ui";

type Supervisor = { id: string; name: string; color: string };

export function RouteBoard({
  date,
  today,
  jobs,
  supervisors,
  aiAvailable,
  geocoding,
}: {
  date: string;
  today: string;
  jobs: RouteBoardJob[];
  supervisors: Supervisor[];
  aiAvailable: boolean;
  geocoding: boolean;
}) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const initial = useMemo(() => Object.fromEntries(jobs.map((j) => [j.id, j.currentSupervisorId])) as Record<string, string | null>, [jobs]);
  const [assign, setAssign] = useState<Record<string, string | null>>(initial);
  const [suggestion, setSuggestion] = useState<RouteSuggestion | null>(null);
  const [suggesting, startSuggest] = useTransition();
  const byId = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const changed = jobs.filter((j) => assign[j.id] !== initial[j.id]).map((j) => j.id);
  const dirty = changed.length > 0;
  const missingCoords = jobs.filter((j) => j.lat == null || j.lng == null).length;

  const routes = supervisors.map((s) => summarizeRoute(s.id, jobs.filter((j) => assign[j.id] === s.id).map((j) => j.id), byId));
  const unassigned = jobs.filter((j) => !assign[j.id]).sort((a, b) => a.start - b.start);
  const plan = {
    date,
    routes: routes.map((r) => ({ supervisorId: r.supervisorId, jobIds: r.jobIds })),
    unassigned: unassigned.map((j) => j.id),
  };

  function suggest() {
    startSuggest(async () => {
      const res = await suggestRoutes(date);
      if (!res.ok) {
        toast(t(res.message), "error");
        return;
      }
      const next: Record<string, string | null> = {};
      for (const j of jobs) next[j.id] = null;
      for (const r of res.suggestion.plan.routes) for (const id of r.jobIds) next[id] = r.supervisorId;
      setAssign(next);
      setSuggestion(res.suggestion);
    });
  }

  const nav = (d: string) => `/schedule/routes?date=${d}`;
  const legText = (l: RouteLeg) => {
    const base = l.km != null ? t("routes.legDrive", { min: l.minutes, km: fmt.number(l.km, 1) }) : t("routes.legDriveRough", { min: l.minutes });
    if (l.overlap) return t("routes.legOverlap");
    if (l.short) return `${base} · ${t("routes.legShort", { available: Math.max(0, l.available) })}`;
    return base;
  };

  const JobCard = ({ j, stop }: { j: RouteBoardJob; stop?: number }) => (
    <div className={cn("rounded-xl border bg-white p-3 shadow-soft", changed.includes(j.id) ? "border-brand-500 ring-1 ring-brand-500/30" : "border-gray-200")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
            {stop != null && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-900 px-1.5 text-[11px] font-semibold text-white">{stop}</span>}
            <span className="tabular-nums">
              {fmt.time(j.startTime)} – {fmt.time(endTime(j.startTime, j.end - j.start))}
            </span>
          </p>
          <Link href={`/schedule/${j.id}`} className="mt-0.5 block truncate text-sm text-gray-900 hover:underline">
            {j.customerName}
          </Link>
          <p className="flex min-w-0 items-center gap-1 text-xs text-gray-500">
            {(j.lat == null || j.lng == null) && <MapPinOff className="h-3 w-3 shrink-0 text-orange-600" aria-label={t("routes.noLocation")} />}
            <span className="truncate">{j.address}</span>
          </p>
          {j.employees.length > 0 && <p className="text-xs text-gray-500">{t("routes.crew", { names: j.employees.join(", ") })}</p>}
        </div>
        <Badge tone={APPOINTMENT_TONES[j.status]} className="shrink-0 whitespace-nowrap">{t(`status.appointment.${j.status}`)}</Badge>
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
        <span className="shrink-0">{t("routes.route")}</span>
        <select
          value={assign[j.id] ?? ""}
          disabled={j.locked}
          title={j.locked ? t("routes.lockedHint") : undefined}
          onChange={(e) => setAssign((a) => ({ ...a, [j.id]: e.target.value || null }))}
          className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white py-1 pl-2 pr-7 text-xs disabled:bg-gray-50"
        >
          <option value="">{t("routes.notOnRoute")}</option>
          {supervisors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Day navigation + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={nav(today)} className="flex h-9 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 shadow-soft hover:bg-gray-50">
            {t("schedule.today")}
          </Link>
          <div className="flex h-9 shrink-0 overflow-hidden rounded-lg border border-gray-300 bg-white shadow-soft">
            <Link href={nav(addDays(date, -1))} className="flex items-center px-2.5 text-gray-600 hover:bg-gray-50" aria-label={t("schedule.previous")}>
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <Link href={nav(addDays(date, 1))} className="flex items-center border-l border-gray-300 px-2.5 text-gray-600 hover:bg-gray-50" aria-label={t("schedule.next")}>
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <h2 className="ml-1 text-base font-semibold text-gray-900 first-letter:uppercase">{fmt.date(date, "full")}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={suggest} disabled={suggesting || !jobs.length || !supervisors.length} className={buttonClass("secondary", "md")}>
            {suggesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-brand-600" />}
            {suggesting ? t("routes.suggesting") : t("routes.suggest")}
          </button>
          {dirty && (
            <button
              type="button"
              onClick={() => {
                setAssign(initial);
                setSuggestion(null);
              }}
              className={buttonClass("ghost", "md")}
            >
              <Undo2 className="h-4 w-4" /> {t("routes.discard")}
            </button>
          )}
          <ActionForm
            action={saveRoutes}
            onSuccess={() => {
              setSuggestion(null);
              router.refresh();
            }}
          >
            <input type="hidden" name="plan" value={JSON.stringify(plan)} />
            <SubmitButton icon={<Save className="h-4 w-4" />} variant={dirty ? "primary" : "secondary"}>
              {dirty ? t("routes.saveCount", { count: changed.length }) : t("routes.save")}
            </SubmitButton>
          </ActionForm>
        </div>
      </div>

      <p className="text-xs text-gray-500">{aiAvailable ? t("routes.aiOn") : t("routes.aiOff")}</p>

      {suggestion && (
        <Notice tone="success">
          <p className="flex items-center gap-1.5 font-medium">
            <Sparkles className="h-4 w-4" /> {suggestion.source === "ai" ? t("routes.byAi") : t("routes.byOptimizer")}
          </p>
          {suggestion.summary && <p className="mt-1">{suggestion.summary}</p>}
          {suggestion.aiProblem && <p className="mt-1 text-xs">{t("routes.aiNotUsed", { reason: t(suggestion.aiProblem) })}</p>}
          <p className="mt-1 text-xs">{dirty ? t("routes.reviewThenSave", { count: changed.length }) : t("routes.alreadyBest")}</p>
        </Notice>
      )}

      {missingCoords > 0 && (
        <Notice tone="warn">
          {t("routes.missingCoords", { count: missingCoords })} {geocoding ? t("routes.missingCoordsGeo") : t("routes.missingCoordsNoGeo")}
        </Notice>
      )}

      {!supervisors.length ? (
        <Card>
          <EmptyState
            title={t("routes.noSupervisors")}
            text={t("routes.noSupervisorsText")}
            action={
              <Link href="/team" className={buttonClass("primary")}>
                {t("nav.team")}
              </Link>
            }
          />
        </Card>
      ) : !jobs.length ? (
        <Card>
          <EmptyState title={t("routes.noJobs")} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3 [&>*]:min-w-0">
          {unassigned.length > 0 && (
            <Card title={<span className="flex items-center gap-2 text-orange-800"><AlertTriangle className="h-4 w-4" /> {t("routes.unassigned", { count: unassigned.length })}</span>}>
              <div className="space-y-2">
                {unassigned.map((j) => (
                  <JobCard key={j.id} j={j} />
                ))}
              </div>
            </Card>
          )}
          {routes.map((r) => {
            const s = supervisors.find((x) => x.id === r.supervisorId)!;
            const link = mapsRouteLink(r.jobIds.map((id) => byId.get(id)!.address));
            return (
              <Card
                key={r.supervisorId}
                title={
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </span>
                }
                actions={
                  link ? (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                      {t("routes.openMaps")} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : undefined
                }
              >
                <p className="mb-3 text-xs text-gray-500">
                  {r.jobIds.length
                    ? t("routes.routeSummary", {
                        stops: r.jobIds.length,
                        drive: t("common.durationValue", { h: Math.floor(r.travelMinutes / 60), m: String(r.travelMinutes % 60).padStart(2, "0") }),
                      }) + (r.km != null ? ` · ${fmt.number(r.km, 1)} km` : "")
                    : t("routes.emptyRoute")}
                </p>
                {suggestion?.notes[r.supervisorId] && <p className="mb-3 rounded-md bg-brand-50 px-2.5 py-1.5 text-xs text-brand-800">{suggestion.notes[r.supervisorId]}</p>}
                <div className="space-y-1">
                  {r.jobIds.map((id, i) => {
                    const leg = i > 0 ? r.legs[i - 1] : null;
                    return (
                      <div key={id}>
                        {leg && (
                          <p
                            className={cn(
                              "flex items-center gap-1.5 py-1 pl-3 text-xs",
                              leg.overlap ? "font-medium text-red-700" : leg.short ? "text-orange-700" : "text-gray-500",
                            )}
                          >
                            {leg.overlap || leg.short ? <AlertTriangle className="h-3.5 w-3.5" /> : <Car className="h-3.5 w-3.5" />}
                            {legText(leg)}
                          </p>
                        )}
                        <JobCard j={byId.get(id)!} stop={i + 1} />
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-xs text-gray-500">{t("routes.estimateNote")}</p>
    </div>
  );
}
