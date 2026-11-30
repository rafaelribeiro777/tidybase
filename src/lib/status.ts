import type { BadgeTone } from "@/components/ui";
import type { T } from "./i18n/translate";

export function describeRecurrence(t: T, s: { frequency: string; interval: number; intervalUnit: string }) {
  if (s.frequency === "CUSTOM") return t("recurrence.custom", { n: s.interval, unit: t(`appointments.units.${s.intervalUnit}`).toLowerCase() });
  return t(`frequency.${s.frequency}`);
}

export const APPOINTMENT_TONES: Record<string, BadgeTone> = {
  SCHEDULED: "blue",
  IN_PROGRESS: "amber",
  COMPLETED: "green",
  CANCELLED: "red",
  SKIPPED: "gray",
};

export const INVOICE_TONES: Record<string, BadgeTone> = {
  DRAFT: "gray",
  SENT: "blue",
  PAID: "green",
  OVERDUE: "red",
  CANCELLED: "gray",
};

export const QUOTE_TONES: Record<string, BadgeTone> = {
  DRAFT: "gray",
  SENT: "blue",
  APPROVED: "green",
  REJECTED: "red",
  CONVERTED: "violet",
  EXPIRED: "amber",
};

export const PAYROLL_TONES: Record<string, BadgeTone> = { DRAFT: "gray", APPROVED: "blue", PUBLISHED: "green" };

export const BOOKING_TONES: Record<string, BadgeTone> = {
  PENDING: "amber",
  APPROVED: "green",
  DECLINED: "gray",
};

/** OVERDUE is derived: a sent, unpaid invoice past its due date. */
export function invoiceStatus(inv: { status: string; dueDate: string }, today: string) {
  return inv.status === "SENT" && inv.dueDate < today ? "OVERDUE" : inv.status;
}

/** EXPIRED is derived: a draft/sent quote past its expiration date. */
export function quoteStatus(q: { status: string; expiresAt: string }, today: string) {
  return (q.status === "DRAFT" || q.status === "SENT") && q.expiresAt < today ? "EXPIRED" : q.status;
}
