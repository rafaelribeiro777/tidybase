"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addressSchema, fail, formToObject, parseForm, zEmailOpt, zMoneyOpt, zOpt, zPhoneOpt, zReq, type ActionResult } from "@/lib/validation";
import { ownedServiceTypeId, propertyDetailsSchema, withToast, zLocale } from "@/lib/action-helpers";

const customerSchema = z.object({
  name: zReq(120),
  email: zEmailOpt,
  phone: zPhoneOpt,
  locale: zLocale,
  serviceTypeId: zOpt(50),
  standardPriceCents: zMoneyOpt,
  notes: zOpt(5000),
});

export async function saveCustomer(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(customerSchema, { ...raw, standardPriceCents: raw.standardPrice });
  const errors: Record<string, string> = p.success ? {} : { ...p.errors };
  if (errors.standardPriceCents) errors.standardPrice = errors.standardPriceCents;

  // Optional first property when creating a customer
  let property: Record<string, unknown> | null = null;
  if (!id) {
    const addr = formToObject(fd, "np_");
    if (["street", "city", "state", "zip"].some((k) => addr[k]?.trim())) {
      const a = parseForm(addressSchema, addr, "np_");
      const d = parseForm(propertyDetailsSchema, addr, "np_");
      if (!a.success) Object.assign(errors, a.errors);
      if (!d.success) Object.assign(errors, d.errors);
      if (a.success && d.success) property = { ...a.data, ...d.data };
    }
  }
  if (!p.success || Object.keys(errors).length) return fail(errors);

  const data = { ...p.data, serviceTypeId: await ownedServiceTypeId(ctx.companyId, p.data.serviceTypeId) };
  if (id) {
    const existing = await db.customer.findFirst({ where: { id, companyId: ctx.companyId } });
    if (!existing) return { ok: false, message: "common.notFound" };
    await db.customer.update({ where: { id }, data: { ...data, email: data.email ?? null, phone: data.phone ?? null, notes: data.notes ?? null, standardPriceCents: data.standardPriceCents ?? null } });
    revalidatePath(`/customers/${id}`);
    redirect(withToast(`/customers/${id}`, "customers.saved"));
  }
  const c = await db.customer.create({
    data: {
      ...data,
      companyId: ctx.companyId,
      properties: property ? { create: { ...(property as object), companyId: ctx.companyId } as never } : undefined,
    },
  });
  redirect(withToast(`/customers/${c.id}`, "customers.created"));
}

export async function saveProperty(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const customerId = String(fd.get("customerId") || "");
  const id = String(fd.get("id") || "");
  const customer = await db.customer.findFirst({ where: { id: customerId, companyId: ctx.companyId } });
  if (!customer) return { ok: false, message: "common.notFound" };
  const raw = formToObject(fd, "np_");
  const a = parseForm(addressSchema, raw, "np_");
  const d = parseForm(propertyDetailsSchema, raw, "np_");
  if (!a.success || !d.success) return fail({ ...(a.success ? {} : a.errors), ...(d.success ? {} : d.errors) });
  const data = {
    ...a.data,
    ...d.data,
    unit: a.data.unit ?? null,
    lat: a.data.lat ?? null,
    lng: a.data.lng ?? null,
    label: d.data.label ?? null,
    sizeSqft: d.data.sizeSqft ?? null,
    bedrooms: d.data.bedrooms ?? null,
    bathrooms: d.data.bathrooms ?? null,
    accessInstructions: d.data.accessInstructions ?? null,
    petsNotes: d.data.petsNotes ?? null,
  };
  if (id) {
    const prop = await db.property.findFirst({ where: { id, customerId, companyId: ctx.companyId } });
    if (!prop) return { ok: false, message: "common.notFound" };
    await db.property.update({ where: { id }, data });
  } else {
    await db.property.create({ data: { ...data, companyId: ctx.companyId, customerId } });
  }
  revalidatePath(`/customers/${customerId}`);
  return { ok: true, message: "properties.saved" };
}

export async function deleteProperty(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const prop = await db.property.findFirst({ where: { id, companyId: ctx.companyId }, include: { _count: { select: { appointments: true } } } });
  if (!prop) return { ok: false, message: "common.notFound" };
  if (prop._count.appointments > 0) return { ok: false, message: "properties.inUse" };
  await db.property.delete({ where: { id } });
  revalidatePath(`/customers/${prop.customerId}`);
  return { ok: true, message: "properties.deleted" };
}

export async function setCustomerArchived(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const archived = fd.get("archived") === "true";
  const res = await db.customer.updateMany({ where: { id, companyId: ctx.companyId }, data: { archived } });
  if (!res.count) return { ok: false, message: "common.notFound" };
  if (archived) {
    // Stop future recurring visits for archived customers.
    await db.recurringSeries.updateMany({ where: { customerId: id, companyId: ctx.companyId }, data: { active: false } });
    await db.appointment.deleteMany({
      where: { companyId: ctx.companyId, customerId: id, seriesId: { not: null }, status: "SCHEDULED", date: { gte: ctx.today } },
    });
  }
  revalidatePath(`/customers/${id}`);
  return { ok: true, message: archived ? "customers.archived" : "customers.restored" };
}
