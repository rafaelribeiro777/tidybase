"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Circle, Pause, Play, Plus, Trash2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import type { JobDetail } from "@/features/jobs/job-access";
import { addChecklistItem, completeJob, deleteChecklistItem, deletePhoto, deleteTimeEntry, startTimer, stopTimer, toggleChecklistItem, uploadPhotos } from "@/features/jobs/job-actions";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/form";
import { Card, buttonClass, cn } from "@/components/ui";

export function JobStopwatch({ job, admin }: { job: JobDetail; admin?: boolean }) {
  const { t, fmt } = useI18n();
  const closedMs = job.timeEntries.filter((e) => e.endedAt).reduce((s, e) => s + (new Date(e.endedAt!).getTime() - new Date(e.startedAt).getTime()), 0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!job.runningSince) return;
    const i = setInterval(() => setNow(Date.now()), 15000); // minutes resolution is enough
    return () => clearInterval(i);
  }, [job.runningSince]);
  const runningMs = job.runningSince ? now - new Date(job.runningSince).getTime() : 0;
  const totalMin = Math.max(0, Math.floor((closedMs + runningMs) / 60000));
  // Hours and minutes only, e.g. "3h 36m".
  const hm = (min: number) => t("common.durationValue", { h: Math.floor(min / 60), m: String(min % 60).padStart(2, "0") });
  const active = job.status === "SCHEDULED" || job.status === "IN_PROGRESS";
  const finished = job.status === "COMPLETED";
  const remaining = job.checklist.filter((i) => !i.done).length; // the job can't be finished until this is 0
  const fields = { appointmentId: job.id };
  return (
    <Card title={t("jobs.stopwatch")}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={cn("text-3xl font-semibold tabular-nums", job.runningSince ? "text-brand-700" : finished ? "text-emerald-700" : "text-gray-900")}>{hm(totalMin)}</p>
          <p className="text-xs text-gray-500">
            {finished ? t("jobs.finishedTotal") : job.runningSince ? t("jobs.running") : t("jobs.scheduledFor", { duration: hm(job.durationMin) })}
          </p>
        </div>
        {finished && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
            <CheckCircle2 className="h-4 w-4" /> {t("jobs.finished")}
          </span>
        )}
        {active && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {job.runningSince ? (
              <ActionButton action={stopTimer} fields={fields} size="lg" className="flex-1 sm:flex-none" icon={<Pause className="h-4 w-4" />}>
                {t("jobs.pause")}
              </ActionButton>
            ) : (
              <ActionButton action={startTimer} fields={fields} size="lg" className="flex-1 sm:flex-none" variant={job.status === "SCHEDULED" ? "primary" : "secondary"} icon={<Play className="h-4 w-4" />}>
                {job.status === "SCHEDULED" ? t("jobs.startJob") : t("jobs.resume")}
              </ActionButton>
            )}
            {job.status === "IN_PROGRESS" && (
              <ActionButton
                action={completeJob}
                fields={fields}
                size="lg"
                className="flex-1 sm:flex-none"
                variant="primary"
                icon={<CheckCircle2 className="h-4 w-4" />}
                confirm={t("jobs.completeConfirm")}
                disabled={remaining > 0}
                title={remaining > 0 ? t("jobs.finishNeedsChecklist", { count: remaining }) : undefined}
              >
                {t("jobs.finishJob")}
              </ActionButton>
            )}
          </div>
        )}
      </div>
      {job.status === "IN_PROGRESS" && remaining > 0 && (
        <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-900">{t("jobs.finishNeedsChecklist", { count: remaining })}</p>
      )}
      {job.timeEntries.length > 0 && (
        <ul className="mt-4 space-y-1 border-t border-gray-100 pt-3 text-xs text-gray-600">
          {job.timeEntries.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2">
              <span>
                {fmt.dateTime(new Date(e.startedAt))} → {e.endedAt ? fmt.dateTime(new Date(e.endedAt)) : t("jobs.now")}
              </span>
              {admin && e.endedAt && (
                <ActionButton action={deleteTimeEntry} fields={{ id: e.id }} variant="ghost" icon={<X className="h-3.5 w-3.5" />} confirm={t("jobs.deleteEntryConfirm")}>
                  <span className="sr-only">{t("common.delete")}</span>
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function JobChecklist({ job }: { job: JobDetail }) {
  const { t } = useI18n();
  const done = job.checklist.filter((i) => i.done).length;
  const total = job.checklist.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <Card
      title={t("jobs.checklist")}
      actions={
        total > 0 ? (
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", done === total ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-700")}>
            {done}/{total}
          </span>
        ) : undefined
      }
    >
      {total === 0 && <p className="text-sm text-gray-500">{t("jobs.noChecklist")}</p>}
      {total > 0 && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={t("jobs.checklist")}>
          <div className={cn("h-full rounded-full transition-[width] duration-300", done === total ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="-mx-2 space-y-0.5">
        {job.checklist.map((i) => (
          <li key={i.id} className="flex items-center gap-1">
            <ActionButton
              action={toggleChecklistItem}
              fields={{ id: i.id }}
              variant="ghost"
              className={cn("!h-auto min-h-[44px] min-w-0 flex-1 !justify-start !whitespace-normal rounded-xl px-2 py-2 text-left", i.done && "bg-emerald-50/50 hover:bg-emerald-50")}
              icon={i.done ? <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" /> : <Circle className="h-6 w-6 shrink-0 text-gray-300" />}
            >
              <span className={cn("min-w-0 flex-1 text-sm [overflow-wrap:anywhere]", i.done ? "text-gray-500 line-through" : "text-gray-900")}>{i.label}</span>
              {i.done && i.doneByName && <span className="shrink-0 text-xs text-gray-500">{i.doneByName}</span>}
            </ActionButton>
            {job.caps.manageChecklist && (
              <ActionButton action={deleteChecklistItem} fields={{ id: i.id }} variant="ghost" className="!h-10 !w-10 shrink-0 !px-0" icon={<Trash2 className="h-4 w-4 text-gray-400" />}>
                <span className="sr-only">{t("common.delete")}</span>
              </ActionButton>
            )}
          </li>
        ))}
      </ul>
      {job.caps.manageChecklist && (
        <ActionForm action={addChecklistItem} resetOnSuccess silent className="mt-3 flex gap-2">
          <input type="hidden" name="appointmentId" value={job.id} />
          <input name="label" placeholder={t("jobs.addItem")} aria-label={t("jobs.addItem")} className="h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-sm" />
          <button className={buttonClass("secondary", "md", "w-10 !px-0")} aria-label={t("common.add")}>
            <Plus className="h-4 w-4" />
          </button>
        </ActionForm>
      )}
    </Card>
  );
}

export function JobPhotos({ job }: { job: JobDetail }) {
  const { t, fmt } = useI18n();
  const [kind, setKind] = useState("AFTER");
  const [chosen, setChosen] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <Card title={`${t("jobs.photos")} · ${job.photos.length}`}>
      {job.photos.length === 0 ? (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-4 text-sm text-gray-500">
          <Camera className="h-5 w-5 shrink-0 text-gray-400" aria-hidden />
          {t("jobs.noPhotos")}
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {job.photos.map((p) => (
            <figure key={p.id} className="group relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
              <a href={`/api/photos/${p.id}`} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/photos/${p.id}`} alt={t(`jobs.kind.${p.kind}`)} className="aspect-square w-full object-cover" loading="lazy" />
              </a>
              <figcaption className="px-2 py-1.5 text-[11px] leading-snug text-gray-600">
                {t(`jobs.kind.${p.kind}`)} · {p.uploadedByName ?? "—"} · {fmt.dateTime(new Date(p.createdAt))}
              </figcaption>
              {(job.caps.manageChecklist || p.mine) && (
                <div className="absolute right-1 top-1">
                  <ActionButton action={deletePhoto} fields={{ id: p.id }} variant="secondary" className="!h-9 !w-9 !px-0 shadow" icon={<Trash2 className="h-4 w-4" />} confirm={t("jobs.deletePhotoConfirm")}>
                    <span className="sr-only">{t("common.delete")}</span>
                  </ActionButton>
                </div>
              )}
            </figure>
          ))}
        </div>
      )}
      <ActionForm
        action={uploadPhotos}
        onSuccess={() => {
          if (fileRef.current) fileRef.current.value = "";
          setChosen(0);
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="appointmentId" value={job.id} />
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-lg border border-gray-300 bg-white pl-3 pr-8 text-sm" aria-label={t("jobs.photoType")}>
          {["BEFORE", "AFTER", "ISSUE"].map((k) => (
            <option key={k} value={k}>
              {t(`jobs.kind.${k}`)}
            </option>
          ))}
        </select>
        <label className={buttonClass("secondary", "md", "cursor-pointer")}>
          <Camera className="h-4 w-4" />
          {chosen ? t("jobs.photosChosen", { count: chosen }) : t("jobs.choosePhotos")}
          <input ref={fileRef} type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => setChosen(e.target.files?.length ?? 0)} />
        </label>
        {chosen > 0 && <SubmitButton>{t("jobs.upload")}</SubmitButton>}
        <div className="w-full">
          <FieldError name="photos" />
        </div>
      </ActionForm>
    </Card>
  );
}
