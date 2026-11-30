// Shared option lists for the customer portal (labels live in src/messages/portal/*.json).

export const CLEANING_AREAS = ["KITCHEN", "LIVING", "DINING", "BEDROOMS", "BATHROOMS", "HALLWAYS", "STAIRS", "LAUNDRY", "OFFICE", "OTHER"] as const;
export type CleaningArea = (typeof CLEANING_AREAS)[number];

export const CLEANING_TYPES = ["STANDARD", "DEEP", "MOVE_IN", "MOVE_OUT", "OTHER"] as const;
export type CleaningType = (typeof CLEANING_TYPES)[number];

export const PROPERTY_TYPES = ["HOUSE", "APARTMENT", "CONDO", "TOWNHOUSE", "OTHER"] as const;

// Request frequencies. TRIWEEKLY becomes a CUSTOM "every 3 weeks" schedule on the official quote.
export const REQUEST_FREQUENCIES = ["ONE_TIME", "WEEKLY", "BIWEEKLY", "TRIWEEKLY", "MONTHLY", "CUSTOM"] as const;
export type RequestFrequency = (typeof REQUEST_FREQUENCIES)[number];

export const CONDITION_LEVELS = ["LIGHT", "NORMAL", "HEAVY", "VERY_HEAVY"] as const;
export type ConditionLevel = (typeof CONDITION_LEVELS)[number];

export const REQUEST_STATUSES = ["NEW", "UNDER_REVIEW", "INFO_REQUIRED", "PRELIM_SENT", "APPROVED", "SENT", "ACCEPTED", "REJECTED", "DECLINED", "EXPIRED"] as const;

export const PAYMENT_METHOD_KINDS = ["ZELLE", "CARD", "APPLE_PAY", "IN_APP", "OTHER"] as const;
export type PaymentMethodKind = (typeof PAYMENT_METHOD_KINDS)[number];
/** Methods that need an online payment provider (card processing) — see src/features/billing/payments. */
export const GATEWAY_METHODS: PaymentMethodKind[] = ["CARD", "APPLE_PAY", "IN_APP"];

// Home Access & Special Instructions fields. SENSITIVE ones may hold codes: they're never put in
// notifications or list screens, only on the job detail of assigned workers (and for admins).
export const HOME_ACCESS_FIELDS = ["entry", "keys", "lockbox", "gateCode", "alarm", "parking", "pets", "attention", "products", "other"] as const;
export type HomeAccessField = (typeof HOME_ACCESS_FIELDS)[number];
export const SENSITIVE_ACCESS_FIELDS: HomeAccessField[] = ["keys", "lockbox", "gateCode", "alarm"];
export type HomeAccessData = Partial<Record<HomeAccessField, string>>;

/** Display status of a request (EXPIRED is derived from the official quote). */
export function requestStatus(r: { status: string; quote?: { expiresAt: string; status: string } | null }, today: string) {
  if (r.status === "SENT" && r.quote && r.quote.status === "SENT" && r.quote.expiresAt < today) return "EXPIRED";
  return r.status;
}

export const REQUEST_TONES: Record<string, "gray" | "green" | "blue" | "amber" | "red" | "violet"> = {
  NEW: "amber",
  UNDER_REVIEW: "blue",
  INFO_REQUIRED: "amber",
  PRELIM_SENT: "violet",
  APPROVED: "blue",
  SENT: "blue",
  ACCEPTED: "green",
  REJECTED: "red",
  DECLINED: "gray",
  EXPIRED: "gray",
};

/** Digits only — the phone number is the customer's sign-in ID. */
export function normalizePhone(v: string) {
  return v.replace(/\D/g, "");
}

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  try {
    const v = JSON.parse(s || "");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
