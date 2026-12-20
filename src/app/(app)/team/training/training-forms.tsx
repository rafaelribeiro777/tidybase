"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, CheckCheck, FileText, Link2, Paperclip, Pencil, Plus, Save, Send, Trash2, Type, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import type { TrainingItem } from "@/features/training/training";
import {
  assignTraining,
  createCourse,
  recordCompletion,
  removeAssignment,
  removeOnboardingItem,
  requireLatestVersion,
  saveCourse,
  saveOnboardingItem,
  saveTrainingSettings,
  updateAssignment,
  moveOnboardingItem,
} from "@/features/training/training-actions";
import { ActionButton, ActionForm, Checkbox, FieldError, Input, Select, SubmitButton, Textarea } from "@/components/form";
import { Badge, buttonClass, cn } from "@/components/ui";

type Person = { id: string; name: string; position: string };

export function AutoOnboardingToggle({ on }: { on: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={saveTrainingSettings} onSuccess={() => router.refresh()} className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="trainingAutoOnboarding" defaultChecked={on} className="mt-0.5 h-5 w-5 rounded border-gray-300 text-brand-600" />
        <span>
          <span className="block text-sm font-medium text-gray-900">{t("training.autoLabel")}</span>
          <span className="block text-xs text-gray-500">{t("training.autoHint")}</span>
        </span>
      </label>
      <SubmitButton size="sm" variant="secondary" icon={<Save className="h-4 w-4" />}>
        {t("common.save")}
      </SubmitButton>
    </ActionForm>
  );
}

