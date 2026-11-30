// Route planning for a day's jobs.
//
// Appointment times are fixed, so a supervisor's route is visited in time order; planning decides
// WHICH supervisor takes each job. Hard rule: a supervisor can't be at two jobs at once (no time
// overlap). Soft rule: there should be enough driving time between consecutive stops.
// Travel times are estimates: straight-line distance × road factor at city speed when coordinates
// are known, otherwise a rough ZIP/city guess (flagged as an estimate).

export type RouteJob = {
  id: string;
  start: number; // minutes from midnight
  end: number;
  lat: number | null;
  lng: number | null;
  zip: string;
  city: string;
  /** Jobs already in progress or finished keep their current supervisor. */
  locked: boolean;
  currentSupervisorId: string | null;
};

export type RoutePlan = { routes: { supervisorId: string; jobIds: string[] }[]; unassigned: string[] };

const ROAD_FACTOR = 1.35; // straight line → road distance
const CITY_SPEED_KMH = 35;
const PARKING_MIN = 5;
const BALANCE_WEIGHT = 20; // minutes of "cost" per squared job-count deviation from the average
const UNASSIGNED_PENALTY = 1000;
const SHORT_TRAVEL_WEIGHT = 4; // per minute of missing driving time between stops

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Estimated driving minutes between two jobs, and whether it's only a rough (no-coordinates) guess. */
export function travel(a: RouteJob, b: RouteJob): { minutes: number; km: number | null; rough: boolean } {
  if (a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
    const km = distanceKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) * ROAD_FACTOR;
    return { minutes: Math.round((km / CITY_SPEED_KMH) * 60 + PARKING_MIN), km: Math.round(km * 10) / 10, rough: false };
  }
  const sameZip = a.zip.trim() && a.zip.trim().slice(0, 5) === b.zip.trim().slice(0, 5);
  const sameCity = a.city.trim().toLowerCase() === b.city.trim().toLowerCase();
  return { minutes: sameZip ? 10 : sameCity ? 20 : 35, km: null, rough: true };
}

export type RouteLeg = { fromId: string; toId: string; minutes: number; km: number | null; rough: boolean; available: number; overlap: boolean; short: boolean };
export type RouteSummary = { supervisorId: string; jobIds: string[]; legs: RouteLeg[]; travelMinutes: number; km: number | null; overlaps: number; shortLegs: number };

/** Sort a route's jobs by time and compute its legs. */
export function summarizeRoute(supervisorId: string, jobIds: string[], byId: Map<string, RouteJob>): RouteSummary {
  const jobs = jobIds.map((id) => byId.get(id)!).filter(Boolean).sort((a, b) => a.start - b.start);
  const legs: RouteLeg[] = [];
  for (let i = 1; i < jobs.length; i++) {
    const a = jobs[i - 1];
    const b = jobs[i];
    const t = travel(a, b);
    const available = b.start - a.end;
    legs.push({ fromId: a.id, toId: b.id, minutes: t.minutes, km: t.km, rough: t.rough, available, overlap: available < 0, short: available >= 0 && available < t.minutes });
  }
  const kms = legs.map((l) => l.km);
  return {
    supervisorId,
    jobIds: jobs.map((j) => j.id),
    legs,
    travelMinutes: legs.reduce((s, l) => s + l.minutes, 0),
    km: kms.length && kms.every((k) => k != null) ? Math.round(kms.reduce((s, k) => s + (k ?? 0), 0) * 10) / 10 : null,
    overlaps: legs.filter((l) => l.overlap).length,
    shortLegs: legs.filter((l) => l.short).length,
  };
}

function cost(plan: RoutePlan, byId: Map<string, RouteJob>) {
  const counts = plan.routes.map((r) => r.jobIds.length);
  const avg = counts.reduce((s, n) => s + n, 0) / Math.max(1, counts.length);
  let total = plan.unassigned.length * UNASSIGNED_PENALTY;
  for (const r of plan.routes) {
    const s = summarizeRoute(r.supervisorId, r.jobIds, byId);
    if (s.overlaps) return Infinity; // never double-book
    total += s.travelMinutes;
    total += s.legs.reduce((sum, l) => sum + (l.short ? (l.minutes - l.available) * SHORT_TRAVEL_WEIGHT : 0), 0);
    total += BALANCE_WEIGHT * (r.jobIds.length - avg) ** 2;
  }
  return total;
}

function clone(plan: RoutePlan): RoutePlan {
  return { routes: plan.routes.map((r) => ({ supervisorId: r.supervisorId, jobIds: [...r.jobIds] })), unassigned: [...plan.unassigned] };
}

/**
 * Suggests which supervisor should take each job: greedy start in time order, then local search
 * (move one job / swap two jobs between routes) while total cost goes down.
 */
