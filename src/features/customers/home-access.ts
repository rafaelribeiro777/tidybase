// Home Access & Special Instructions: encrypted storage, reads and the access record.
// Who may read them is decided by the callers' own guards:
//   • admins (requireCtx), • the customer (requireCustomer + own property),
//   • workers assigned to an ACTIVE job at the property (loadJob, scoped by assignment).
import { db } from "@/lib/db";
import { decryptText, encryptText } from "@/lib/crypto";
import { HOME_ACCESS_FIELDS, type HomeAccessData } from "@/features/portal/portal-constants";
import { audit, type Actor } from "@/features/messaging/notify";

export function cleanHomeAccess(input: Record<string, unknown>): HomeAccessData {
  const out: HomeAccessData = {};
  for (const f of HOME_ACCESS_FIELDS) {
    const v = input[f];
    if (typeof v === "string" && v.trim()) out[f] = v.trim().slice(0, 1000);
  }
  return out;
}

export async function readHomeAccess(propertyId: string): Promise<(HomeAccessData & { _updatedAt?: Date; _updatedBy?: string | null }) | null> {
  const row = await db.homeAccess.findUnique({ where: { propertyId } });
  if (!row) return null;
  const json = decryptText(row.data);
  if (!json) return null;
  try {
    return { ...cleanHomeAccess(JSON.parse(json)), _updatedAt: row.updatedAt, _updatedBy: row.updatedByType === "CUSTOMER" ? null : row.updatedByName };
  } catch {
    return null;
  }
}

export async function writeHomeAccess(companyId: string, propertyId: string, data: HomeAccessData, by: { type: "CUSTOMER" | "USER"; name?: string | null }) {
  const enc = encryptText(JSON.stringify(data));
  await db.homeAccess.upsert({
    where: { propertyId },
    create: { companyId, propertyId, data: enc, updatedByType: by.type, updatedByName: by.name ?? null },
    update: { data: enc, updatedByType: by.type, updatedByName: by.name ?? null },
  });
}

/** Records that someone viewed a property's access instructions (deduplicated per 10 minutes). */
export async function logHomeAccessView(companyId: string, actor: Actor, propertyId: string, appointmentId?: string) {
  const recent = await db.auditLog.findFirst({
    where: { companyId, action: "homeAccess.viewed", entityType: "property", entityId: propertyId, actorId: actor.id ?? undefined, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    select: { id: true },
  });
  if (recent) return;
  await audit(companyId, actor, "homeAccess.viewed", { type: "property", id: propertyId }, appointmentId ? { appointmentId } : undefined);
}

export function hasHomeAccess(d: HomeAccessData | null) {
  return !!d && HOME_ACCESS_FIELDS.some((f) => d[f]);
}
