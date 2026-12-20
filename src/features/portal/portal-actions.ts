"use server";

// Customer portal actions. Every action starts with customerOrThrow() and only touches the
// signed-in customer's own records (scoped by companyId + customerId, see portal-data.ts).
// Customers can request things (quotes, schedule changes, payment verification) but can never
// change prices, the company's schedule, or mark anything as paid.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { createCustomerSession, customerOrThrow, type CustomerCtx } from "@/features/portal/customer-auth";
import { formatAddress } from "@/features/customers/geocode";
import { deleteFile, savePhoto } from "@/lib/storage";
import { CLEANING_AREAS, CLEANING_TYPES, PROPERTY_TYPES, REQUEST_FREQUENCIES, normalizePhone } from "@/features/portal/portal-constants";
import {
  addressSchema,
  fail,
  formToObject,
  parseForm,
  zDate,
  zDateOpt,
  zEmailOpt,
  zFloatOpt,
  zIntOpt,
  zMoneyReq,
  zOpt,
  zReq,
  zTimeOpt,
  type ActionResult,
} from "@/lib/validation";
import { zLocale } from "@/lib/action-helpers";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { audit, notifyAdmins, notifyCustomer } from "@/features/messaging/notify";
import { messageLang } from "@/features/messaging/language";
import { translateForReaders } from "@/features/messaging/translation";
import { propertyScope, requestScope } from "./portal-data";
import { processNewRequest } from "@/features/sales/quote-estimates";
import { cleanHomeAccess, readHomeAccess, writeHomeAccess } from "@/features/customers/home-access";

const zPhoneReq = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v),
  z.string({ required_error: "validation.required" }).min(1, "validation.required").regex(/^[+()\-.\s\d]{7,25}$/, "validation.phone"),
);

async function requestMeta() {
  const h = await headers();
  return { ip: clientIp(h), userAgent: (h.get("user-agent") ?? "").slice(0, 200) };
}

const actor = (c: CustomerCtx) => ({ type: "CUSTOMER" as const, id: c.account.id, name: c.account.name });

function revalidatePortal() {
  revalidatePath("/portal", "layout");
}

const MAX_REQUEST_PHOTOS = 12;
const HOUR = 3600_000;

/** Per-account limits on actions that store files or cost money (checked before any file is saved). */
const tooMany = (key: string, max: number, windowMs: number): ActionResult | null =>
  rateLimited(key, max, windowMs) ? { ok: false, message: "bookings.tooMany" } : null;

// ---------------------------------------------------------------------------------------------
// Quote request (7-step form)
// ---------------------------------------------------------------------------------------------

const requestSchema = z.object({
  contactName: zReq(120),
  contactPhone: zPhoneReq,
  contactEmail: zEmailOpt,
  locale: zLocale,
  bedrooms: zIntOpt(0, 50),
  bathrooms: zFloatOpt(0, 50),
  sizeSqft: zIntOpt(0, 100000),
  propertyType: z.preprocess((v) => (v === "" ? undefined : v), z.enum(PROPERTY_TYPES).optional()),
  floors: zIntOpt(1, 20),
  propertyNotes: zOpt(2000),
  otherAreas: zOpt(500),
  cleaningType: z.enum(CLEANING_TYPES, { errorMap: () => ({ message: "validation.required" }) }),
  cleaningTypeOther: zOpt(500),
  frequency: z.enum(REQUEST_FREQUENCIES, { errorMap: () => ({ message: "validation.required" }) }),
  frequencyCustom: zOpt(200),
  schedulingNotes: zOpt(1000),
  conditionNotes: zOpt(2000),
  specialRequirements: zOpt(2000),
  pets: zOpt(1000),
  attention: zOpt(2000),
  products: zOpt(1000),
  otherNotes: zOpt(2000),
});

/** Saves uploaded photos; returns keys or the first error. */
async function savePhotos(companyId: string, fd: FormData, max: number) {
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > max) return { error: "portal.quote.errors.tooManyPhotos" as const };
  const saved: { key: string; index: number }[] = [];
  for (let i = 0; i < files.length; i++) {
    const r = await savePhoto(companyId, files[i]);
    if ("error" in r) {
      for (const s of saved) await deleteFile(s.key);
      return { error: r.error };
    }
    saved.push({ key: r.key, index: i });
  }
  return { saved };
}