export function optimizeRoutes(jobs: RouteJob[], supervisorIds: string[]): RoutePlan {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const plan: RoutePlan = { routes: supervisorIds.map((supervisorId) => ({ supervisorId, jobIds: [] })), unassigned: [] };
  const routeOf = (sid: string | null) => plan.routes.find((r) => r.supervisorId === sid);

  // Locked jobs stay where they are.
  const free: RouteJob[] = [];
  for (const j of jobs) {
    const r = j.locked ? routeOf(j.currentSupervisorId) : undefined;
    if (j.locked && r) r.jobIds.push(j.id);
    else if (j.locked) plan.unassigned.push(j.id);
    else free.push(j);
  }

  // Greedy: in time order, add each job where it adds the least cost.
  for (const j of [...free].sort((a, b) => a.start - b.start)) {
    let best: { route: (typeof plan.routes)[number]; c: number } | null = null;
    for (const r of plan.routes) {
      r.jobIds.push(j.id);
      const c = cost(plan, byId);
      r.jobIds.pop();
      if (c < (best?.c ?? Infinity)) best = { route: r, c };
    }
    if (best && best.c < Infinity) best.route.jobIds.push(j.id);
    else plan.unassigned.push(j.id);
  }

  // Local search.
  let current = cost(plan, byId);
  const movable = new Set(free.map((j) => j.id));
  for (let pass = 0; pass < 40; pass++) {
    let improved = false;
    // Move a job (including from "unassigned") to another route.
    for (const id of movable) {
      const from = plan.routes.find((r) => r.jobIds.includes(id));
      for (const to of plan.routes) {
        if (to === from) continue;
        const trial = clone(plan);
        const tFrom = from ? trial.routes.find((r) => r.supervisorId === from.supervisorId)! : null;
        if (tFrom) tFrom.jobIds = tFrom.jobIds.filter((x) => x !== id);
        else trial.unassigned = trial.unassigned.filter((x) => x !== id);
        trial.routes.find((r) => r.supervisorId === to.supervisorId)!.jobIds.push(id);
        const c = cost(trial, byId);
        if (c + 0.01 < current) {
          plan.routes = trial.routes;
          plan.unassigned = trial.unassigned;
          current = c;
          improved = true;
          break;
        }
      }
    }
    // Swap two jobs between routes (restart the scan after each accepted swap).
    swaps: for (let i = 0; i < plan.routes.length; i++) {
      for (let k = i + 1; k < plan.routes.length; k++) {
        for (const a of [...plan.routes[i].jobIds]) {
          if (!movable.has(a)) continue;
          for (const b of [...plan.routes[k].jobIds]) {
            if (!movable.has(b)) continue;
            const trial = clone(plan);
            trial.routes[i].jobIds = trial.routes[i].jobIds.map((x) => (x === a ? b : x));
            trial.routes[k].jobIds = trial.routes[k].jobIds.map((x) => (x === b ? a : x));
            const c = cost(trial, byId);
            if (c + 0.01 < current) {
              plan.routes = trial.routes;
              current = c;
              improved = true;
              break swaps;
            }
          }
        }
      }
    }
    if (!improved) break;
  }
  // Present each route in visiting (time) order.
  plan.routes = plan.routes.map((r) => ({ supervisorId: r.supervisorId, jobIds: summarizeRoute(r.supervisorId, r.jobIds, byId).jobIds }));
  return plan;
}

/** Checks a plan (e.g. one proposed by the AI) against the day's jobs. Returns problems as i18n keys. */
export function validatePlan(plan: RoutePlan, jobs: RouteJob[], supervisorIds: string[]): string[] {
  const problems: string[] = [];
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const seen = new Set<string>();
  for (const r of plan.routes) {
    if (!supervisorIds.includes(r.supervisorId)) problems.push("routes.problem.unknownSupervisor");
    for (const id of r.jobIds) {
      if (!byId.has(id)) problems.push("routes.problem.unknownJob");
      if (seen.has(id)) problems.push("routes.problem.duplicate");
      seen.add(id);
    }
    if (summarizeRoute(r.supervisorId, r.jobIds, byId).overlaps) problems.push("routes.problem.overlap");
  }
  for (const id of plan.unassigned) {
    if (seen.has(id)) problems.push("routes.problem.duplicate");
    seen.add(id);
  }
  for (const j of jobs) {
    if (!seen.has(j.id)) problems.push("routes.problem.missing");
    if (j.locked) {
      const r = plan.routes.find((x) => x.jobIds.includes(j.id));
      if ((r?.supervisorId ?? null) !== j.currentSupervisorId) problems.push("routes.problem.lockedMoved");
    }
  }
  return [...new Set(problems)];
}

/** Google Maps driving directions through a route's addresses, in order. */
export function mapsRouteLink(addresses: string[]) {
  if (!addresses.length) return null;
  if (addresses.length === 1) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addresses[0])}`;
  const origin = addresses[0];
  const destination = addresses[addresses.length - 1];
  const waypoints = addresses.slice(1, -1);
  const params = new URLSearchParams({ api: "1", origin, destination, travelmode: "driving" });
  if (waypoints.length) params.set("waypoints", waypoints.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
