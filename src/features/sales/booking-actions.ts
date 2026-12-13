"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { sendEmail, emailResult, emailStatusMessage } from "@/lib/email";
import { makeFormatters } from "@/lib/format";
import type { ActionResult } from "@/lib/validation";
import { emailText } from "@/features/documents/documents";
import { withToast } from "@/lib/action-helpers";

// Booking requests from the earlier anonymous booking form. New requests now arrive as Quote
// Requests through the customer portal (src/features/portal/portal-actions.ts); existing booking requests
// can still be reviewed here.

// ---------- Owner: review requests ----------

/** Creates (or reuses, matched by email) the customer + property for a request, then opens the scheduling form prefilled. */
async function materialize(id: string) {
  const ctx = await requireCtx();
  const r = await db.bookingRequest.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!r) return null;
  let customer = await db.customer.findFirst({ where: { companyId: ctx.companyId, email: r.email } });
  if (!customer) {
    customer = await db.customer.create({
      data: { companyId: ctx.companyId, name: r.name, email: r.email, phone: r.phone, locale: r.locale, serviceTypeId: r.serviceTypeId },
    });
  }
  let property = await db.property.findFirst({ where: { customerId: customer.id, street: r.street, zip: r.zip, unit: r.unit } });
  if (!property) {
    property = await db.property.create({
      data: {
        companyId: ctx.companyId,
        customerId: customer.id,
        street: r.street,
        unit: r.unit,
        city: r.city,
        state: r.state,
        zip: r.zip,
        country: r.country,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        sizeSqft: r.sizeSqft,
      },
    });
  }
  return { r, customer, property };
}

export async function approveBooking(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await materialize(String(fd.get("id") || ""));
  if (!m) return { ok: false, message: "common.notFound" };
  redirect(`/schedule/new?bookingId=${m.r.id}&customerId=${m.customer.id}&propertyId=${m.property.id}`);
}

export async function quoteFromBooking(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const m = await materialize(String(fd.get("id") || ""));
  if (!m) return { ok: false, message: "common.notFound" };
  redirect(`/quotes/new?bookingId=${m.r.id}&customerId=${m.customer.id}&propertyId=${m.property.id}`);
}

export async function declineBooking(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const notify = fd.get("notify") === "true";
  const r = await db.bookingRequest.findFirst({ where: { id, companyId: ctx.companyId, status: "PENDING" } });
  if (!r) return { ok: false, message: "common.notFound" };
  await db.bookingRequest.update({ where: { id }, data: { status: "DECLINED" } });
  if (notify) {
    const mail = emailText("bookingDeclined", r.locale, ctx.company, { name: r.name });
    const status = await sendEmail({ companyId: ctx.companyId, to: r.email, ...mail, replyTo: ctx.company.email, fromName: ctx.company.name, relatedType: "booking", relatedId: r.id });
    revalidatePath("/quotes");
    redirect(withToast("/quotes?tab=requests", emailStatusMessage(status), emailResult(status).tone));
  }
  revalidatePath("/quotes");
  redirect(withToast("/quotes?tab=requests", "bookings.declined"));
}

/** Called after an appointment is created from a request: confirm to the customer in their language. */
export async function sendBookingConfirmation(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await requireCtx();
  const id = String(fd.get("id") || "");
  const r = await db.bookingRequest.findFirst({ where: { id, companyId: ctx.companyId }, include: { appointment: true } });
  if (!r?.appointment) return { ok: false, message: "common.notFound" };
  const fmt = makeFormatters(r.locale, ctx.company.currency, ctx.company.timezone);
  const mail = emailText("bookingConfirmed", r.locale, ctx.company, {
    name: r.name,
    date: fmt.date(r.appointment.date, "full"),
    time: fmt.time(r.appointment.startTime),
    price: fmt.money(r.appointment.priceCents),
  });
  const status = await sendEmail({ companyId: ctx.companyId, to: r.email, ...mail, replyTo: ctx.company.email, fromName: ctx.company.name, relatedType: "booking", relatedId: r.id });
  revalidatePath(`/quotes/requests/${id}`);
  return emailResult(status);
}