/** Waits for the DB writes; if they fail, deletes the files saved for them (nothing points to them). */
async function deleteFilesOnError<T>(saved: { key: string }[], writes: Promise<T>): Promise<T> {
  try {
    return await writes;
  } catch (e) {
    for (const s of saved) await deleteFile(s.key);
    throw e;
  }
}

export async function submitQuoteRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const p = parseForm(requestSchema, Object.fromEntries(fd));
  const errors: Record<string, string> = p.success ? {} : { ...p.errors };
  const areas = [...new Set(fd.getAll("areas").map(String))].filter((a) => (CLEANING_AREAS as readonly string[]).includes(a));
  if (!areas.length) errors.areas = "portal.quote.errors.areas";
  if (p.success && p.data.cleaningType === "OTHER" && !p.data.cleaningTypeOther) errors.cleaningTypeOther = "validation.required";
  if (p.success && p.data.frequency === "CUSTOM" && !p.data.frequencyCustom) errors.frequencyCustom = "validation.required";
  if (p.success && normalizePhone(p.data.contactPhone).length < 7) errors.contactPhone = "validation.phone";
  if (p.success && p.data.bedrooms == null) errors.bedrooms = "validation.required";
  if (p.success && p.data.bathrooms == null) errors.bathrooms = "validation.required";

  // Service address: one of the customer's saved addresses, or a new one.
  let propertyId: string | null = null;
  let newAddress: z.infer<typeof addressSchema> | null = null;
  if (fd.get("propertyMode") === "new") {
    const a = parseForm(addressSchema, formToObject(fd, "a_"), "a_");
    if (!a.success) Object.assign(errors, a.errors);
    else newAddress = a.data;
  } else {
    const prop = await db.property.findFirst({ where: { id: String(fd.get("propertyId") || ""), ...propertyScope(c) }, select: { id: true } });
    if (!prop) errors.propertyId = "validation.required";
    else propertyId = prop.id;
  }
  if (!p.success || Object.keys(errors).length) return fail(errors);
  const d = p.data;

  const areaNotes: Record<string, string> = {};
  for (const a of areas) {
    const note = String(fd.get(`areaNote_${a}`) || "").trim();
    if (note) areaNotes[a] = note.slice(0, 500);
  }
  const limited = tooMany(`qreq:${c.account.id}`, 5, 24 * HOUR);
  if (limited) return limited;
  const photos = await savePhotos(c.companyId, fd, MAX_REQUEST_PHOTOS);
  if ("error" in photos) return fail({ photos: photos.error! });

  const request = await deleteFilesOnError(photos.saved!, db.$transaction(async (tx) => {
    if (newAddress) {
      const hasPrimary = await tx.property.count({ where: { ...propertyScope(c), isPrimary: true } });
      const created = await tx.property.create({
        data: {
          companyId: c.companyId,
          customerId: c.customerId,
          street: newAddress.street,
          unit: newAddress.unit ?? null,
          city: newAddress.city,
          state: newAddress.state,
          zip: newAddress.zip,
          country: newAddress.country,
          lat: newAddress.lat ?? null,
          lng: newAddress.lng ?? null,
          verified: newAddress.verified,
          isPrimary: hasPrimary === 0,
          createdByAccountId: c.account.id,
          bedrooms: d.bedrooms ?? null,
          bathrooms: d.bathrooms ?? null,
          sizeSqft: d.sizeSqft ?? null,
          propertyType: d.propertyType ?? null,
          floors: d.floors ?? null,
        },
      });
      propertyId = created.id;
    } else if (propertyId) {
      // Fill in property facts the business doesn't have yet (never overwrites what's there).
      const prop = await tx.property.findUnique({ where: { id: propertyId } });
      if (prop) {
        await tx.property.update({
          where: { id: propertyId },
          data: {
            bedrooms: prop.bedrooms ?? d.bedrooms ?? null,
            bathrooms: prop.bathrooms ?? d.bathrooms ?? null,
            sizeSqft: prop.sizeSqft ?? d.sizeSqft ?? null,
            propertyType: prop.propertyType ?? d.propertyType ?? null,
            floors: prop.floors ?? d.floors ?? null,
          },
        });
      }
    }
    const company = await tx.company.update({ where: { id: c.companyId }, data: { nextRequestNumber: { increment: 1 } } });
    return tx.quoteRequest.create({
      data: {
        companyId: c.companyId,
        number: company.nextRequestNumber - 1,
        customerId: c.customerId,
        propertyId,
        accountId: c.account.id,
        locale: d.locale,
        contactName: d.contactName,
        contactPhone: d.contactPhone,
        contactEmail: d.contactEmail?.toLowerCase() ?? null,
        bedrooms: d.bedrooms ?? null,
        bathrooms: d.bathrooms ?? null,
        sizeSqft: d.sizeSqft ?? null,
        propertyType: d.propertyType ?? null,
        floors: d.floors ?? null,
        propertyNotes: d.propertyNotes ?? null,
        areas: JSON.stringify(areas),
        otherAreas: d.otherAreas ?? null,
        cleaningType: d.cleaningType,
        cleaningTypeOther: d.cleaningType === "OTHER" ? (d.cleaningTypeOther ?? null) : null,
        frequency: d.frequency,
        frequencyCustom: d.frequency === "CUSTOM" ? (d.frequencyCustom ?? null) : null,
        schedulingNotes: d.schedulingNotes ?? null,
        conditionNotes: d.conditionNotes ?? null,
        areaNotes: JSON.stringify(areaNotes),
        specialRequirements: d.specialRequirements ?? null,
        pets: d.pets ?? null,
        attention: d.attention ?? null,
        products: d.products ?? null,
        otherNotes: d.otherNotes ?? null,
        photos: {
          create: photos.saved!.map((s) => ({
            companyId: c.companyId,
            key: s.key,
            area: (CLEANING_AREAS as readonly string[]).includes(String(fd.get(`photoArea_${s.index}`))) ? String(fd.get(`photoArea_${s.index}`)) : null,
            note: String(fd.get(`photoNote_${s.index}`) || "").trim().slice(0, 300) || null,
          })),
        },
      },
    });
  }));

  const meta = await requestMeta();
  await audit(c.companyId, actor(c), "quoteRequest.submitted", { type: "quoteRequest", id: request.id }, { number: request.number, photos: photos.saved!.length }, meta.ip);
  await notifyAdmins(c.companyId, "newRequest", { name: d.contactName, number: request.number }, `/requests/${request.id}`);
  await notifyCustomer(c.companyId, c.customerId, "requestReceived", { number: request.number }, `/portal/quotes/${request.id}`, { email: true });
  // Preliminary estimate / automated follow-ups (if the company enabled them) run after the response.
  after(() => processNewRequest(request.id).catch((e) => console.error("processNewRequest", e)));
  revalidatePortal();
  redirect(`/portal/quotes/${request.id}?submitted=1`);
}