export function NewCourseForm() {
  const t = useT();
  return (
    <ActionForm action={createCourse} className="grid gap-3 sm:grid-cols-6">
      <Input name="title" label={t("training.courseTitle")} required wrapperClass="sm:col-span-4" />
      <Input name="estimatedMinutes" type="number" min={1} label={t("training.minutes")} wrapperClass="sm:col-span-2" />
      <Textarea name="description" label={t("training.description")} rows={2} wrapperClass="sm:col-span-6" />
      <div className="sm:col-span-6">
        <SubmitButton icon={<Plus className="h-4 w-4" />}>{t("training.createCourse")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random()));

/**
 * Course editor: title, description, time, and an ordered list of materials (text, links/videos,
 * files). When the current version is already assigned, saving creates a new version.
 */
export function CourseEditor({
  course,
  versionInUse,
  nextVersion,
}: {
  course: { id: string; title: string; description: string | null; estimatedMinutes: number | null; items: TrainingItem[]; versionId: string };
  versionInUse: boolean;
  nextVersion: number;
}) {
  const t = useT();
  const router = useRouter();
  const [items, setItems] = useState<TrainingItem[]>(course.items);
  const [formKey, setFormKey] = useState(0);
  const update = (id: string, patch: Partial<TrainingItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const move = (idx: number, dir: -1 | 1) =>
    setItems((list) => {
      const next = [...list];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return list;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  const add = (type: TrainingItem["type"]) => setItems((list) => [...list, { id: newId(), type, title: "" }]);
  const icon = { TEXT: Type, LINK: Link2, FILE: Paperclip };

  return (
    <ActionForm
      key={formKey}
      action={saveCourse}
      onSuccess={() => {
        setFormKey((k) => k + 1);
        router.refresh();
      }}
      className="space-y-5"
    >
      <input type="hidden" name="id" value={course.id} />
      <input type="hidden" name="content" value={JSON.stringify(items)} />
      <div className="grid gap-3 sm:grid-cols-6">
        <Input name="title" label={t("training.courseTitle")} defaultValue={course.title} required wrapperClass="sm:col-span-4" />
        <Input name="estimatedMinutes" type="number" min={1} label={t("training.minutes")} defaultValue={course.estimatedMinutes ?? ""} wrapperClass="sm:col-span-2" />
        <Textarea name="description" label={t("training.description")} rows={2} defaultValue={course.description ?? ""} wrapperClass="sm:col-span-6" />
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray-700">{t("training.materials")}</p>
        {items.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">{t("training.noMaterials")}</p>}
        <ol className="space-y-3">
          {items.map((it, idx) => {
            const Icon = icon[it.type];
            return (
              <li key={it.id} className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-500">
                    <Icon className="h-3.5 w-3.5" /> {idx + 1}. {t(`training.itemTypes.${it.type}`)}
                  </span>
                  <span className="flex items-center gap-1">
                    <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30" aria-label={t("training.moveUp")}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1} className="rounded p-1 text-gray-500 hover:bg-gray-200 disabled:opacity-30" aria-label={t("training.moveDown")}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => setItems((list) => list.filter((x) => x.id !== it.id))} className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={t("common.delete")}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </div>
                <div className="space-y-2">
                  <Input name={`title_${it.id}`} aria-label={t("training.itemTitle")} placeholder={t("training.itemTitle")} value={it.title} onChange={(e) => update(it.id, { title: e.target.value })} />
                  {it.type === "TEXT" && (
                    <Textarea name={`body_${it.id}`} aria-label={t("training.itemBody")} placeholder={t("training.itemBodyPlaceholder")} rows={5} value={it.body ?? ""} onChange={(e) => update(it.id, { body: e.target.value })} />
                  )}
                  {it.type === "LINK" && (
                    <>
                      <Input name={`url_${it.id}`} type="url" aria-label={t("training.itemUrl")} placeholder="https://" value={it.url ?? ""} onChange={(e) => update(it.id, { url: e.target.value })} />
                      <Input name={`note_${it.id}`} aria-label={t("training.itemNote")} placeholder={t("training.itemNote")} value={it.body ?? ""} onChange={(e) => update(it.id, { body: e.target.value })} />
                    </>
                  )}
                  {it.type === "FILE" && (
                    <>
                      {it.fileKey && (
                        <a href={`/api/training/files/${course.versionId}/${it.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                          <FileText className="h-4 w-4" /> {it.fileName ?? t("training.file")}
                        </a>
                      )}
                      <label className="block text-xs text-gray-600">
                        {it.fileKey ? t("training.replaceFile") : t("training.chooseFile")}
                        <input type="file" name={`file_${it.id}`} accept="application/pdf,image/png,image/jpeg,image/webp" className="mt-1 block w-full text-sm" />
                      </label>
                      <Input name={`note_${it.id}`} aria-label={t("training.itemNote")} placeholder={t("training.itemNote")} value={it.body ?? ""} onChange={(e) => update(it.id, { body: e.target.value })} />
                    </>
                  )}
                  <FieldError name={`item_${it.id}`} />
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => add("TEXT")} className={buttonClass("secondary", "sm")}>
            <Type className="h-4 w-4" /> {t("training.addText")}
          </button>
          <button type="button" onClick={() => add("LINK")} className={buttonClass("secondary", "sm")}>
            <Link2 className="h-4 w-4" /> {t("training.addLink")}
          </button>
          <button type="button" onClick={() => add("FILE")} className={buttonClass("secondary", "sm")}>
            <Paperclip className="h-4 w-4" /> {t("training.addFile")}
          </button>
        </div>
      </div>

      {versionInUse && (
        <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
          <p>{t("training.newVersionWarning", { version: nextVersion })}</p>
          <Input name="changeNote" label={t("training.changeNote")} placeholder={t("training.changeNotePlaceholder")} />
        </div>
      )}
      <SubmitButton icon={<Save className="h-4 w-4" />}>{versionInUse ? t("training.saveAsVersion", { version: nextVersion }) : t("common.saveChanges")}</SubmitButton>
    </ActionForm>
  );
}

/** Assign a course to people. Fixed course (course page) or a course picker (team member page). */
export function AssignForm({ courseId, courses, people, fixedPersonId }: { courseId?: string; courses?: { id: string; title: string }[]; people?: Person[]; fixedPersonId?: string }) {
  const t = useT();
  const router = useRouter();
  const [everyone, setEveryone] = useState(false);
  return (
    <ActionForm action={assignTraining} resetOnSuccess onSuccess={() => router.refresh()} className="space-y-3">
      {courseId && <input type="hidden" name="courseId" value={courseId} />}
      {fixedPersonId && <input type="hidden" name="cleanerIds" value={fixedPersonId} />}
      {courses && <Select name="courseId" label={t("training.course")} placeholder={t("training.chooseCourse")} options={courses.map((c) => ({ value: c.id, label: c.title }))} required />}
      {people && (
        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">{t("training.who")}</p>
          <Checkbox name="everyone" value="true" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} label={t("training.everyone")} />
          {!everyone && (
            <div className="mt-2 grid max-h-56 gap-2 overflow-y-auto rounded-lg border border-gray-200 p-2.5">
              {people.map((p) => (
                <Checkbox key={p.id} name="cleanerIds" value={p.id} label={<span className="flex flex-wrap items-baseline gap-x-1.5">{p.name}<span className="text-xs text-gray-500">{t(`roles.${p.position}`)}</span></span>} />
              ))}
            </div>
          )}
          <FieldError name="cleanerIds" />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="dueDate" type="date" label={t("training.deadline")} />
        <div className="flex items-end pb-2">
          <Checkbox name="required" defaultChecked label={t("training.mandatory")} />
        </div>
      </div>
      <SubmitButton size="sm" icon={<Send className="h-4 w-4" />}>{t("training.assign")}</SubmitButton>
    </ActionForm>
  );
}

/** Edit / remove / record completion for one assignment (completed ones are read-only history). */
export function AssignmentActions({ a }: { a: { id: string; required: boolean; dueDate: string | null; status: string } }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  if (a.status === "COMPLETED") return null;
  if (editing) {
    return (
      <ActionForm
        action={updateAssignment}
        onSuccess={() => {
          setEditing(false);
          router.refresh();
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="id" value={a.id} />
        <Input name="dueDate" type="date" aria-label={t("training.deadline")} defaultValue={a.dueDate ?? ""} className="h-8 py-1" />
        <Checkbox name="required" defaultChecked={a.required} label={t("training.mandatory")} />
        <SubmitButton size="sm" variant="secondary">
          {t("common.save")}
        </SubmitButton>
        <button type="button" onClick={() => setEditing(false)} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label={t("common.cancel")}>
          <X className="h-4 w-4" />
        </button>
      </ActionForm>
    );
  }
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      <button type="button" onClick={() => setEditing(true)} className={buttonClass("ghost", "sm")} title={t("common.edit")}>
        <Pencil className="h-3.5 w-3.5" />
      </button>
      <ActionButton action={recordCompletion} fields={{ id: a.id }} variant="ghost" icon={<CheckCheck className="h-3.5 w-3.5" />} confirm={t("training.recordConfirm")} onSuccess={() => router.refresh()} title={t("training.recordCompletion")}>
        <span className="sr-only">{t("training.recordCompletion")}</span>
      </ActionButton>
      <ActionButton action={removeAssignment} fields={{ id: a.id }} variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} confirm={t("training.removeConfirm")} onSuccess={() => router.refresh()} title={t("training.removeAssignment")}>
        <span className="sr-only">{t("training.removeAssignment")}</span>
      </ActionButton>
    </span>
  );
}

/** Ask people who completed an earlier version to complete the current one. */
export function RequireUpdateForm({ courseId, version, people }: { courseId: string; version: number; people: (Person & { completedVersion: number })[] }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm action={requireLatestVersion} onSuccess={() => router.refresh()} className="space-y-3">
      <input type="hidden" name="courseId" value={courseId} />
      <div className="grid gap-1.5 sm:grid-cols-2">
        {people.map((p) => (
          <Checkbox key={p.id} name="cleanerIds" value={p.id} defaultChecked label={<span>{p.name} <span className="text-xs text-gray-500">· v{p.completedVersion}</span></span>} />
        ))}
      </div>
      <FieldError name="cleanerIds" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input name="dueDate" type="date" label={t("training.deadline")} />
        <div className="flex items-end pb-2">
          <Checkbox name="required" defaultChecked label={t("training.mandatory")} />
        </div>
      </div>
      <SubmitButton size="sm" icon={<Send className="h-4 w-4" />}>{t("training.requireVersion", { version })}</SubmitButton>
    </ActionForm>
  );
}

/** Add a course to the onboarding program, or change an item's rules. */
export function OnboardingItemForm({ courses, item }: { courses?: { id: string; title: string }[]; item?: { courseId: string; required: boolean; dueDays: number | null; roles: string[] } }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(!item);
  if (item && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")} title={t("common.edit")}>
        <Pencil className="h-3.5 w-3.5" />
      </button>
    );
  }
  return (
    <ActionForm
      action={saveOnboardingItem}
      resetOnSuccess={!item}
      onSuccess={() => {
        if (item) setOpen(false);
        router.refresh();
      }}
      className={cn("grid gap-3", item ? "mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:grid-cols-2" : "sm:grid-cols-2")}
    >
      {item ? <input type="hidden" name="courseId" value={item.courseId} /> : <Select name="courseId" label={t("training.course")} placeholder={t("training.chooseCourse")} options={(courses ?? []).map((c) => ({ value: c.id, label: c.title }))} required wrapperClass="sm:col-span-2" />}
      <Input name="dueDays" type="number" min={0} max={365} label={t("training.dueDays")} hint={t("training.dueDaysHint")} defaultValue={item?.dueDays ?? ""} />
      <div className="space-y-2 pt-6">
        <Checkbox name="required" defaultChecked={item ? item.required : true} label={t("training.mandatory")} />
      </div>
      <div className="sm:col-span-2">
        <p className="mb-1 text-sm font-medium text-gray-700">{t("training.forRoles")}</p>
        <div className="flex flex-wrap gap-4">
          {["SUPERVISOR", "EMPLOYEE"].map((r) => (
            <Checkbox key={r} name="roles" value={r} defaultChecked={item ? item.roles.includes(r) : true} label={t(`roles.${r}`)} />
          ))}
        </div>
        <FieldError name="roles" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton size="sm" icon={item ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}>{item ? t("common.save") : t("training.addToProgram")}</SubmitButton>
        {item && (
          <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>
            {t("common.cancel")}
          </button>
        )}
      </div>
    </ActionForm>
  );
}

export function OnboardingItemControls({ id, first, last }: { id: string; first: boolean; last: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <span className="flex items-center gap-0.5">
      <ActionButton action={moveOnboardingItem} fields={{ id, dir: "up" }} variant="ghost" disabled={first} icon={<ArrowUp className="h-3.5 w-3.5" />} onSuccess={() => router.refresh()} title={t("training.moveUp")}>
        <span className="sr-only">{t("training.moveUp")}</span>
      </ActionButton>
      <ActionButton action={moveOnboardingItem} fields={{ id, dir: "down" }} variant="ghost" disabled={last} icon={<ArrowDown className="h-3.5 w-3.5" />} onSuccess={() => router.refresh()} title={t("training.moveDown")}>
        <span className="sr-only">{t("training.moveDown")}</span>
      </ActionButton>
      <ActionButton action={removeOnboardingItem} fields={{ id }} variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} confirm={t("training.removeFromProgramConfirm")} onSuccess={() => router.refresh()} title={t("training.removeFromProgram")}>
        <span className="sr-only">{t("training.removeFromProgram")}</span>
      </ActionButton>
    </span>
  );
}

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const tone = status === "COMPLETED" ? "green" : status === "OVERDUE" ? "red" : status === "IN_PROGRESS" ? "orange" : "gold";
  return <Badge tone={tone}>{label}</Badge>;
}
