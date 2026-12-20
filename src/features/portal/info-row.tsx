import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui";

/** One labelled fact with an icon (service, frequency, address...) on the portal's visit cards. Use inside a <dl>. */
export function InfoRow({ icon: Icon, label, value, className }: { icon: LucideIcon; label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 ring-1 ring-inset ring-gray-100">
        <Icon className="h-4 w-4 text-brand-600" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</dt>
        <dd className="mt-0.5 whitespace-pre-line break-words text-gray-900">{value}</dd>
      </div>
    </div>
  );
}