const FINAL_REQUEST = ["ACCEPTED", "REJECTED", "DECLINED"];

/** Customer message in a quote request's conversation (e.g. answering a request for information). */
export async function replyToRequest(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const id = String(fd.get("requestId") || "");
  const r = await db.quoteRequest.findFirst({ where: { id, ...requestScope(c) } });
  if (!r) return { ok: false, message: "common.notFound" };
  if (FINAL_REQUEST.includes(r.status)) return { ok: false, message: "portal.quote.closed" };
  const body = String(fd.get("body") || "").trim();
  // Validate the text BEFORE saving photos, so a refused reply never leaves files on disk.
  if (body.length > 4000) return fail({ body: "validation.tooLong" });
  const limited = tooMany(`qreply:${c.account.id}`, 30, HOUR);
  if (limited) return limited;
  const photos = await savePhotos(c.companyId, fd, 6);
  if ("error" in photos) return fail({ photos: photos.error! });
  if (!body && !photos.saved!.length) return fail({ body: "validation.required" }); // nothing was saved
  const [msg] = await deleteFilesOnError(photos.saved!, db.$transaction([
    db.quoteRequestMessage.create({ data: { companyId: c.companyId, requestId: id, author: "CUSTOMER", authorName: c.account.name, body: body || "📷", lang: messageLang(body) } }),
    ...photos.saved!.map((s) => db.quoteRequestPhoto.create({ data: { companyId: c.companyId, requestId: id, key: s.key } })),
    db.quoteRequest.update({ where: { id }, data: { status: r.status === "INFO_REQUIRED" ? "UNDER_REVIEW" : r.status } }),
  ]));
  translateForReaders("request", (msg as { id: string }).id);
  await notifyAdmins(c.companyId, "requestReply", { name: c.account.name, number: r.number }, `/requests/${id}`);
  revalidatePortal();
  return { ok: true, message: "portal.quote.replySent" };
}

