// Shared types and helpers for Training & Development.

export type TrainingItemType = "TEXT" | "LINK" | "FILE";

/** One piece of course material. FILE items point to a private file (served via /api/training/files). */
export type TrainingItem = {
  id: string;
  type: TrainingItemType;
  title: string;
  body?: string; // TEXT
  url?: string; // LINK (video, document, web page)
  fileKey?: string; // FILE
  fileName?: string;
  fileType?: string;
};

export const TRAINING_ROLES = ["SUPERVISOR", "EMPLOYEE"] as const;
export type TrainingRole = (typeof TRAINING_ROLES)[number];

export function parseItems(json: string | null | undefined): TrainingItem[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.filter((i) => i && typeof i.id === "string" && typeof i.title === "string") : [];
  } catch {
    return [];
  }
}

export function parseRoles(json: string | null | undefined): TrainingRole[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.filter((r): r is TrainingRole => (TRAINING_ROLES as readonly string[]).includes(r)) : [];
  } catch {
    return [];
  }
}

/** Display status of an assignment: OVERDUE is derived from the due date. */
export function assignmentStatus(a: { status: string; dueDate: string | null }, today: string) {
  if (a.status !== "COMPLETED" && a.dueDate && a.dueDate < today) return "OVERDUE";
  return a.status;
}

export const ASSIGNMENT_TONES: Record<string, "gray" | "green" | "blue" | "amber" | "red" | "violet"> = {
  ASSIGNED: "blue",
  IN_PROGRESS: "amber",
  COMPLETED: "green",
  OVERDUE: "red",
};

export function isSafeUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
