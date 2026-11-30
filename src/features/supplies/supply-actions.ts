"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { RETAILERS, SUPPLY_CATEGORIES, UNITS } from "@/features/supplies/supplies";
import { fail, parseForm, zDateOpt, zFloatOpt, zIntReq, zMoneyOpt, zMoneyReq, zOpt, zReq, type ActionResult } from "@/lib/validation";
import { withToast } from "@/lib/action-helpers";

const httpUrl = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().url("validation.url").max(1000).refine((u) => /^https?:\/\//i.test(u), "validation.url").optional(),
);

const productSchema = z.object({
  name: zReq(200),
  category: z.enum(SUPPLY_CATEGORIES),
  brand: zOpt(100),
  retailer: z.enum(RETAILERS),
  packageSize: zFloatOpt(0, 100000),
  unit: z.preprocess((v) => (v === "" ? undefined : v), z.enum(UNITS).optional()),
  priceCents: zMoneyOpt,
  shippingCents: zMoneyOpt,
  availability: z.enum(["IN_STOCK", "OUT_OF_STOCK", "UNKNOWN"]).default("UNKNOWN"),
  url: httpUrl,
  imageUrl: httpUrl,
  verifiedAt: zDateOpt,
});

export async function saveProduct(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(productSchema, { ...raw, priceCents: raw.price, shippingCents: raw.shipping });
  if (!p.success) {
    const e = { ...p.errors };
    if (e.priceCents) e.price = e.priceCents;
    if (e.shippingCents) e.shipping = e.shippingCents;
    return fail(e);
  }
  const data = {
    ...p.data,
    brand: p.data.brand ?? null,
    packageSize: p.data.packageSize ?? null,
    unit: p.data.unit ?? null,
    priceCents: p.data.priceCents ?? null,
    shippingCents: p.data.shippingCents ?? null,
    url: p.data.url ?? null,
    imageUrl: p.data.imageUrl ?? null,
    verifiedAt: p.data.priceCents != null ? (p.data.verifiedAt ?? ctx.today) : null,
    source: "MANUAL",
  };
  if (id) {
    const res = await db.supplyProduct.updateMany({ where: { id, companyId: ctx.companyId }, data });
    if (!res.count) return { ok: false, message: "common.notFound" };
  } else {
    await db.supplyProduct.create({ data: { ...data, companyId: ctx.companyId } });
  }
  redirect(withToast("/supplies", "supplies.saved"));
}

export async function deleteProduct(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.supplyProduct.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  redirect(withToast("/supplies", "supplies.deleted"));
}

export async function toggleFavorite(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const p = await db.supplyProduct.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!p) return { ok: false, message: "common.notFound" };
  await db.supplyProduct.update({ where: { id }, data: { favorite: !p.favorite } });
  revalidatePath("/supplies");
  return { ok: true, message: p.favorite ? "supplies.unsaved" : "supplies.savedFavorite" };
}

export async function addToList(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const productId = String(fd.get("productId") || "");
  const name = String(fd.get("name") || "").trim();
  let label = name;
  let pid: string | null = null;
  if (productId) {
    const p = await db.supplyProduct.findFirst({ where: { id: productId, companyId: ctx.companyId } });
    if (!p) return { ok: false, message: "common.notFound" };
    const existing = await db.shoppingListItem.findFirst({ where: { companyId: ctx.companyId, productId, purchased: false } });
    if (existing) {
      await db.shoppingListItem.update({ where: { id: existing.id }, data: { quantity: existing.quantity + 1 } });
      revalidatePath("/supplies");
      return { ok: true, message: "supplies.addedToList" };
    }
    label = p.name;
    pid = p.id;
  }
  if (!label) return fail({ name: "validation.required" });
  await db.shoppingListItem.create({ data: { companyId: ctx.companyId, productId: pid, name: label.slice(0, 200) } });
  revalidatePath("/supplies");
  return { ok: true, message: "supplies.addedToList" };
}

export async function updateListItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const p = parseForm(z.object({ quantity: zIntReq(1, 999) }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  await db.shoppingListItem.updateMany({ where: { id, companyId: ctx.companyId }, data: { quantity: p.data.quantity } });
  revalidatePath("/supplies");
  return { ok: true };
}

/** Marks an item purchased and (optionally) records the cost as an expense for profit tracking. */
export async function togglePurchased(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const item = await db.shoppingListItem.findFirst({ where: { id, companyId: ctx.companyId }, include: { product: true } });
  if (!item) return { ok: false, message: "common.notFound" };
  const purchased = !item.purchased;
  await db.shoppingListItem.update({ where: { id }, data: { purchased } });
  const price = item.product?.priceCents;
  if (purchased && price != null) {
    await db.expense.create({
      data: {
        companyId: ctx.companyId,
        date: ctx.today,
        category: "SUPPLIES",
        description: `${item.name} × ${item.quantity}`,
        amountCents: price * item.quantity + (item.product?.shippingCents ?? 0),
      },
    });
  }
  revalidatePath("/supplies");
  revalidatePath("/dashboard");
  return { ok: true, message: purchased ? (price != null ? "supplies.purchasedExpense" : "supplies.purchased") : "supplies.unpurchased" };
}

export async function removeListItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.shoppingListItem.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  revalidatePath("/supplies");
  return { ok: true };
}

export async function clearPurchased(): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.shoppingListItem.deleteMany({ where: { companyId: ctx.companyId, purchased: true } });
  revalidatePath("/supplies");
  return { ok: true, message: "supplies.listCleared" };
}

const expenseSchema = z.object({ description: zReq(200), amountCents: zMoneyReq, date: zDateOpt });

export async function addExpense(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(expenseSchema, { ...raw, amountCents: raw.amount });
  if (!p.success) return fail({ ...p.errors, ...(p.errors.amountCents ? { amount: p.errors.amountCents } : {}) });
  await db.expense.create({
    data: { companyId: ctx.companyId, description: p.data.description, amountCents: p.data.amountCents, date: p.data.date ?? ctx.today, category: "SUPPLIES" },
  });
  revalidatePath("/supplies");
  revalidatePath("/dashboard");
  return { ok: true, message: "supplies.expenseAdded" };
}

export async function deleteExpense(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  await db.expense.deleteMany({ where: { id: String(fd.get("id") || ""), companyId: ctx.companyId } });
  revalidatePath("/supplies");
  revalidatePath("/dashboard");
  return { ok: true, message: "supplies.expenseDeleted" };
}
