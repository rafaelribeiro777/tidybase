"use client";

// The to-do checklist of ONE cleaning, on its Edit cleaning page. One item per line.
import { useRouter } from "next/navigation";
import { ListChecks, RotateCcw, Save } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { saveVisitChecklist } from "@/features/scheduling/appointment-actions";
import { ActionButton, ActionForm, SubmitButton, Textarea } from "@/components/form";
import { Badge, Card } from "@/components/ui";

export function VisitChecklist({
  id,
  labels,
  customized,
  outdated,
  editable,
  doneCount,
}: {
  id: string;
  labels: string[];
  customized: boolean;
  /** Not hand-edited, but different from the current default (e.g. copied before it changed). */
  outdated: boolean;
  editable: boolean;
  doneCount: number;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const title = (
    <span className="inline-flex items-center gap-2">
      <ListChecks className="h-4 w-4 text-gray-500" />
      {t("appointments.checklistTitle")}
    </span>
  );
  const badge = customized ? (
    <Badge tone="gold">{t("appointments.checklistCustom")}</Badge>
  ) : outdated ? (
    <Badge tone="orange">{t("appointments.checklistOutdated")}</Badge>
  ) : (
    <Badge tone="gray">{t("appointments.checklistDefault")}</Badge>
  );

  if (!editable) {
    return (
      <Card title={title} actions={badge}>
        <p className="mb-3 text-sm text-gray-600">{t("appointments.checklistLocked")}</p>
        <ul className="list-inside list-disc space-y-1 text-sm text-gray-800">
          {labels.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </Card>
    );
  }

  const text = labels.join("\n");
  return (
    <Card title={title} actions={badge}>
      <ActionForm action={saveVisitChecklist} onSuccess={() => router.refresh()}>
        <input type="hidden" name="id" value={id} />
        {/* key: after saving or resetting, show the list as stored on the server */}
        <Textarea
          key={text}
          name="checklist"
          defaultValue={text}
          rows={Math.min(16, Math.max(6, labels.length + 2))}
          hint={t("appointments.checklistHint")}
          aria-label={t("appointments.checklistTitle")}
        />
        {doneCount > 0 && <p className="mt-2 text-xs text-orange-700">{t("appointments.checklistTicked", { count: doneCount })}</p>}
        <div className="mt-3 flex justify-end">
          <SubmitButton icon={<Save className="h-4 w-4" />}>{t("appointments.checklistSave")}</SubmitButton>
        </div>
      </ActionForm>
      {(customized || outdated) && (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <ActionButton
            action={saveVisitChecklist}
            fields={{ id, reset: "1" }}
            variant="ghost"
            icon={<RotateCcw className="h-4 w-4" />}
            confirm={t("appointments.checklistResetConfirm")}
            onSuccess={() => router.refresh()}
          >
            {t("appointments.checklistReset")}
          </ActionButton>
        </div>
      )}
    </Card>
  );
}
