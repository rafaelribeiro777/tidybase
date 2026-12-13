import { KeyRound, Lock } from "lucide-react";
import type { T } from "@/lib/i18n/translate";
import { HOME_ACCESS_FIELDS, SENSITIVE_ACCESS_FIELDS, type HomeAccessData } from "@/features/portal/portal-constants";

/**
 * Household instructions on a job, shown prominently to the people doing it. Contains only
 * operational instructions — never the customer's name, phone, email or address.
 */
export function HomeAccessCard({ data, hidden, t }: { data: HomeAccessData | null; hidden?: boolean; t: T }) {
  if (hidden) {
    return (
      <p className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
        <Lock className="h-4 w-4 text-gray-400" /> {t("work.accessClosed")}
      </p>
    );
  }
  const fields = HOME_ACCESS_FIELDS.filter((f) => data?.[f]);
  if (!fields.length) return null;
  return (
    <section className="overflow-hidden rounded-xl border-2 border-orange-300 bg-orange-50 shadow-soft">
      <header className="flex items-center gap-2 border-b border-orange-200 px-5 py-3">
        <KeyRound className="h-5 w-5 text-orange-700" />
        <h2 className="text-sm font-semibold text-orange-950">{t("portal.access.title")}</h2>
      </header>
      <dl className="grid gap-x-6 gap-y-3 p-5 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f} className={f === "entry" || f === "other" ? "sm:col-span-2" : undefined}>
            <dt className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-orange-800">
              {SENSITIVE_ACCESS_FIELDS.includes(f) && <Lock className="h-3 w-3" />}
              {t(`portal.access.fields.${f}`)}
            </dt>
            <dd className="mt-0.5 whitespace-pre-line text-base text-gray-900 [overflow-wrap:anywhere]">{data![f]}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-orange-200 px-5 py-2 text-[11px] text-orange-800">{t("work.accessConfidential")}</p>
    </section>
  );
}
