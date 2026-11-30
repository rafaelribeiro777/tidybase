"use client";

import { useState } from "react";
import { Bot, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { CLEANING_AREAS, CLEANING_TYPES, CONDITION_LEVELS } from "@/features/portal/portal-constants";
import type { QuotePricing } from "@/features/sales/quote-pricing";
import { deletePaymentMethod, savePaymentMethod, saveQuotePricing, saveQuoteSettings } from "@/features/portal/portal-admin-actions";
import { ActionButton, ActionForm, Checkbox, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { Badge, Card, buttonClass } from "@/components/ui";

export function QuoteSettingsForm({
  initial,
  aiConnected,
}: {
  initial: { aiQuoting: boolean; aiAutoEstimate: boolean; aiReviewFirst: boolean; aiFollowUps: boolean; customerAttachments: boolean; quoteTerms: string };
  aiConnected: boolean;
}) {
  const t = useT();
  const [on, setOn] = useState(initial.aiQuoting);
  return (
    <ActionForm action={saveQuoteSettings} className="space-y-6">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-violet-600" /> {t("pset.ai.title")}
          </span>
        }
        actions={<Badge tone={aiConnected ? "green" : "gray"}>{aiConnected ? t("pset.ai.connected") : t("pset.ai.notConnected")}</Badge>}
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">{t("pset.ai.intro")}</p>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3">
            <input type="checkbox" name="aiQuoting" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-gray-300 text-brand-600" />
            <span>
              <span className="block text-sm font-medium text-gray-900">{t("pset.ai.enable")}</span>
              <span className="block text-xs text-gray-500">{t("pset.ai.enableHint")}</span>
            </span>
          </label>
          <fieldset disabled={!on} className="space-y-3 pl-1 disabled:opacity-50">
            <Checkbox name="aiAutoEstimate" defaultChecked={initial.aiAutoEstimate} label={t("pset.ai.autoEstimate")} hint={t("pset.ai.autoEstimateHint")} />
            <Checkbox name="aiReviewFirst" defaultChecked={initial.aiReviewFirst} label={t("pset.ai.reviewFirst")} hint={t("pset.ai.reviewFirstHint")} />
            <Checkbox name="aiFollowUps" defaultChecked={initial.aiFollowUps} label={t("pset.ai.followUps")} hint={t("pset.ai.followUpsHint")} />
          </fieldset>
          {/* Disabled fieldsets don't submit; keep the saved values when the master switch is off. */}
          {!on && (
            <>
              {initial.aiAutoEstimate && <input type="hidden" name="aiAutoEstimate" value="on" />}
              {initial.aiReviewFirst && <input type="hidden" name="aiReviewFirst" value="on" />}
              {initial.aiFollowUps && <input type="hidden" name="aiFollowUps" value="on" />}
            </>
          )}
          <ul className="list-disc space-y-1 rounded-lg bg-gray-50 p-3 pl-7 text-xs text-gray-600">
            <li>{t("pset.ai.rule1")}</li>
            <li>{t("pset.ai.rule2")}</li>
            <li>{t("pset.ai.rule3")}</li>
            <li>{aiConnected ? t("pset.ai.privacy") : t("pset.ai.noKey")}</li>
          </ul>
        </div>
      </Card>
      <Card title={t("pset.portal.title")}>
        <div className="space-y-4">
          <Checkbox name="customerAttachments" defaultChecked={initial.customerAttachments} label={t("pset.portal.attachments")} hint={t("pset.portal.attachmentsHint")} />
          <Textarea name="quoteTerms" label={t("qdoc.terms")} hint={t("pset.portal.termsHint")} rows={5} defaultValue={initial.quoteTerms} />
        </div>
      </Card>
      <div className="flex justify-end">
        <SubmitButton icon={<Save className="h-4 w-4" />}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function QuotePricingForm({ rules, services, triweekly }: { rules: QuotePricing; services: { id: string; name: string }[]; triweekly: number }) {
  const t = useT();
  return (
    <ActionForm action={saveQuotePricing} className="space-y-6">
      <Card title={t("pset.pricing.title")}>
        <p className="mb-4 text-sm text-gray-600">{t("pset.pricing.intro")}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="pb-2 pr-3">{t("portal.quote.cleaningType")}</th>
                <th className="pb-2 pr-3">{t("pset.pricing.priceFrom")}</th>
                <th className="pb-2">{t("pset.pricing.surcharge")}</th>
              </tr>
            </thead>
            <tbody>
              {CLEANING_TYPES.map((k) => (
                <tr key={k}>
                  <td className="py-1.5 pr-3 text-gray-800">{t(`portal.cleaningTypes.${k}`)}</td>
                  <td className="py-1.5 pr-3">
                    <Select name={`svc_${k}`} defaultValue={rules.serviceMap[k] ?? ""} placeholder={t("pset.pricing.firstService")} options={services.map((s) => ({ value: s.id, label: s.name }))} />
                  </td>
                  <td className="w-28 py-1.5">
                    <Input name={`type_${k}`} inputMode="decimal" defaultValue={String(rules.typeSurchargePct[k] ?? 0)} aria-label={t("pset.pricing.surcharge")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title={t("pset.pricing.extras")}>
        <p className="mb-4 text-sm text-gray-600">{t("pset.pricing.extrasIntro")}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {CLEANING_AREAS.map((a) => (
            <Input key={a} name={`area_${a}`} inputMode="decimal" label={t(`portal.areas.${a}`)} defaultValue={rules.areaCents[a] ? centsToInput(rules.areaCents[a]) : ""} placeholder="0" />
          ))}
          <Input name="perExtraFloor" inputMode="decimal" label={t("pset.pricing.perFloor")} defaultValue={rules.perExtraFloorCents ? centsToInput(rules.perExtraFloorCents) : ""} placeholder="0" />
          <Input name="pets" inputMode="decimal" label={t("pset.pricing.pets")} defaultValue={rules.petCents ? centsToInput(rules.petCents) : ""} placeholder="0" />
        </div>
      </Card>
      <Card title={t("pset.pricing.condition")}>
        <p className="mb-4 text-sm text-gray-600">{t("pset.pricing.conditionIntro")}</p>
        <div className="grid gap-3 sm:grid-cols-4">
          {CONDITION_LEVELS.map((l) => (
            <Input key={l} name={`cond_${l}`} inputMode="decimal" label={`${t(`requests.condition.${l}`)} (%)`} defaultValue={String(rules.conditionPct[l])} />
          ))}
        </div>
      </Card>
      <Card title={t("pset.pricing.limits")}>
        <div className="grid gap-3 sm:grid-cols-4">
          <Input name="TRIWEEKLY" inputMode="decimal" label={t("pset.pricing.triweekly")} hint={t("pset.pricing.otherDiscounts")} defaultValue={String(triweekly)} />
          <Input name="maxDiscountPct" inputMode="decimal" label={t("pset.pricing.maxDiscount")} defaultValue={String(rules.maxDiscountPct)} />
          <Input name="maxSurchargePct" inputMode="decimal" label={t("pset.pricing.maxSurcharge")} defaultValue={String(rules.maxSurchargePct)} />
          <Input name="roundTo" inputMode="decimal" label={t("pset.pricing.roundTo")} defaultValue={centsToInput(rules.roundToCents)} />
        </div>
      </Card>
      <div className="flex justify-end">
        <SubmitButton icon={<Save className="h-4 w-4" />}>{t("common.saveChanges")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type Method = { id: string; kind: string; label: string | null; instructions: string | null; enabled: boolean };

function MethodRow({ m, gateway, providerReady }: { m: Method; gateway: boolean; providerReady: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={savePaymentMethod} onSuccess={() => router.refresh()} className="space-y-3 rounded-xl border border-gray-200 p-4">
      {m.id && <input type="hidden" name="id" value={m.id} />}
      <input type="hidden" name="kind" value={m.kind} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Checkbox name="enabled" defaultChecked={m.enabled} label={<span className="font-medium">{m.kind === "OTHER" ? (m.label ?? t("portal.payments.methods.OTHER")) : t(`portal.payments.methods.${m.kind}`)}</span>} />
        {gateway && <Badge tone={providerReady ? "green" : "gray"}>{providerReady ? t("pset.payments.providerReady") : t("pset.payments.needsProvider")}</Badge>}
      </div>
      {m.kind === "OTHER" && <Input name="label" label={t("pset.payments.name")} defaultValue={m.label ?? ""} />}
      <Textarea
        name="instructions"
        rows={2}
        label={gateway ? t("pset.payments.noteForCustomers") : t("pset.payments.instructions")}
        placeholder={m.kind === "ZELLE" ? t("pset.payments.zellePlaceholder") : undefined}
        defaultValue={m.instructions ?? ""}
      />
      <div className="flex justify-end gap-2">
        {m.kind === "OTHER" && m.id && (
          <ActionButton action={deletePaymentMethod} fields={{ id: m.id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("pset.payments.deleteConfirm")} onSuccess={() => router.refresh()}>
            {t("common.delete")}
          </ActionButton>
        )}
        <SubmitButton size="sm" variant="secondary" icon={<Save className="h-4 w-4" />}>
          {t("common.save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PaymentMethodsForm({ methods, providerReady }: { methods: Method[]; providerReady: Record<string, boolean> }) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const fixed = ["ZELLE", "CARD", "APPLE_PAY", "IN_APP"].map((k) => methods.find((m) => m.kind === k) ?? { id: "", kind: k, label: null, instructions: null, enabled: false });
  const others = methods.filter((m) => m.kind === "OTHER");
  return (
    <div className="space-y-6">
      <Card title={t("pset.payments.title")}>
        <p className="mb-4 text-sm text-gray-600">{t("pset.payments.intro")}</p>
        <div className="space-y-3">
          {fixed.map((m) => (
            <MethodRow key={m.kind} m={m} gateway={m.kind !== "ZELLE"} providerReady={!!providerReady[m.kind]} />
          ))}
          {others.map((m) => (
            <MethodRow key={m.id} m={m} gateway={false} providerReady={false} />
          ))}
          {adding ? (
            <MethodRow m={{ id: "", kind: "OTHER", label: "", instructions: "", enabled: true }} gateway={false} providerReady={false} />
          ) : (
            <button type="button" onClick={() => setAdding(true)} className={buttonClass("secondary", "sm")}>
              <Plus className="h-4 w-4" /> {t("pset.payments.addOther")}
            </button>
          )}
        </div>
      </Card>
      <p className="text-xs text-gray-500">{t("pset.payments.architecture")}</p>
    </div>
  );
}
