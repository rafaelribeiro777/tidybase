// Server-only helpers shared by server actions. Every lookup is scoped by companyId so a
// request can never read or modify another company's records (multi-tenant isolation).
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Ctx } from "@/lib/context";
import { isLocale } from "@/lib/i18n/config";
import {
  addressSchema,
  formToObject,
  parseForm,
  zEmailOpt,
  zFloatOpt,
  zIntOpt,
  zOpt,
  zPhoneOpt,
  zReq,
} from "@/lib/validation";

export async function ownedCleanerIds(companyId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.cleaner.findMany({ where: { companyId, id: { in: ids } }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function ownedServiceTypeId(companyId: string, id: string | undefined | null) {
  if (!id) return null;
  const st = await db.serviceType.findFirst({ where: { companyId, id }, select: { id: true } });
  return st?.id ?? null;
}

export const zLocale = z.preprocess((v) => (isLocale(v) ? v : "en"), z.string());

export const newCustomerSchema = z.object({
  name: zReq(120),
  email: zEmailOpt,
  phone: zPhoneOpt,
  locale: zLocale,
});

export const propertyDetailsSchema = z.object({
  label: zOpt(60),
  sizeSqft: zIntOpt(0, 100000),
  bedrooms: zIntOpt(0, 50),
  bathrooms: zFloatOpt(0, 50),
  accessInstructions: zOpt(2000),
  petsNotes: zOpt(1000),
});

/**
 * Resolves the customer + property for forms that allow either picking existing records
 * or entering new ones inline (appointment and quote forms).
 *   customerMode = "existing" | "new";  propertyMode = "existing" | "new"
 * New-record fields are prefixed with "nc_" (customer) and "np_" (property).
 * Nothing is written here: on success the caller runs `commit(tx)` once its OWN fields are valid too,
 * ideally inside its write transaction, so an invalid submit never leaves orphan Customer/Property rows.
 */
export async function resolveCustomerProperty(
  ctx: Ctx,
  fd: FormData,
  opts: { requireProperty: boolean },
): Promise<
  | { ok: true; commit: (tx?: Prisma.TransactionClient) => Promise<{ customerId: string; propertyId: string | null }> }
  | { ok: false; errors: Record<string, string> }
> {
  const customerMode = fd.get("customerMode") === "new" ? "new" : "existing";
  const propertyMode = customerMode === "new" ? "new" : fd.get("propertyMode") === "new" ? "new" : "existing";
  const errors: Record<string, string> = {};

  let customerId: string | null = null;
  let newCustomer: z.infer<typeof newCustomerSchema> | null = null;
  if (customerMode === "existing") {
    const id = String(fd.get("customerId") || "");
    const c = id ? await db.customer.findFirst({ where: { id, companyId: ctx.companyId }, select: { id: true } }) : null;
    if (!c) errors.customerId = "validation.required";
    else customerId = c.id;
  } else {
    const p = parseForm(newCustomerSchema, formToObject(fd, "nc_"), "nc_");
    if (!p.success) Object.assign(errors, p.errors);
    else newCustomer = p.data;
  }

  let propertyId: string | null = null;
  let newProperty: (z.infer<typeof addressSchema> & z.infer<typeof propertyDetailsSchema>) | null = null;
  if (propertyMode === "existing") {
    const id = String(fd.get("propertyId") || "");
    if (id && customerId) {
      const p = await db.property.findFirst({ where: { id, customerId, companyId: ctx.companyId }, select: { id: true } });
      if (!p) errors.propertyId = "validation.required";
      else propertyId = p.id;
    } else if (opts.requireProperty && !errors.customerId) errors.propertyId = "validation.required";
  } else {
    const raw = formToObject(fd, "np_");
    const hasAny = ["street", "city", "state", "zip"].some((k) => raw[k]?.trim());
    if (opts.requireProperty || hasAny) {
      const a = parseForm(addressSchema, raw, "np_");
      const d = parseForm(propertyDetailsSchema, raw, "np_");
      if (!a.success) Object.assign(errors, a.errors);
      if (!d.success) Object.assign(errors, d.errors);
      if (a.success && d.success) newProperty = { ...a.data, ...d.data };
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    commit: async (tx = db) => {
      let cid = customerId;
      let pid = propertyId;
      if (newCustomer) cid = (await tx.customer.create({ data: { ...newCustomer, companyId: ctx.companyId } })).id;
      if (newProperty) pid = (await tx.property.create({ data: { ...newProperty, companyId: ctx.companyId, customerId: cid! } })).id;
      return { customerId: cid!, propertyId: pid };
    },
  };
}

export function withToast(path: string, key: string, tone?: "success" | "error" | "info") {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}toast=${encodeURIComponent(key)}${tone ? `&tone=${tone}` : ""}`;
}
