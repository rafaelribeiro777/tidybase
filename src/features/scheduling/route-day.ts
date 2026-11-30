// Loads a day's jobs and supervisors for route planning (ADMIN group only — callers use requireCtx()).
import { db } from "@/lib/db";
import type { Ctx } from "@/lib/context";
import { timeToMinutes } from "@/lib/dates";
import { formatAddress, geocodeAddress } from "@/features/customers/geocode";
import type { RouteJob } from "@/features/scheduling/routing";

export type RouteBoardJob = RouteJob & {
  date: string;
  startTime: string;
  status: string;
  customerName: string;
  serviceName: string | null;
  address: string;
  employees: string[]; // first names of non-supervisor crew
};

export async function loadRouteDay(ctx: Ctx, date: string, opts: { geocodeMissing?: boolean } = {}) {
  const [appointments, supervisors] = await Promise.all([
    db.appointment.findMany({
      where: { companyId: ctx.companyId, date, status: { in: ["SCHEDULED", "IN_PROGRESS", "COMPLETED"] } },
      orderBy: { startTime: "asc" },
      include: {
        customer: { select: { name: true } },
        serviceType: { select: { name: true } },
        property: true,
        cleaners: { include: { cleaner: { select: { id: true, name: true, position: true } } } },
      },
    }),
    db.cleaner.findMany({ where: { companyId: ctx.companyId, active: true, position: "SUPERVISOR" }, orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
  ]);

  // Fill in missing map locations once, when an address-lookup provider is configured.
  if (opts.geocodeMissing) {
    for (const a of appointments) {
      const p = a.property;
      if (p.lat != null && p.lng != null) continue;
      const loc = await geocodeAddress(formatAddress(p), p.country);
      if (loc) {
        await db.property.update({ where: { id: p.id }, data: { lat: loc.lat, lng: loc.lng } });
        p.lat = loc.lat;
        p.lng = loc.lng;
      }
    }
  }

  const supervisorIds = new Set(supervisors.map((s) => s.id));
  const jobs: RouteBoardJob[] = appointments.map((a) => {
    const start = timeToMinutes(a.startTime);
    const sup = a.cleaners.find((c) => c.cleaner.position === "SUPERVISOR" && supervisorIds.has(c.cleanerId));
    return {
      id: a.id,
      date: a.date,
      startTime: a.startTime,
      start,
      end: start + a.durationMin,
      lat: a.property.lat,
      lng: a.property.lng,
      zip: a.property.zip,
      city: a.property.city,
      locked: a.status !== "SCHEDULED",
      currentSupervisorId: sup?.cleanerId ?? null,
      status: a.status,
      customerName: a.customer.name,
      serviceName: a.serviceType?.name ?? null,
      address: formatAddress(a.property),
      employees: a.cleaners.filter((c) => c.cleaner.position !== "SUPERVISOR").map((c) => c.cleaner.name.split(" ")[0]),
    };
  });
  return { jobs, supervisors };
}
