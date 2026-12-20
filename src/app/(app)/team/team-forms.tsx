"use client";

import { useState } from "react";
import { KeyRound, Save, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { centsToInput } from "@/lib/format";
import { ASSIGNABLE_ROLES } from "@/lib/permissions";
import { createLogin, createManager, deleteMember, resetUserPassword, saveMember, setUserActive, setUserRole } from "@/features/team/team-actions";
import { ActionButton, ActionForm, Checkbox, Input, Select, SubmitButton } from "@/components/form";
import { Badge, Card, buttonClass } from "@/components/ui";

export type MemberInitial = {
  id?: string;
  name?: string;
  phone?: string | null;
  email?: string | null;
  color?: string;
  position?: string;
  payType?: string;
  hourlyCostCents?: number;
  perJobCents?: number;
  payPercent?: number;
  active?: boolean;
};

export function MemberForm({ initial, onDone }: { initial?: MemberInitial; onDone?: () => void }) {
  const { t } = useI18n();
  const [payType, setPayType] = useState(initial?.payType ?? "HOURLY");
  return (
    <ActionForm action={saveMember} onSuccess={onDone} className="space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label={t("team.name")} defaultValue={initial?.name} required />
        <Select
          name="position"
          label={t("team.position")}
          hint={t("team.positionHint")}
          defaultValue={initial?.position ?? "EMPLOYEE"}
          options={["EMPLOYEE", "SUPERVISOR"].map((r) => ({ value: r, label: t(`roles.${r}`) }))}
        />
        <Input name="phone" type="tel" label={t("customers.phone")} defaultValue={initial?.phone ?? ""} />
        <Input name="email" type="email" label={t("customers.email")} defaultValue={initial?.email ?? ""} />
        <Input name="color" type="color" label={t("settings.color")} defaultValue={initial?.color ?? "#14a37f"} wrapperClass="max-w-[7rem]" className="h-10 cursor-pointer p-1" />
      </div>
      <div className="rounded-lg border border-gray-200 p-4">
        <p className="mb-3 text-sm font-semibold text-gray-900">{t("team.compensation")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            name="payType"
            label={t("team.payType")}
            value={payType}
            onChange={(e) => setPayType(e.target.value)}
            options={["HOURLY", "PER_JOB", "PERCENT"].map((p) => ({ value: p, label: t(`team.payTypes.${p}`) }))}
          />
          {/* Keys keep each rate field separate, so switching pay type never shows one rate in another's box. */}
          {payType === "HOURLY" && <Input key="hourlyRate" name="hourlyRate" label={t("team.hourlyRate")} inputMode="decimal" defaultValue={centsToInput(initial?.hourlyCostCents)} />}
          {payType === "PER_JOB" && <Input key="perJob" name="perJob" label={t("team.perJob")} inputMode="decimal" defaultValue={centsToInput(initial?.perJobCents)} />}
          {payType === "PERCENT" && <Input key="payPercent" name="payPercent" label={t("team.payPercent")} inputMode="decimal" defaultValue={initial?.payPercent ?? 0} />}
          {/* keep the other rates when switching type */}
          {payType !== "HOURLY" && <input key="hourlyRate-hidden" type="hidden" name="hourlyRate" value={centsToInput(initial?.hourlyCostCents)} />}
          {payType !== "PER_JOB" && <input key="perJob-hidden" type="hidden" name="perJob" value={centsToInput(initial?.perJobCents)} />}
          {payType !== "PERCENT" && <input key="payPercent-hidden" type="hidden" name="payPercent" value={initial?.payPercent ?? 0} />}
        </div>
        <p className="mt-2 text-xs text-gray-500">{t("team.compensationHint")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {initial?.id ? <Checkbox name="active" label={t("settings.active")} defaultChecked={initial.active ?? true} /> : <span />}
        <div className="flex gap-2">
          {onDone && !initial?.id && (
            <button type="button" onClick={onDone} className={buttonClass("ghost")}>
              {t("common.cancel")}
            </button>
          )}
          <SubmitButton icon={<Save className="h-4 w-4" />}>{initial?.id ? t("common.saveChanges") : t("team.addMember")}</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}

export function AddMemberToggle() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
        <UserPlus className="h-4 w-4" /> {t("team.addMember")}
      </button>
    );
  return (
    <Card title={t("team.addMember")} className="w-full">
      <MemberForm onDone={() => setOpen(false)} />
    </Card>
  );
}

export function AddManagerForm() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("secondary", "sm")}>
        <ShieldCheck className="h-4 w-4" /> {t("team.addManager")}
      </button>
    );
  return (
    <ActionForm action={createManager} resetOnSuccess onSuccess={() => setOpen(false)} className="space-y-3 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
      <p className="text-xs text-gray-600">{t("team.managerHint")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="name" label={t("team.name")} required />
        <Input name="email" type="email" label={t("settings.loginEmail")} required autoComplete="off" />
        <Input name="password" type="text" label={t("team.tempPassword")} hint={t("team.tempPasswordHint")} required autoComplete="new-password" />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>
          {t("common.cancel")}
        </button>
        <SubmitButton size="sm">{t("team.addManager")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export type AccountInfo = { userId: string; email: string; role: string; active: boolean; mustChangePassword: boolean; lastLoginAt: Date | null; isSelf: boolean };

/** Login & access level for a person. Owner and your own account can't be changed here. */
export function AccountControls({ account }: { account: AccountInfo }) {
  const { t, fmt } = useI18n();
  const [reset, setReset] = useState(false);
  const locked = account.role === "OWNER" || account.isSelf;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-gray-900">{account.email}</span>
        <Badge tone={account.role === "OWNER" || account.role === "MANAGER" ? "ink" : account.role === "SUPERVISOR" ? "gold" : "gray"}>{t(`roles.${account.role}`)}</Badge>
        {!account.active && <Badge tone="red">{t("team.disabled")}</Badge>}
        {account.mustChangePassword && <Badge tone="orange">{t("team.mustChangePassword")}</Badge>}
      </div>
      <p className="text-xs text-gray-500">{account.lastLoginAt ? t("team.lastLogin", { date: fmt.dateTime(new Date(account.lastLoginAt)) }) : t("team.neverLoggedIn")}</p>
      {locked ? (
        <p className="text-xs text-gray-500">{account.role === "OWNER" ? t("team.ownerLocked") : t("team.selfLocked")}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <ActionForm action={setUserRole} className="flex items-center gap-2">
            <input type="hidden" name="userId" value={account.userId} />
            <select name="role" defaultValue={account.role} aria-label={t("team.accessLevel")} className="rounded-lg border border-gray-300 bg-white py-1.5 pl-2 pr-8 text-sm">
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`roles.${r}`)}
                </option>
              ))}
            </select>
            <SubmitButton size="sm" variant="secondary">
              {t("team.changeRole")}
            </SubmitButton>
          </ActionForm>
          <ActionButton
            action={setUserActive}
            fields={{ userId: account.userId, active: account.active ? "false" : "true" }}
            variant={account.active ? "danger" : "secondary"}
            confirm={account.active ? t("team.disableConfirm") : undefined}
          >
            {account.active ? t("team.disableLogin") : t("team.enableLogin")}
          </ActionButton>
          <button type="button" onClick={() => setReset((x) => !x)} className={buttonClass("ghost", "sm")}>
            <KeyRound className="h-4 w-4" /> {t("team.resetPassword")}
          </button>
        </div>
      )}
      {reset && !locked && (
        <ActionForm action={resetUserPassword} resetOnSuccess onSuccess={() => setReset(false)} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="userId" value={account.userId} />
          <Input name="password" type="text" label={t("team.tempPassword")} hint={t("team.tempPasswordHint")} autoComplete="new-password" />
          <SubmitButton size="sm">{t("team.setPassword")}</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export function CreateLoginForm({ cleanerId, email, position }: { cleanerId: string; email?: string | null; position: string }) {
  const { t } = useI18n();
  return (
    <ActionForm action={createLogin} className="space-y-3">
      <input type="hidden" name="cleanerId" value={cleanerId} />
      <p className="text-sm text-gray-600">{t("team.createLoginHint", { role: t(`roles.${position}`) })}</p>
      {/* Stacked: this form sits in the narrow side column of /team/[id]. */}
      <div className="grid gap-3">
        <Input name="email" type="email" label={t("settings.loginEmail")} defaultValue={email ?? ""} required autoComplete="off" />
        <Input name="password" type="text" label={t("team.tempPassword")} hint={t("team.tempPasswordHint")} required autoComplete="new-password" />
      </div>
      <SubmitButton size="sm">{t("team.createLogin")}</SubmitButton>
    </ActionForm>
  );
}

export function DeleteMemberButton({ id }: { id: string }) {
  const { t } = useI18n();
  return (
    <ActionButton action={deleteMember} fields={{ id }} variant="ghost" icon={<Trash2 className="h-4 w-4" />} confirm={t("team.deleteConfirm")}>
      {t("team.delete")}
    </ActionButton>
  );
}
