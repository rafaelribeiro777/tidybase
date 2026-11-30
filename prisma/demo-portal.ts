// Demo data for the customer portal (Phase 3). Called from seed.ts for the isDemo company only.
// Everything here is sample data: no real bookings, payments or people.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { addDays } from "../src/lib/dates";
import { encryptText } from "../src/lib/crypto";
import { computeEstimate, parseQuotePricing } from "../src/features/sales/quote-pricing";

type Ctx = {
  db: PrismaClient;
  cid: string;
  today: string;
  customers: { id: string; name: string; phone: string | null; properties: { id: string }[] }[];
  cleaners: { id: string }[];
  services: { standard: { id: string }; deep: { id: string }; move: { id: string } };
  supervisorUserName: string;
};

const digits = (s: string) => s.replace(/\D/g, "");
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

export async function seedPortalDemo({ db, cid, today, customers, cleaners, services, supervisorUserName }: Ctx) {
  const randomHash = () => bcrypt.hash(crypto.randomBytes(18).toString("hex"), 10);
  const rules = {
    serviceMap: { STANDARD: services.standard.id, DEEP: services.deep.id, MOVE_IN: services.move.id, MOVE_OUT: services.move.id, OTHER: services.standard.id },
    typeSurchargePct: {},
    areaCents: { STAIRS: 1500, LAUNDRY: 1500, OFFICE: 1000 },
    perExtraFloorCents: 2000,
    petCents: 1500,
    conditionPct: { LIGHT: 0, NORMAL: 0, HEAVY: 15, VERY_HEAVY: 30 },
    maxDiscountPct: 20,
    maxSurchargePct: 30,
    roundToCents: 500,
  };
  const company = await db.company.update({
    where: { id: cid },
    data: {
      aiQuoting: true,
      aiAutoEstimate: true,
      aiReviewFirst: true,
      aiFollowUps: true,
      quotePricing: JSON.stringify(rules),
      frequencyDiscounts: JSON.stringify({ WEEKLY: 15, BIWEEKLY: 10, TRIWEEKLY: 7, MONTHLY: 5 }),
      quoteTerms:
        "Prices are per visit and include our team, equipment and standard products.\nPlease give us 48 hours' notice to reschedule or cancel a visit.\nPayment is due within 7 days of each cleaning.",
    },
  });

  await db.companyPaymentMethod.createMany({
    data: [
      { companyId: cid, kind: "ZELLE", enabled: true, sortOrder: 0, instructions: "Send to (305) 555-0142 — Sparkle & Shine Home Cleaning. Please add your invoice number in the memo." },
      { companyId: cid, kind: "CARD", enabled: true, sortOrder: 1, instructions: null },
      { companyId: cid, kind: "APPLE_PAY", enabled: false, sortOrder: 2 },
      { companyId: cid, kind: "IN_APP", enabled: false, sortOrder: 3 },
      { companyId: cid, kind: "OTHER", label: "Check", enabled: true, sortOrder: 4, instructions: "Payable to Sparkle & Shine Home Cleaning. You can leave it on the kitchen counter for the team." },
    ],
  });

  const [emily, sofia, , , , rebecca] = customers;
  const maria = cleaners[0];

  // Emily Carter — a long-time customer with a verified portal account (sign in with the demo button).
  const emilyAccount = await db.customerAccount.create({
    data: { companyId: cid, customerId: emily.id, name: emily.name, phone: digits(emily.phone ?? ""), email: "emily@example.com", passwordHash: await randomHash(), locale: "en", verified: true, lastLoginAt: ago(60 * 24) },
  });
  await db.customer.update({ where: { id: emily.id }, data: { supervisorId: maria.id, preferredFrequency: "WEEKLY", preferredServices: JSON.stringify(["STANDARD"]), servicePreferences: "Eco-friendly products, please." } });
  await db.property.update({ where: { id: emily.properties[0].id }, data: { isPrimary: true, propertyType: "CONDO", floors: 1 } });

  // Household instructions are stored encrypted (like the app does).
  const access = async (propertyId: string, data: Record<string, string>, by: "CUSTOMER" | "USER" = "CUSTOMER") =>
    db.homeAccess.create({ data: { companyId: cid, propertyId, data: encryptText(JSON.stringify(data)), updatedByType: by, updatedByName: by === "USER" ? "Ana Rivera" : null } });
  await access(emily.properties[0].id, {
    entry: "Check in at the building's front desk, then take the east elevator to the 4th floor (unit 4B).",
    keys: "The front desk keeps a key for unit 4B — ask for Carlos.",
    parking: "Visitor parking on level P2 (tell the valet you're with the cleaners).",
    pets: "Milo the cat is friendly — please keep the balcony door closed.",
    products: "Eco products under the kitchen sink.",
  });
  await access(
    rebecca.properties[0].id,
    {
      entry: "Use the side gate, then the back door.",
      gateCode: "7781",
      alarm: "Panel inside the back door: enter 2580 and press OFF. Re-arm when leaving (2580 + AWAY).",
      pets: "Two dogs — please keep the back gate closed at all times.",
      attention: "Glass shower doors and the kitchen island.",
    },
    "USER",
  );

  // Sofía Hernández signed up in the portal with her phone number → linked to her customer record,
  // waiting for a manager to confirm it's really her.
  await db.customerAccount.create({
    data: { companyId: cid, customerId: sofia.id, name: sofia.name, phone: digits(sofia.phone ?? ""), email: null, passwordHash: await randomHash(), locale: "es", verified: false, createdAt: ago(90) },
  });

  // ---- Quote requests ----
  const [serviceRows, addOns] = await Promise.all([db.serviceType.findMany({ where: { companyId: cid } }), db.addOn.findMany({ where: { companyId: cid } })]);
  const parsedRules = parseQuotePricing(JSON.stringify(rules));
  const discounts = { WEEKLY: 15, BIWEEKLY: 10, TRIWEEKLY: 7, MONTHLY: 5 };
  let reqNumber = 1001;
  let quoteNumber = company.nextQuoteNumber;

  // 1) Emily: deep clean before the holidays → official quote approved and sent, waiting for her answer.
  const emilyInput = { cleaningType: "DEEP", frequency: "ONE_TIME", bedrooms: 2, bathrooms: 2, sizeSqft: 1250, floors: 1, areas: ["KITCHEN", "LIVING", "BEDROOMS", "BATHROOMS"], hasPets: true };
  const oven = addOns.find((a) => a.name === "Inside the oven")!;
  const emilyEst = computeEstimate(emilyInput, parsedRules, serviceRows, discounts, { conditionLevel: "NORMAL", addOns: [oven] });
  const emilyReq = await db.quoteRequest.create({
    data: {
      companyId: cid,
      number: reqNumber++,
      customerId: emily.id,
      propertyId: emily.properties[0].id,
      accountId: emilyAccount.id,
      status: "SENT",
      locale: "en",
      contactName: emily.name,
      contactPhone: emily.phone ?? "",
      contactEmail: "emily@example.com",
      bedrooms: 2,
      bathrooms: 2,
      sizeSqft: 1250,
      propertyType: "CONDO",
      floors: 1,
      areas: JSON.stringify(emilyInput.areas),
      cleaningType: "DEEP",
      frequency: "ONE_TIME",
      schedulingNotes: "Any weekday before December 20th.",
      conditionNotes: "Generally tidy, but the oven and the shower glass need extra work.",
      areaNotes: JSON.stringify({ KITCHEN: "Please clean inside the oven.", BATHROOMS: "Shower glass has hard-water stains." }),
      specialRequirements: "Family arrives for the holidays — we'd love it spotless.",
      pets: "Milo the cat",
      createdAt: ago(60 * 26),
      reviewedAt: ago(60 * 24),
    },
  });
  await db.quoteEstimate.create({
    data: {
      companyId: cid,
      requestId: emilyReq.id,
      source: "RULES",
      status: "DRAFT",
      serviceTypeId: emilyEst.serviceTypeId,
      items: JSON.stringify(emilyEst.items),
      subtotalCents: emilyEst.subtotalCents,
      discountCents: emilyEst.discountCents,
      totalCents: emilyEst.totalCents,
      durationMin: emilyEst.durationMin,
      conditionLevel: "NORMAL",
      addOnIds: JSON.stringify([oven.id]),
      createdAt: ago(60 * 25),
    },
  });
  const deepRow = serviceRows.find((s) => s.id === services.deep.id)!;
  const quoteItems = emilyEst.items.map((i, k) => ({
    kind: i.kind,
    description: i.kind === "SERVICE" ? deepRow.name : i.kind === "ADDON" ? (i.label ?? "Add-on") : i.key === "estimate.item.pets" ? "Pet hair care" : "Extra",
    quantity: 1,
    unitPriceCents: i.cents,
    sortOrder: k,
  }));
  const quoteTotal = quoteItems.reduce((s, i) => s + i.unitPriceCents, 0);
  const emilyQuote = await db.quote.create({
    data: {
      companyId: cid,
      number: quoteNumber++,
      customerId: emily.id,
      propertyId: emily.properties[0].id,
      serviceTypeId: services.deep.id,
      frequency: "ONE_TIME",
      bedrooms: 2,
      bathrooms: 2,
      sizeSqft: 1250,
      durationMin: emilyEst.durationMin,
      specialRequirements: "Deep cleaning before the holidays. Inside the oven; hard-water stains on the shower glass.",
      notes: "Happy to schedule any weekday before December 20th.",
      terms: company.quoteTerms,
      subtotalCents: quoteTotal,
      discountCents: 0,
      totalCents: quoteTotal,
      status: "SENT",
      issueDate: addDays(today, -1),
      expiresAt: addDays(today, 29),
      quoteRequestId: emilyReq.id,
      approvedAt: ago(60 * 20),
      approvedByName: "Ana Rivera",
      sentAt: ago(60 * 20),
      items: { create: quoteItems },
    },
  });

  // 2) Hannah Lewis: new portal customer, NEW request with an automatic (price-rules) estimate.
  const hannah = await db.customer.create({
    data: {
      companyId: cid,
      name: "Hannah Lewis",
      phone: "(305) 555-0199",
      email: "hannah@example.com",
      locale: "en",
      status: "LEAD",
      createdAt: ago(45),
      properties: { create: { companyId: cid, street: "88 SW 7th St", unit: "1203", city: "Miami", state: "FL", zip: "33130", bedrooms: 2, bathrooms: 2, sizeSqft: 1100, propertyType: "APARTMENT", floors: 1, isPrimary: true } },
    },
    include: { properties: true },
  });
  const hannahAccount = await db.customerAccount.create({
    data: { companyId: cid, customerId: hannah.id, name: hannah.name, phone: "3055550199", email: "hannah@example.com", passwordHash: await randomHash(), locale: "en", verified: true, createdAt: ago(45) },
  });
  await db.property.update({ where: { id: hannah.properties[0].id }, data: { createdByAccountId: hannahAccount.id } });
  const hannahInput = { cleaningType: "STANDARD", frequency: "BIWEEKLY", bedrooms: 2, bathrooms: 2, sizeSqft: 1100, floors: 1, areas: ["KITCHEN", "LIVING", "BEDROOMS", "BATHROOMS", "LAUNDRY"], hasPets: true };
  const hannahEst = computeEstimate(hannahInput, parsedRules, serviceRows, discounts, { conditionLevel: "NORMAL" });
  const hannahReq = await db.quoteRequest.create({
    data: {
      companyId: cid,
      number: reqNumber++,
      customerId: hannah.id,
      propertyId: hannah.properties[0].id,
      accountId: hannahAccount.id,
      status: "NEW",
      locale: "en",
      contactName: hannah.name,
      contactPhone: hannah.phone!,
      contactEmail: "hannah@example.com",
      bedrooms: 2,
      bathrooms: 2,
      sizeSqft: 1100,
      propertyType: "APARTMENT",
      floors: 1,
      areas: JSON.stringify(hannahInput.areas),
      cleaningType: "STANDARD",
      frequency: "BIWEEKLY",
      schedulingNotes: "Tuesday or Thursday mornings work best.",
      conditionNotes: "Lived-in, nothing unusual.",
      pets: "A small dog (Biscuit), very calm.",
      products: "Fragrance-free if possible.",
      createdAt: ago(40),
    },
  });
  await db.quoteEstimate.create({
    data: {
      companyId: cid,
      requestId: hannahReq.id,
      source: "RULES",
      status: "DRAFT",
      serviceTypeId: hannahEst.serviceTypeId,
      items: JSON.stringify(hannahEst.items),
      subtotalCents: hannahEst.subtotalCents,
      discountCents: hannahEst.discountCents,
      totalCents: hannahEst.totalCents,
      durationMin: hannahEst.durationMin,
      conditionLevel: "NORMAL",
      createdAt: ago(39),
    },
  });
  await db.quoteRequestMessage.createMany({
    data: [
      { companyId: cid, requestId: hannahReq.id, author: "SYSTEM", body: "Thanks for your request! Sparkle & Shine Home Cleaning received it and is preparing an initial estimate. You'll get your official quote after our team reviews it.", createdAt: ago(39) },
      { companyId: cid, requestId: hannahReq.id, author: "SYSTEM", body: "To make your estimate as accurate as possible, could you tell us:\n• Could you add a few photos of the main areas (kitchen, bathrooms)?", createdAt: ago(39) },
    ],
  });

  // 3) Mariana Pereira (Portuguese): move-out clean, the office asked for more information.
  const mariana = await db.customer.create({
    data: {
      companyId: cid,
      name: "Mariana Pereira",
      phone: "(305) 555-0177",
      email: "mariana@example.com",
      locale: "pt",
      status: "LEAD",
      createdAt: ago(60 * 30),
      properties: { create: { companyId: cid, street: "1435 Brickell Ave", unit: "2710", city: "Miami", state: "FL", zip: "33131", bedrooms: 3, bathrooms: 2, propertyType: "APARTMENT", floors: 1, isPrimary: true } },
    },
    include: { properties: true },
  });
  const marianaAccount = await db.customerAccount.create({
    data: { companyId: cid, customerId: mariana.id, name: mariana.name, phone: "3055550177", email: "mariana@example.com", passwordHash: await randomHash(), locale: "pt", verified: true, createdAt: ago(60 * 30) },
  });
  await db.property.update({ where: { id: mariana.properties[0].id }, data: { createdByAccountId: marianaAccount.id } });
  const marianaReq = await db.quoteRequest.create({
    data: {
      companyId: cid,
      number: reqNumber++,
      customerId: mariana.id,
      propertyId: mariana.properties[0].id,
      accountId: marianaAccount.id,
      status: "INFO_REQUIRED",
      locale: "pt",
      contactName: mariana.name,
      contactPhone: mariana.phone!,
      contactEmail: "mariana@example.com",
      bedrooms: 3,
      bathrooms: 2,
      propertyType: "APARTMENT",
      floors: 1,
      areas: JSON.stringify(["KITCHEN", "LIVING", "BEDROOMS", "BATHROOMS", "OTHER"]),
      otherAreas: "Varanda",
      cleaningType: "MOVE_OUT",
      frequency: "ONE_TIME",
      schedulingNotes: "Precisa ser antes do dia 30 — a entrega das chaves é dia 1º.",
      conditionNotes: "Apartamento vazio, mas a cozinha tem bastante gordura acumulada.",
      specialRequirements: "Limpar dentro dos armários e da geladeira.",
      createdAt: ago(60 * 29),
      reviewedAt: ago(60 * 5),
    },
  });
  await db.quoteRequestMessage.create({
    data: { companyId: cid, requestId: marianaReq.id, author: "STAFF", authorName: "Ana", body: "Olá Mariana! Para preparar um orçamento justo, você pode enviar fotos da cozinha e dos banheiros? E qual é o tamanho aproximado do apartamento?", createdAt: ago(60 * 5) },
  });
  await db.company.update({ where: { id: cid }, data: { nextRequestNumber: reqNumber, nextQuoteNumber: quoteNumber } });

  // ---- Emily ↔ her supervisor (Maria). Emily wrote first. ----
  const conv = await db.customerConversation.create({ data: { companyId: cid, customerId: emily.id, supervisorId: maria.id, lastMessageAt: ago(30), createdAt: ago(60 * 3) } });
  await db.customerMessage.createMany({
    data: [
      { companyId: cid, conversationId: conv.id, sender: "CUSTOMER", body: "Hi Maria! Could the team also water the plants by the living room window this week?", createdAt: ago(60 * 3), readByStaffAt: ago(60 * 2) },
      { companyId: cid, conversationId: conv.id, sender: "SUPERVISOR", senderName: supervisorUserName.split(" ")[0], body: "Hi Emily! Of course — we'll take care of the plants on our next visit. 🌿", createdAt: ago(60 * 2) },
      { companyId: cid, conversationId: conv.id, sender: "CUSTOMER", body: "Thank you so much!", createdAt: ago(30) },
    ],
  });

  // ---- Emily asked to move her next cleaning (waiting for the office). ----
  const next = await db.appointment.findFirst({ where: { companyId: cid, customerId: emily.id, status: "SCHEDULED", date: { gt: addDays(today, 1) } }, orderBy: { date: "asc" } });
  if (next) {
    await db.scheduleRequest.create({
      data: { companyId: cid, customerId: emily.id, appointmentId: next.id, kind: "RESCHEDULE", preferredDate: addDays(next.date, 1), preferredTime: "10:00", reason: "I'll be traveling that morning — could you come the next day instead?", createdAt: ago(80) },
    });
  }

  // ---- Emily reported a Zelle payment on her open invoice (the office must confirm it). ----
  let open = await db.invoice.findFirst({ where: { companyId: cid, customerId: emily.id, status: "SENT" }, orderBy: { number: "desc" } });
  if (!open) {
    const last = await db.invoice.findFirst({ where: { companyId: cid, customerId: emily.id, status: "PAID" }, orderBy: { number: "desc" } });
    if (last) {
      await db.payment.deleteMany({ where: { invoiceId: last.id } });
      open = await db.invoice.update({ where: { id: last.id }, data: { status: "SENT", paidCents: 0, paidAt: null, dueDate: addDays(today, 5) } });
    }
  }
  const zelle = await db.companyPaymentMethod.findFirst({ where: { companyId: cid, kind: "ZELLE" } });
  if (open && zelle) {
    await db.paymentSubmission.create({
      data: { companyId: cid, invoiceId: open.id, customerId: emily.id, methodKind: "ZELLE", methodLabel: "ZELLE", amountCents: open.totalCents - open.paidCents, sentOn: today, reference: "ZL-48213", createdAt: ago(20) },
    });
  }

  // ---- Notifications ----
  await db.notification.createMany({
    data: [
      { companyId: cid, audience: "ADMIN", kind: "accountLinkPending", params: JSON.stringify({ name: sofia.name }), link: `/customers/${sofia.id}`, createdAt: ago(90) },
      { companyId: cid, audience: "ADMIN", kind: "newRequest", params: JSON.stringify({ name: hannah.name, number: hannahReq.number }), link: `/requests/${hannahReq.id}`, createdAt: ago(40) },
      { companyId: cid, audience: "ADMIN", kind: "estimateReady", params: JSON.stringify({ number: hannahReq.number }), link: `/requests/${hannahReq.id}`, createdAt: ago(39) },
      { companyId: cid, audience: "ADMIN", kind: "customerMessage", params: JSON.stringify({ name: emily.name, supervisor: "Maria" }), link: `/messages/customers/${conv.id}`, createdAt: ago(30) },
      ...(next ? [{ companyId: cid, audience: "ADMIN", kind: "rescheduleRequest", params: JSON.stringify({ name: emily.name, visitDate: next.date, visitTime: next.startTime }), link: `/schedule/${next.id}`, createdAt: ago(80) }] : []),
      ...(open ? [{ companyId: cid, audience: "ADMIN", kind: "paymentSubmitted", params: JSON.stringify({ name: emily.name, amountCents: open.totalCents - open.paidCents, number: open.number }), link: `/invoices/${open.id}`, createdAt: ago(20) }] : []),
      { companyId: cid, audience: "CUSTOMER", customerId: emily.id, kind: "quoteReady", params: JSON.stringify({ number: emilyQuote.number, totalCents: emilyQuote.totalCents, expiresDate: emilyQuote.expiresAt }), link: `/portal/quotes/${emilyReq.id}`, createdAt: ago(60 * 20) },
      { companyId: cid, audience: "CUSTOMER", customerId: emily.id, kind: "supervisorReplied", params: JSON.stringify({ name: "Maria" }), link: "/portal/messages", createdAt: ago(60 * 2), readAt: ago(60) },
      { companyId: cid, audience: "CUSTOMER", customerId: hannah.id, kind: "requestReceived", params: JSON.stringify({ number: hannahReq.number }), link: `/portal/quotes/${hannahReq.id}`, createdAt: ago(40) },
      { companyId: cid, audience: "CUSTOMER", customerId: mariana.id, kind: "infoRequired", params: JSON.stringify({ number: marianaReq.number }), link: `/portal/quotes/${marianaReq.id}`, createdAt: ago(60 * 5) },
    ],
  });
  return { emilyAccountId: emilyAccount.id };
}
