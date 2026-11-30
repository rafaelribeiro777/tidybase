import { Tabs } from "@/components/ui";
import type { T } from "@/lib/i18n/translate";

export function TeamTabs({ active, t }: { active: string; t: T }) {
  return (
    <Tabs
      active={active}
      tabs={[
        { key: "team", href: "/team", label: t("team.tab") },
        { key: "payroll", href: "/team/payroll", label: t("payroll.tab") },
        { key: "training", href: "/team/training", label: t("training.tab") },
      ]}
    />
  );
}
