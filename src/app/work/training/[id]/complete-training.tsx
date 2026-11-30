"use client";

import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { completeTraining } from "@/features/training/training-worker-actions";
import { ActionForm, Checkbox, FieldError, SubmitButton } from "@/components/form";

export function CompleteTraining({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={completeTraining} onSuccess={() => router.refresh()} className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-soft">
      <input type="hidden" name="id" value={id} />
      <Checkbox name="acknowledged" label={t("training.acknowledge")} />
      <FieldError name="acknowledged" />
      <SubmitButton size="lg" className="w-full sm:w-auto" icon={<CheckCircle2 className="h-5 w-5" />}>
        {t("training.markComplete")}
      </SubmitButton>
    </ActionForm>
  );
}