/** Accept or decline the official quote a manager sent. Accepting does NOT book a visit. */
export async function respondToQuote(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const id = String(fd.get("requestId") || "");
  const decision = String(fd.get("decision") || "");
  if (decision !== "ACCEPT" && decision !== "DECLINE") return { ok: false, message: "validation.invalid" };
  const note = String(fd.get("note") || "").trim().slice(0, 1000) || null;
  const r = await db.quoteRequest.findFirst({ where: { id, ...requestScope(c) }, include: { quote: true } });
  const q = r?.quote;
  if (!r || !q || q.status !== "SENT" || !q.sentAt || !q.approvedAt) return { ok: false, message: "portal.quote.notAvailable" };
  if (q.expiresAt < c.today) return { ok: false, message: "portal.quote.expired" };
  const accepted = decision === "ACCEPT";
  const now = new Date();
  await db.$transaction([
    db.quote.update({ where: { id: q.id }, data: { status: accepted ? "APPROVED" : "REJECTED", respondedAt: now, responseNote: note } }),
    db.quoteRequest.update({ where: { id: r.id }, data: { status: accepted ? "ACCEPTED" : "REJECTED" } }),
    // The accepted plan becomes the customer's service relationship. Scheduling the first visit is
    // still up to the business, based on its real availability. An unverified account never changes
    // the CRM customer: its accepted plan stays on the quote until a manager confirms the link.
    ...(accepted && c.verified
      ? [
          db.customer.update({
            where: { id: c.customerId },
            data: { status: "ACTIVE", serviceTypeId: q.serviceTypeId, standardPriceCents: q.totalCents, planQuoteId: q.id, planFrequency: q.frequency, planInterval: q.interval },
          }),
        ]
      : []),
  ]);
  const meta = await requestMeta();
  await audit(c.companyId, actor(c), accepted ? "quote.accepted" : "quote.declined", { type: "quote", id: q.id }, { requestNumber: r.number, totalCents: q.totalCents, userAgent: meta.userAgent, note }, meta.ip);
  await notifyAdmins(c.companyId, accepted ? "quoteAccepted" : "quoteDeclined", { name: c.account.name, number: q.number }, `/quotes/${q.id}`);
  await notifyCustomer(c.companyId, c.customerId, accepted ? "quoteAccepted" : "quoteDeclined", { number: q.number }, `/portal/quotes/${r.id}`);
  revalidatePortal();
  return { ok: true, message: accepted ? "portal.quote.acceptedToast" : "portal.quote.declinedToast" };
}

// ---------------------------------------------------------------------------------------------
// Schedule: reschedule / cancellation REQUESTS (never applied directly)
// ---------------------------------------------------------------------------------------------

export async function requestScheduleChange(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  if (!c.verified) return { ok: false, message: "portal.pending.short" };
  const p = parseForm(
    z.object({ appointmentId: zReq(50), kind: z.enum(["RESCHEDULE", "CANCEL"]), preferredDate: zDateOpt, preferredTime: zTimeOpt, reason: zOpt(1000) }),
    Object.fromEntries(fd),
  );
  if (!p.success) return fail(p.errors);
  const d = p.data;
  if (d.kind === "RESCHEDULE" && !d.preferredDate && !d.reason) return fail({ preferredDate: "portal.schedule.errors.preferred" });
  if (d.preferredDate && d.preferredDate < c.today) return fail({ preferredDate: "validation.pastDate" });
  const appt = await db.appointment.findFirst({ where: { id: d.appointmentId, companyId: c.companyId, customerId: c.customerId, status: "SCHEDULED", date: { gte: c.today } } });
  if (!appt) return { ok: false, message: "common.notFound" };
  if (await db.scheduleRequest.count({ where: { appointmentId: appt.id, status: "PENDING" } })) return { ok: false, message: "portal.schedule.alreadyRequested" };
  const req = await db.scheduleRequest.create({
    data: { companyId: c.companyId, customerId: c.customerId, appointmentId: appt.id, kind: d.kind, preferredDate: d.preferredDate ?? null, preferredTime: d.preferredTime ?? null, reason: d.reason ?? null },
  });
  await audit(c.companyId, actor(c), `schedule.${d.kind === "CANCEL" ? "cancel" : "reschedule"}Requested`, { type: "appointment", id: appt.id }, { requestId: req.id });
  await notifyAdmins(c.companyId, d.kind === "CANCEL" ? "cancelRequest" : "rescheduleRequest", { name: c.account.name, visitDate: appt.date, visitTime: appt.startTime }, `/schedule/${appt.id}`);
  revalidatePortal();
  return { ok: true, message: "portal.schedule.requestSent" };
}

