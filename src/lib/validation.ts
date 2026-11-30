import { z } from "zod";
import { isDate, isTime } from "./dates";
import { parseMoneyToCents } from "./format";

/**
 * Validation messages are i18n keys (e.g. "validation.required"); the UI translates them,
 * so every validation error appears in the owner's language.
 */
export type ActionResult = {
  ok: boolean;
  errors?: Record<string, string>;
  message?: string; // i18n key
  messageVars?: Record<string, string | number>;
  tone?: "success" | "error" | "info";
  data?: Record<string, unknown>;
};

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const trim = (v: unknown) => (typeof v === "string" ? v.trim() : v);

export const zReq = (max = 200) =>
  z.preprocess(trim, z.string({ required_error: "validation.required" }).min(1, "validation.required").max(max, "validation.tooLong"));

export const zOpt = (max = 2000) =>
  z.preprocess((v) => emptyToUndef(trim(v)), z.string().max(max, "validation.tooLong").optional());

export const zEmailReq = z.preprocess(
  trim,
  z.string({ required_error: "validation.required" }).min(1, "validation.required").email("validation.email").max(200),
);
export const zEmailOpt = z.preprocess(
  (v) => emptyToUndef(trim(v)),
  z.string().email("validation.email").max(200).optional(),
);

export const zPhoneOpt = z.preprocess(
  (v) => emptyToUndef(trim(v)),
  z
    .string()
    .regex(/^[+()\-.\s\d]{7,25}$/, "validation.phone")
    .optional(),
);

export const zDate = z.preprocess(trim, z.string({ required_error: "validation.required" }).refine(isDate, "validation.date"));
export const zDateOpt = z.preprocess((v) => emptyToUndef(trim(v)), z.string().refine(isDate, "validation.date").optional());
export const zTime = z.preprocess(trim, z.string({ required_error: "validation.required" }).refine(isTime, "validation.time"));
export const zTimeOpt = z.preprocess((v) => emptyToUndef(trim(v)), z.string().refine(isTime, "validation.time").optional());

export const zMoneyReq = z.preprocess(
  (v) => parseMoneyToCents(v),
  z.number({ invalid_type_error: "validation.money", required_error: "validation.required" }).int().min(0, "validation.positive").max(100_000_000, "validation.money"),
);
export const zMoneyOpt = z.preprocess(
  (v) => (emptyToUndef(v) === undefined ? undefined : parseMoneyToCents(v)),
  z.number({ invalid_type_error: "validation.money" }).int().min(0, "validation.positive").max(100_000_000).optional(),
);

export const zIntOpt = (min = 0, max = 1_000_000) =>
  z.preprocess(
    (v) => (emptyToUndef(v) === undefined ? undefined : Number(String(v).replace(",", "."))),
    z.number({ invalid_type_error: "validation.number" }).int("validation.number").min(min, "validation.positive").max(max, "validation.number").optional(),
  );
export const zIntReq = (min = 0, max = 1_000_000) =>
  z.preprocess(
    (v) => (emptyToUndef(v) === undefined ? undefined : Number(String(v).replace(",", "."))),
    z.number({ invalid_type_error: "validation.number", required_error: "validation.required" }).int("validation.number").min(min, "validation.positive").max(max, "validation.number"),
  );
export const zFloatOpt = (min = 0, max = 1_000_000) =>
  z.preprocess(
    (v) => (emptyToUndef(v) === undefined ? undefined : Number(String(v).replace(",", "."))),
    z.number({ invalid_type_error: "validation.number" }).min(min, "validation.positive").max(max, "validation.number").optional(),
  );

export const zBool = z.preprocess((v) => v === "on" || v === "true" || v === true || v === "1", z.boolean());

/** US ZIP (5 or 9 digits) is enforced for US addresses; other countries get a generic postal-code check. */
export const addressSchema = z
  .object({
    street: zReq(200),
    unit: zOpt(50),
    city: zReq(100),
    state: zReq(100),
    zip: zReq(20),
    country: z.preprocess((v) => (emptyToUndef(trim(v)) ?? "US"), z.string().max(2)),
    lat: zFloatOpt(-90, 90),
    lng: zFloatOpt(-180, 180),
    verified: zBool,
  })
  .superRefine((a, ctx) => {
    if (a.country === "US" && !/^\d{5}(-?\d{4})?$/.test(a.zip)) {
      ctx.addIssue({ code: "custom", path: ["zip"], message: "validation.zip" });
    } else if (!/^[A-Za-z0-9\s-]{3,10}$/.test(a.zip)) {
      ctx.addIssue({ code: "custom", path: ["zip"], message: "validation.zip" });
    }
  });

export function formToObject(fd: FormData, prefix = "") {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    if (prefix) {
      if (k.startsWith(prefix)) obj[k.slice(prefix.length)] = v;
    } else obj[k] = v;
  }
  return obj;
}

export function parseForm<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown,
  errorPrefix = "",
): { success: true; data: z.infer<S> } | { success: false; errors: Record<string, string> } {
  const r = schema.safeParse(input);
  if (r.success) return { success: true, data: r.data };
  const errors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = errorPrefix + issue.path.join(".");
    if (!errors[key]) errors[key] = issue.message.startsWith("validation.") ? issue.message : "validation.invalid";
  }
  return { success: false, errors };
}

export function fail(errors: Record<string, string>, message = "common.fixErrors"): ActionResult {
  return { ok: false, errors, message };
}
