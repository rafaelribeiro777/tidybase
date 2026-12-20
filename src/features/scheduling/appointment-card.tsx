import Link from "next/link";
import { Repeat } from "lucide-react";
import type { Formatters } from "@/lib/format";
import type { T } from "@/lib/i18n/translate";
import { endTime } from "@/lib/dates";
import { APPOINTMENT_TONES } from "@/lib/status";
import { Badge, cn } from "@/components/ui";

export type ApptView = {
  id: string;
  date: string;
  startTime: string;
  durationMin: number;
  priceCents: number;
  status: string;
  seriesId: string | null;
  customer: { name: string };
  property: { street: string; unit: string | null; city: string };
  serviceType: { name: string } | null;
  cleaners: { cleaner: { id: string; name: string; color: string } }[];
};

export function CleanerDots({ cleaners, t }: { cleaners: ApptView["cleaners"]; t: T }) {
  if (!cleaners.length) return <span className="text-xs text-orange-700">{t("appointments.unassigned")}</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {cleaners.map(({ cleaner }) => (
        <span key={cleaner.id} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-700">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cleaner.color }} />
          {cleaner.name.split(" ")[0]}
        </span>
      ))}
    </span>
  );
}

export function AppointmentCard({ a, t, fmt, compact }: { a: ApptView; t: T; fmt: Formatters; compact?: boolean }) {
  const muted = a.status === "CANCELLED" || a.status === "SKIPPED";
  return (
    <Link
      href={`/schedule/${a.id}`}
      className={cn(
        "block rounded-lg border bg-white px-3 py-2 text-left shadow-soft transition hover:border-brand-500 hover:shadow-lift",
        muted ? "border-gray-200 opacity-60" : "border-gray-200",
        a.status === "COMPLETED" && "border-l-4 border-l-emerald-500",
        a.status === "IN_PROGRESS" && "border-l-4 border-l-orange-600",
        a.status === "SCHEDULED" && "border-l-4 border-l-brand-500",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium tabular-nums text-gray-500">
          {fmt.time(a.startTime)}
          {!compact && ` – ${fmt.time(endTime(a.startTime, a.durationMin))}`}
        </p>
        <span className="flex items-center gap-1">
          {compact &&
            (a.cleaners.length ? (
              <span className="flex -space-x-0.5" title={a.cleaners.map(({ cleaner }) => cleaner.name).join(", ")}>
                {a.cleaners.map(({ cleaner }) => (
                  <span key={cleaner.id} className="h-2 w-2 rounded-full ring-1 ring-white" style={{ backgroundColor: cleaner.color }} />
                ))}
              </span>
            ) : (
              <span className="h-2 w-2 rounded-full border border-orange-600" title={t("appointments.unassigned")} />
            ))}
          {a.seriesId && <Repeat className="h-3 w-3 text-gray-400" aria-label={t("appointments.recurring")} />}
        </span>
      </div>
      <p className={cn("truncate text-sm font-medium text-gray-900", muted && "line-through")}>{a.customer.name}</p>
      <p className="truncate text-xs text-gray-500">
        {a.property.street}
        {a.property.unit ? `, ${a.property.unit}` : ""}, {a.property.city}
      </p>
      {!compact && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
          <CleanerDots cleaners={a.cleaners} t={t} />
          <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
        </div>
      )}
    </Link>
  );
}