// ---------------------------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------------------------

export async function updateMyProfile(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  // Also stops using the "phone/email taken" answers to probe for other accounts.
  const limited = tooMany(`cprofile:${c.account.id}`, 10, HOUR);
  if (limited) return limited;
  const p = parseForm(z.object({ name: zReq(120), phone: zPhoneReq, email: zEmailOpt, locale: zLocale }), Object.fromEntries(fd));
  if (!p.success) return fail(p.errors);
  const d = p.data;
  const phone = normalizePhone(d.phone);
  if (phone.length < 7 || phone.length > 15) return fail({ phone: "validation.phone" });
  const email = d.email?.toLowerCase() ?? null;
  if (phone !== c.account.phone && (await db.customerAccount.findUnique({ where: { companyId_phone: { companyId: c.companyId, phone } } }))) return fail({ phone: "portal.auth.phoneTaken" });
  if (email && email !== c.account.email && (await db.customerAccount.findFirst({ where: { companyId: c.companyId, email, id: { not: c.account.id } } }))) return fail({ email: "portal.auth.emailTaken" });
  await db.customerAccount.update({ where: { id: c.account.id }, data: { name: d.name, phone, email, locale: d.locale } });
  // An unverified sign-up can't edit the business's customer record yet.
  if (c.verified) await db.customer.update({ where: { id: c.customerId }, data: { name: d.name, phone: d.phone, email, locale: d.locale } });
  await audit(c.companyId, actor(c), "profile.updated", { type: "customer", id: c.customerId }, { fields: ["name", "phone", "email", "locale"] });
  await notifyCustomer(c.companyId, c.customerId, "profileUpdated", {}, "/portal/profile");
  revalidatePortal();
  return { ok: true, message: "portal.profile.saved" };
}

export async function updateMyPhoto(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const limited = tooMany(`cphoto:${c.account.id}`, 10, HOUR);
  if (limited) return limited;
  if (fd.get("remove") === "true") {
    await deleteFile(c.account.photoKey);
    await db.customerAccount.update({ where: { id: c.account.id }, data: { photoKey: null } });
    revalidatePortal();
    return { ok: true, message: "portal.profile.photoRemoved" };
  }
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return fail({ photo: "validation.required" });
  const saved = await savePhoto(c.companyId, file);
  if ("error" in saved) return fail({ photo: saved.error });
  await deleteFile(c.account.photoKey);
  await db.customerAccount.update({ where: { id: c.account.id }, data: { photoKey: saved.key } });
  revalidatePortal();
  return { ok: true, message: "portal.profile.photoSaved" };
}

export async function savePreferences(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  if (!c.verified) return { ok: false, message: "portal.pending.short" };
  const freq = String(fd.get("preferredFrequency") || "");
  const services = fd.getAll("preferredServices").map(String).filter((s) => (CLEANING_TYPES as readonly string[]).includes(s) || (CLEANING_AREAS as readonly string[]).includes(s));
  const text = String(fd.get("servicePreferences") || "").trim();
  if (text.length > 2000) return fail({ servicePreferences: "validation.tooLong" });
  await db.customer.update({
    where: { id: c.customerId },
    data: {
      preferredFrequency: (REQUEST_FREQUENCIES as readonly string[]).includes(freq) ? freq : null,
      preferredServices: JSON.stringify([...new Set(services)]),
      servicePreferences: text || null,
    },
  });
  await audit(c.companyId, actor(c), "preferences.updated", { type: "customer", id: c.customerId });
  revalidatePortal();
  return { ok: true, message: "portal.profile.saved" };
}

