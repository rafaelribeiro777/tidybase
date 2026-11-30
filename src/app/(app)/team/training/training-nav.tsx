import Link from "next/link";
import type { T } from "@/lib/i18n/translate";
import { cn } from "@/components/ui";

/** Sub-navigation inside Team → Training. */
export function TrainingNav({ active, t }: { active: "progress" | "courses" | "onboarding"; t: T }) {
  const items = [
    { key: "progress", href: "/team/training", label: t("training.nav.progress") },
    { key: "courses", href: "/team/training/courses", label: t("training.nav.courses") },
    { key: "onboarding", href: "/team/training/onboarding", label: t("training.nav.onboarding") },
  ];
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          className={cn("rounded-full border px-3 py-1 text-sm", active === i.key ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}