export async function changeMyPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  if (rateLimited(`cpw:${c.account.id}`, 10, 15 * 60_000)) return { ok: false, message: "auth.tooManyAttempts" };
  const p = parseForm(
    z.object({ current: zReq(200), next: z.string().min(8, "validation.passwordLength").max(200), confirm: z.string() }).refine((d) => d.next === d.confirm, { path: ["confirm"], message: "validation.passwordMatch" }),
    Object.fromEntries(fd),
  );
  if (!p.success) return fail(p.errors);
  if (!(await verifyPassword(p.data.current, c.account.passwordHash))) return fail({ current: "auth.wrongPassword" });
  await db.customerAccount.update({ where: { id: c.account.id }, data: { passwordHash: await hashPassword(p.data.next) } });
  // Sign out every other device (a stolen session ends here), and keep this one signed in.
  await db.customerSession.deleteMany({ where: { accountId: c.account.id } });
  await createCustomerSession(c.account.id, c.company.slug);
  await audit(c.companyId, actor(c), "profile.passwordChanged", { type: "customer", id: c.customerId });
  return { ok: true, message: "settings.passwordChanged" };
}

// ---------------------------------------------------------------------------------------------
// Addresses (properties). Changing an address never silently changes scheduled visits.
// ---------------------------------------------------------------------------------------------

const propertySchema = z.object({
  label: zOpt(60),
  bedrooms: zIntOpt(0, 50),
  bathrooms: zFloatOpt(0, 50),
  sizeSqft: zIntOpt(0, 100000),
  propertyType: z.preprocess((v) => (v === "" ? undefined : v), z.enum(PROPERTY_TYPES).optional()),
  floors: zIntOpt(1, 20),
});

const sameAddress = (a: { street: string; unit: string | null; city: string; state: string; zip: string; country: string }, b: typeof a) =>
  (["street", "unit", "city", "state", "zip", "country"] as const).every((k) => (a[k] ?? "").trim().toLowerCase() === (b[k] ?? "").trim().toLowerCase());

export async function saveMyProperty(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const limited = tooMany(`cprop:${c.account.id}`, 20, HOUR);
  if (limited) return limited;
  const id = String(fd.get("id") || "");
  const a = parseForm(addressSchema, formToObject(fd, "a_"), "a_");
  const f = parseForm(propertySchema, Object.fromEntries(fd));
  if (!a.success || !f.success) return fail({ ...(a.success ? {} : a.errors), ...(f.success ? {} : f.errors) });
  const addr = { street: a.data.street, unit: a.data.unit ?? null, city: a.data.city, state: a.data.state, zip: a.data.zip, country: a.data.country };
  const geo = { lat: a.data.lat ?? null, lng: a.data.lng ?? null, verified: a.data.verified };
  const facts = { label: f.data.label ?? null, bedrooms: f.data.bedrooms ?? null, bathrooms: f.data.bathrooms ?? null, sizeSqft: f.data.sizeSqft ?? null, propertyType: f.data.propertyType ?? null, floors: f.data.floors ?? null };
  const makePrimary = fd.get("makePrimary") === "true";

  if (!id) {
    const hasPrimary = await db.property.count({ where: { ...propertyScope(c), isPrimary: true } });
    const prop = await db.property.create({ data: { companyId: c.companyId, customerId: c.customerId, ...addr, ...geo, ...facts, isPrimary: hasPrimary === 0, createdByAccountId: c.account.id } });
    await audit(c.companyId, actor(c), "address.added", { type: "property", id: prop.id }, { address: formatAddress(prop) });
    if (makePrimary && hasPrimary > 0) await switchPrimary(c, prop.id);
    else await notifyAdmins(c.companyId, "addressAdded", { name: c.account.name }, `/customers/${c.customerId}`);
    revalidatePortal();
    return { ok: true, message: "portal.profile.addressSaved" };
  }

  const old = await db.property.findFirst({ where: { id, ...propertyScope(c) }, include: { homeAccess: true } });
  if (!old) return { ok: false, message: "common.notFound" };
  if (sameAddress(old, addr)) {
    await db.property.update({ where: { id }, data: facts });
    if (makePrimary && !old.isPrimary) await switchPrimary(c, id);
    revalidatePortal();
    return { ok: true, message: "portal.profile.addressSaved" };
  }

  // Address changed: keep the old property (scheduled visits still point to it) and create the new
  // one, then flag upcoming visits so a manager decides whether they move to the new address.
  const result = await db.$transaction(async (tx) => {
    const next = await tx.property.create({
      data: {
        companyId: c.companyId,
        customerId: c.customerId,
        ...addr,
        ...geo,
        ...facts,
        petsNotes: old.petsNotes,
        accessInstructions: old.accessInstructions,
        isPrimary: old.isPrimary,
        createdByAccountId: old.createdByAccountId ?? c.account.id,
      },
    });
    if (old.homeAccess) await tx.homeAccess.create({ data: { companyId: c.companyId, propertyId: next.id, data: old.homeAccess.data, updatedByType: old.homeAccess.updatedByType, updatedByName: old.homeAccess.updatedByName } });
    await tx.property.update({ where: { id: old.id }, data: { archived: true, isPrimary: false } });
    const flagged = await tx.appointment.updateMany({ where: { propertyId: old.id, date: { gte: c.today }, status: "SCHEDULED" }, data: { addressReview: true } });
    const change = await tx.addressChange.create({
      data: { companyId: c.companyId, customerId: c.customerId, fromPropertyId: old.id, toPropertyId: next.id, oldAddress: formatAddress(old), newAddress: formatAddress(next), flaggedCount: flagged.count, status: flagged.count ? "PENDING" : "APPLIED" },
    });
    // Quote requests still open move to the new address (they're not visits).
    await tx.quoteRequest.updateMany({ where: { propertyId: old.id, status: { notIn: ["ACCEPTED", "REJECTED", "DECLINED"] } }, data: { propertyId: next.id } });
    return { change, flagged: flagged.count };
  });
  await audit(c.companyId, actor(c), "address.changed", { type: "customer", id: c.customerId }, { changeId: result.change.id, from: result.change.oldAddress, to: result.change.newAddress, flaggedVisits: result.flagged });
  await notifyAdmins(c.companyId, "addressChanged", { name: c.account.name, count: result.flagged }, `/customers/${c.customerId}`);
  await notifyCustomer(c.companyId, c.customerId, "addressChanged", { count: result.flagged }, "/portal/profile");
  revalidatePortal();
  return { ok: true, message: result.flagged ? "portal.profile.addressChangedReview" : "portal.profile.addressSaved" };
}

/** Makes another saved address the primary one — treated as a change of primary address. */
async function switchPrimary(c: CustomerCtx, propertyId: string) {
  const current = await db.property.findFirst({ where: { ...propertyScope(c), isPrimary: true } });
  const target = await db.property.findFirst({ where: { id: propertyId, ...propertyScope(c) } });
  if (!target || current?.id === target.id) return;
  await db.$transaction([
    // Within the account's own scope: an unverified account never touches the business's properties.
    db.property.updateMany({ where: { ...propertyScope(c), isPrimary: true }, data: { isPrimary: false } }),
    db.property.update({ where: { id: target.id }, data: { isPrimary: true } }),
    db.addressChange.create({
      data: { companyId: c.companyId, customerId: c.customerId, fromPropertyId: current?.id ?? null, toPropertyId: target.id, oldAddress: current ? formatAddress(current) : "—", newAddress: formatAddress(target), flaggedCount: 0, status: "PENDING" },
    }),
  ]);
  await audit(c.companyId, actor(c), "address.primaryChanged", { type: "customer", id: c.customerId }, { to: formatAddress(target) });
  await notifyAdmins(c.companyId, "addressChanged", { name: c.account.name, count: 0 }, `/customers/${c.customerId}`);
}

export async function setPrimaryProperty(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const limited = tooMany(`cprop:${c.account.id}`, 20, HOUR);
  if (limited) return limited;
  await switchPrimary(c, String(fd.get("id") || ""));
  revalidatePortal();
  return { ok: true, message: "portal.profile.addressSaved" };
}

export async function removeMyProperty(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const prop = await db.property.findFirst({ where: { id: String(fd.get("id") || ""), ...propertyScope(c) } });
  if (!prop) return { ok: false, message: "common.notFound" };
  if (prop.isPrimary) return { ok: false, message: "portal.profile.cannotRemovePrimary" };
  if (await db.appointment.count({ where: { propertyId: prop.id, date: { gte: c.today }, status: { in: ["SCHEDULED", "IN_PROGRESS"] } } })) return { ok: false, message: "portal.profile.hasVisits" };
  await db.property.update({ where: { id: prop.id }, data: { archived: true } });
  await audit(c.companyId, actor(c), "address.removed", { type: "property", id: prop.id }, { address: formatAddress(prop) });
  revalidatePortal();
  return { ok: true, message: "portal.profile.addressRemoved" };
}

// ---------------------------------------------------------------------------------------------
// Home Access & Special Instructions (encrypted; content never goes into notifications or logs)
// ---------------------------------------------------------------------------------------------

export async function saveMyHomeAccess(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  const limited = tooMany(`cprop:${c.account.id}`, 20, HOUR);
  if (limited) return limited;
  const prop = await db.property.findFirst({ where: { id: String(fd.get("propertyId") || ""), ...propertyScope(c) }, select: { id: true } });
  if (!prop) return { ok: false, message: "common.notFound" };
  const raw = Object.fromEntries(fd) as Record<string, string>;
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v.length > 1000) return fail({ [k]: "validation.tooLong" });
  const data = cleanHomeAccess(raw);
  const before = await readHomeAccess(prop.id);
  await writeHomeAccess(c.companyId, prop.id, data, { type: "CUSTOMER", name: c.account.name });
  const changed = Object.keys({ ...data, ...(before ?? {}) }).filter((k) => !k.startsWith("_") && (data as Record<string, string | undefined>)[k] !== (before as Record<string, unknown> | null)?.[k]);
  await audit(c.companyId, actor(c), "homeAccess.updated", { type: "property", id: prop.id }, { fields: changed });
  if (changed.length) await notifyAdmins(c.companyId, "homeAccessUpdated", { name: c.account.name }, `/customers/${c.customerId}`);
  revalidatePortal();
  return { ok: true, message: "portal.access.saved" };
}

// ---------------------------------------------------------------------------------------------
// Payments: "I've sent this payment" (manual methods). A manager must confirm it.
// ---------------------------------------------------------------------------------------------

export async function submitPayment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const c = await customerOrThrow();
  if (!c.verified) return { ok: false, message: "portal.pending.short" };
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const p = parseForm(z.object({ invoiceId: zReq(50), methodId: zReq(50), amountCents: zMoneyReq, sentOn: zDate, reference: zOpt(120), note: zOpt(500) }), { ...raw, amountCents: raw.amount });
  if (!p.success) return fail({ ...p.errors, ...(p.errors.amountCents ? { amount: p.errors.amountCents } : {}) });
  const d = p.data;
  const inv = await db.invoice.findFirst({ where: { id: d.invoiceId, companyId: c.companyId, customerId: c.customerId, status: "SENT" } });
  if (!inv) return { ok: false, message: "common.notFound" };
  const method = await db.companyPaymentMethod.findFirst({ where: { id: d.methodId, companyId: c.companyId, enabled: true, kind: { in: ["ZELLE", "OTHER"] } } });
  if (!method) return fail({ methodId: "validation.required" });
  const pending = await db.paymentSubmission.aggregate({ where: { invoiceId: inv.id, status: "PENDING" }, _sum: { amountCents: true } });
  const balance = inv.totalCents - inv.paidCents - (pending._sum.amountCents ?? 0);
  if (d.amountCents <= 0) return fail({ amount: "validation.positive" });
  if (d.amountCents > balance) return fail({ amount: "invoices.overpayment" });
  if (d.sentOn > c.today) return fail({ sentOn: "portal.payments.errors.future" });
  const sub = await db.paymentSubmission.create({
    data: {
      companyId: c.companyId,
      invoiceId: inv.id,
      customerId: c.customerId,
      methodKind: method.kind,
      methodLabel: method.kind === "OTHER" ? (method.label ?? "—") : method.kind,
      amountCents: d.amountCents,
      sentOn: d.sentOn,
      reference: d.reference ?? null,
      note: d.note ?? null,
    },
  });
  await audit(c.companyId, actor(c), "payment.submitted", { type: "invoice", id: inv.id }, { submissionId: sub.id, amountCents: d.amountCents, method: sub.methodLabel });
  await notifyAdmins(c.companyId, "paymentSubmitted", { name: c.account.name, amountCents: d.amountCents, number: inv.number }, `/invoices/${inv.id}`);
  revalidatePortal();
  return { ok: true, message: "portal.payments.submitted" };
}
