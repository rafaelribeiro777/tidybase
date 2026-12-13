/**
 * Demo workspace seed.
 *
 * Creates (or recreates) ONE separate company flagged isDemo=true with realistic sample data.
 * It never touches other companies, so real customer records are never mixed with demo data.
 * Sign in to it with the "Explore the demo workspace" button on the login page.
 *
 * Supply prices created here are marked source="DEMO" and shown in the UI as
 * "Demo price — not a real price". They are illustrative only.
 */
import crypto from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, todayIn, weekday } from "../src/lib/dates";
import { generateSeries } from "../src/features/scheduling/recurrence";
import { demoCoords } from "./demo-geo";
import { seedPortalDemo } from "./demo-portal";
import { seedTrainingDemo } from "./demo-training";

const db = new PrismaClient();
const TZ = "America/New_York";
const today = todayIn(TZ);
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_ENABLED !== "true") throw new Error("The demo workspace is disabled on live sites.");
  const old = await db.company.findMany({ where: { isDemo: true } });
  for (const c of old) await db.company.delete({ where: { id: c.id } });

  const company = await db.company.create({
    data: {
      name: "Sparkle & Shine Home Cleaning",
      slug: "demo",
      isDemo: true,
      onboarded: true,
      email: "hello@sparkle-demo.test",
      phone: "(305) 555-0142",
      website: "sparkle-demo.test",
      street: "1200 Brickell Ave",
      unit: "Suite 300",
      city: "Miami",
      state: "FL",
      zip: "33131",
      currency: "USD",
      timezone: TZ,
      defaultLocale: "en",
      taxRatePct: 0,
      paymentTerms: 7,
      paymentInstructions: "Zelle: (305) 555-0142 · Checks payable to Sparkle & Shine Home Cleaning",
      workingHours: JSON.stringify({ mon: ["08:00", "18:00"], tue: ["08:00", "18:00"], wed: ["08:00", "18:00"], thu: ["08:00", "18:00"], fri: ["08:00", "18:00"], sat: ["09:00", "14:00"] }),
      frequencyDiscounts: JSON.stringify({ WEEKLY: 15, BIWEEKLY: 10, MONTHLY: 5 }),
    },
  });
  const cid = company.id;

  // Random password: the demo is entered through the login page's demo button, not with a typed password.
  await db.user.create({
    data: { companyId: cid, name: "Ana Rivera", email: "owner@sparkle-demo.test", passwordHash: await bcrypt.hash(crypto.randomBytes(18).toString("hex"), 10), locale: "en" },
  });

  const [standard, deep, move] = await Promise.all([
    db.serviceType.create({ data: { companyId: cid, name: "Standard cleaning", basePriceCents: 9000, perBedroomCents: 1500, perBathroomCents: 2000, minPriceCents: 12000, defaultDurationMin: 150, sortOrder: 0 } }),
    db.serviceType.create({ data: { companyId: cid, name: "Deep cleaning", basePriceCents: 15000, perBedroomCents: 2500, perBathroomCents: 3000, minPriceCents: 22000, defaultDurationMin: 240, sortOrder: 1 } }),
    db.serviceType.create({ data: { companyId: cid, name: "Move-in / move-out", basePriceCents: 20000, perBedroomCents: 3000, perBathroomCents: 3500, perSqftCents: 2, minPriceCents: 30000, defaultDurationMin: 300, sortOrder: 2 } }),
  ]);
  await db.addOn.createMany({
    data: [
      { companyId: cid, name: "Inside the fridge", priceCents: 3500 },
      { companyId: cid, name: "Inside the oven", priceCents: 3500 },
      { companyId: cid, name: "Interior windows", priceCents: 5000 },
      { companyId: cid, name: "Laundry & folding", priceCents: 2500 },
    ],
  });

  const cleaners = await Promise.all(
    [
      { name: "Maria Lopez", color: "#14a37f", hourlyCostCents: 2400, position: "SUPERVISOR" },
      { name: "Joana Silva", color: "#6366f1", hourlyCostCents: 2000, position: "EMPLOYEE" },
      { name: "Carmen Diaz", color: "#f59e0b", perJobCents: 6500, payType: "PER_JOB", position: "EMPLOYEE" },
      { name: "Lucia Santos", color: "#ec4899", payPercent: 30, payType: "PERCENT", position: "EMPLOYEE" },
      { name: "Rosa Méndez", color: "#0ea5e9", hourlyCostCents: 2300, position: "SUPERVISOR" },
    ].map((c) => db.cleaner.create({ data: { ...c, companyId: cid, phone: `(305) 555-01${Math.floor(rand() * 90 + 10)}` } })),
  );

  // One sample login per access level (entered from the login page's demo buttons; passwords are random).
  const randomHash = async () => bcrypt.hash(crypto.randomBytes(18).toString("hex"), 10);
  await db.user.create({ data: { companyId: cid, name: "Daniel Brooks", email: "manager@sparkle-demo.test", role: "MANAGER", passwordHash: await randomHash(), locale: "en" } });
  const supervisorUser = await db.user.create({
    data: { companyId: cid, name: "Maria Lopez", email: "maria@sparkle-demo.test", role: "SUPERVISOR", cleanerId: cleaners[0].id, passwordHash: await randomHash(), locale: "es" },
  });
  const employeeUser = await db.user.create({
    data: { companyId: cid, name: "Joana Silva", email: "joana@sparkle-demo.test", role: "EMPLOYEE", cleanerId: cleaners[1].id, passwordHash: await randomHash(), locale: "pt" },
  });

  const people: { name: string; locale: string; street: string; city: string; zip: string; beds: number; baths: number; sqft: number; pets?: string; access?: string }[] = [
    { name: "Emily Carter", locale: "en", street: "845 Ocean Dr", city: "Miami Beach", zip: "33139", beds: 2, baths: 2, sqft: 1250, access: "Front desk has a key. Unit 4B.", pets: "Friendly cat (Milo)" },
    { name: "Sofía Hernández", locale: "es", street: "2301 SW 8th St", city: "Miami", zip: "33135", beds: 3, baths: 2, sqft: 1600, pets: "Perro pequeño, muy tranquilo" },
    { name: "Lucas Oliveira", locale: "pt", street: "17 Grand Bay Dr", city: "Key Biscayne", zip: "33149", beds: 4, baths: 3, sqft: 2600, access: "Portão: código 4512" },
    { name: "Michael Johnson", locale: "en", street: "6200 SW 72nd Ct", city: "South Miami", zip: "33143", beds: 3, baths: 2.5, sqft: 1900 },
    { name: "Valentina Gómez", locale: "es", street: "1500 Bay Rd", city: "Miami Beach", zip: "33139", beds: 1, baths: 1, sqft: 800, access: "Llave con el portero" },
    { name: "Rebecca Thompson", locale: "en", street: "3400 Main Hwy", city: "Coconut Grove", zip: "33133", beds: 3, baths: 3, sqft: 2200, pets: "Two dogs — please keep the back gate closed" },
    { name: "Gabriel Costa", locale: "pt", street: "455 Grand Bay Dr", city: "Key Biscayne", zip: "33149", beds: 2, baths: 2, sqft: 1400 },
    { name: "David Kim", locale: "en", street: "1010 Brickell Ave", city: "Miami", zip: "33131", beds: 2, baths: 2, sqft: 1150, access: "Building concierge, unit 2207" },
    { name: "Isabel Moreno", locale: "es", street: "7801 SW 57th Ave", city: "South Miami", zip: "33143", beds: 4, baths: 3, sqft: 2800 },
    { name: "Jennifer Adams", locale: "en", street: "120 Mendoza Ave", city: "Coral Gables", zip: "33134", beds: 3, baths: 2, sqft: 1750 },
    { name: "Rafael Almeida", locale: "pt", street: "9 Island Ave", city: "Miami Beach", zip: "33139", beds: 5, baths: 4, sqft: 3900, access: "Ligar ao chegar" },
    { name: "Olivia Martinez", locale: "en", street: "2750 SW 22nd Ave", city: "Miami", zip: "33133", beds: 2, baths: 1, sqft: 950 },
  ];
  const customers: Prisma.CustomerGetPayload<{ include: { properties: true } }>[] = [];
  for (const [i, p] of people.entries()) {
    const c = await db.customer.create({
      data: {
        companyId: cid,
        name: p.name,
        email: `${p.name.split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()}@example.com`,
        phone: `(305) 555-${String(2100 + i * 37).slice(-4)}`,
        locale: p.locale,
        serviceTypeId: i % 4 === 3 ? deep.id : standard.id,
        createdAt: new Date(Date.now() - (120 - i * 6) * 86400_000),
        properties: {
          create: {
            companyId: cid,
            label: i === 2 ? "Home" : null,
            street: p.street,
            city: p.city,
            state: "FL",
            zip: p.zip,
            bedrooms: p.beds,
            bathrooms: p.baths,
            sizeSqft: p.sqft,
            accessInstructions: p.access,
            petsNotes: p.pets,
            verified: true,
            ...demoCoords(p.street),
          },
        },
      },
      include: { properties: true },
    });
    customers.push(c);
  }
  // Second property for one customer
  await db.property.create({
    data: { companyId: cid, customerId: customers[2].id, label: "Rental apartment", street: "300 S Pointe Dr", unit: "1504", city: "Miami Beach", state: "FL", zip: "33139", bedrooms: 2, bathrooms: 2, sizeSqft: 1300, verified: true, ...demoCoords("300 S Pointe Dr") },
  });

  const price = (st: typeof standard, p: { bedrooms: number | null; bathrooms: number | null; sizeSqft: number | null }, pct = 0) =>
    Math.round(Math.max(st.basePriceCents + (p.bedrooms ?? 0) * st.perBedroomCents + (p.bathrooms ?? 0) * st.perBathroomCents + (p.sizeSqft ?? 0) * st.perSqftCents, st.minPriceCents) * (1 - pct / 100) / 100) * 100;

  // Recurring series starting in the past
  const plans: [number, "WEEKLY" | "BIWEEKLY" | "MONTHLY", number, string, number[]][] = [
    [0, "WEEKLY", -42, "09:00", [0]],
    [1, "BIWEEKLY", -40, "10:00", [1]],
    [2, "BIWEEKLY", -38, "13:00", [0, 2]],
    [3, "MONTHLY", -60, "09:30", [3]],
    [5, "WEEKLY", -35, "14:00", [1]],
    [7, "BIWEEKLY", -33, "08:30", [2]],
    [8, "MONTHLY", -55, "11:00", [0, 3]],
    [9, "WEEKLY", -30, "12:00", [3]],
  ];
  const horizon = addDays(today, 120);
  for (const [ci, freq, offset, time, cl] of plans) {
    const c = customers[ci];
    const prop = c.properties[0];
    let start = addDays(today, offset);
    while (weekday(start) === 0) start = addDays(start, 1); // no Sundays
    const pct = freq === "WEEKLY" ? 15 : freq === "BIWEEKLY" ? 10 : 5;
    const st = ci % 4 === 3 ? deep : standard;
    const s = await db.recurringSeries.create({
      data: {
        companyId: cid,
        customerId: c.id,
        propertyId: prop.id,
        serviceTypeId: st.id,
        frequency: freq,
        startDate: start,
        startTime: time,
        durationMin: st.defaultDurationMin,
        priceCents: price(st, prop, pct),
        cleanerIds: JSON.stringify(cl.map((i) => cleaners[i].id)),
        instructions: ci === 0 ? "Use the eco products under the sink." : null,
      },
    });
    await generateSeries(db, s, horizon);
  }

  // One-time jobs
  const oneTimes: [number, number, typeof standard, string, number[]][] = [
    [4, -12, deep, "10:00", [1, 2]],
    [6, -5, move, "09:00", [0, 1, 3]],
    [10, -2, deep, "09:00", [2, 3]],
    [11, 0, standard, "15:00", []],
    [4, 3, standard, "11:00", [1]],
    [10, 9, deep, "08:30", [0, 2]],
  ];
  for (const [ci, off, st, time, cl] of oneTimes) {
    const c = customers[ci];
    const prop = c.properties[0];
    await db.appointment.create({
      data: {
        companyId: cid,
        customerId: c.id,
        propertyId: prop.id,
        serviceTypeId: st.id,
        date: addDays(today, off),
        startTime: time,
        durationMin: st.defaultDurationMin,
        priceCents: price(st, prop),
        cleaners: { create: cl.map((i) => ({ cleanerId: cleaners[i].id })) },
      },
    });
  }

  // A busy day for route planning (Schedule → Routes): two areas, two supervisors, and crews
  // deliberately zig-zagging between Miami Beach and Coral Gables so "Suggest best routes" has work to do.
  let routeDay = addDays(today, 1);
  while (weekday(routeDay) === 0) routeDay = addDays(routeDay, 1);
  const routeJobs: [customer: number, time: string, crew: number[]][] = [
    [0, "08:30", [0, 1]], // Maria — Miami Beach
    [9, "11:30", [0, 3]], // Maria — Coral Gables (far from her other stops)
    [10, "14:30", [0, 2]], // Maria — Miami Beach
    [11, "08:30", [4, 2]], // Rosa — Miami (SW 22nd Ave)
    [4, "11:30", [4, 1]], // Rosa — Miami Beach (far from her other stops)
    [8, "14:30", [4, 3]], // Rosa — South Miami
  ];
  for (const [ci, time, cl] of routeJobs) {
    const prop = customers[ci].properties[0];
    // Skip customers whose recurring visit already falls on that day.
    if (await db.appointment.count({ where: { customerId: customers[ci].id, date: routeDay } })) continue;
    await db.appointment.create({
      data: {
        companyId: cid,
        customerId: customers[ci].id,
        propertyId: prop.id,
        serviceTypeId: standard.id,
        date: routeDay,
        startTime: time,
        durationMin: standard.defaultDurationMin,
        priceCents: price(standard, prop),
        cleaners: { create: cl.map((i) => ({ cleanerId: cleaners[i].id })) },
      },
    });
  }

  // Past visits → completed (a few cancelled/skipped); today's early jobs → completed / in progress
  const past = await db.appointment.findMany({ where: { companyId: cid, date: { lt: today } }, orderBy: { date: "asc" } });
  for (const a of past) {
    const r = rand();
    const status = r < 0.05 ? "CANCELLED" : r < 0.1 && a.seriesId ? "SKIPPED" : "COMPLETED";
    await db.appointment.update({ where: { id: a.id }, data: { status, isException: status !== "COMPLETED", completedAt: status === "COMPLETED" ? new Date(`${a.date}T18:00:00Z`) : null } });
  }
  const todays = await db.appointment.findMany({ where: { companyId: cid, date: today }, orderBy: { startTime: "asc" } });
  if (todays[0]) await db.appointment.update({ where: { id: todays[0].id }, data: { status: "COMPLETED", completedAt: new Date() } });
  if (todays[1]) await db.appointment.update({ where: { id: todays[1].id }, data: { status: "IN_PROGRESS" } });

  // Invoices for completed jobs
  const completed = await db.appointment.findMany({
    where: { companyId: cid, status: "COMPLETED" },
    include: { serviceType: true },
    orderBy: { date: "asc" },
  });
  let number = 1001;
  for (const a of completed) {
    const age = -((new Date(`${a.date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400_000);
    const dueDate = addDays(a.date, 7);
    let status = "PAID";
    if (age <= 1) status = rand() < 0.5 ? "DRAFT" : "SENT";
    else if (age <= 10) status = rand() < 0.55 ? "SENT" : "PAID";
    else if (rand() < 0.12) status = "SENT"; // older unpaid → overdue
    const inv = await db.invoice.create({
      data: {
        companyId: cid,
        number: number++,
        customerId: a.customerId,
        appointmentId: a.id,
        issueDate: a.date,
        dueDate,
        status,
        subtotalCents: a.priceCents,
        totalCents: a.priceCents,
        paidCents: status === "PAID" ? a.priceCents : 0,
        paidAt: status === "PAID" ? addDays(a.date, Math.min(Math.floor(rand() * 6), Math.max(0, Math.floor(age)))) : null,
        sentAt: status === "DRAFT" ? null : new Date(`${a.date}T20:00:00Z`),
        items: { create: [{ description: `${a.serviceType?.name ?? "Cleaning"} — ${a.date}`, quantity: 1, unitPriceCents: a.priceCents }] },
      },
    });
    if (status === "PAID") {
      await db.payment.create({
        data: { companyId: cid, invoiceId: inv.id, amountCents: a.priceCents, date: inv.paidAt!, method: pick(["ZELLE", "ZELLE", "CHECK", "CASH", "CARD"]), source: "MANUAL" },
      });
    }
  }
  await db.company.update({ where: { id: cid }, data: { nextInvoiceNumber: number } });

  // Quotes
  const q = async (ci: number, st: typeof standard, freq: string, status: string, issuedOff: number, extra: { description: string; cents: number }[] = []) => {
    const c = customers[ci];
    const prop = c.properties[0];
    const base = price(st, prop);
    const items = [{ kind: "SERVICE", description: st.name, quantity: 1, unitPriceCents: base }, ...extra.map((e) => ({ kind: "ADDON", description: e.description, quantity: 1, unitPriceCents: e.cents }))];
    const subtotal = items.reduce((s, i) => s + i.unitPriceCents, 0);
    const pct = freq === "WEEKLY" ? 15 : freq === "BIWEEKLY" ? 10 : freq === "MONTHLY" ? 5 : 0;
    const discount = Math.round((subtotal * pct) / 100);
    const latest = await db.company.update({ where: { id: cid }, data: { nextQuoteNumber: { increment: 1 } } });
    await db.quote.create({
      data: {
        companyId: cid,
        number: latest.nextQuoteNumber - 1,
        customerId: c.id,
        propertyId: prop.id,
        serviceTypeId: st.id,
        frequency: freq,
        bedrooms: prop.bedrooms,
        bathrooms: prop.bathrooms,
        sizeSqft: prop.sizeSqft,
        durationMin: st.defaultDurationMin,
        status,
        issueDate: addDays(today, issuedOff),
        expiresAt: addDays(today, issuedOff + 30),
        subtotalCents: subtotal,
        discountCents: discount,
        totalCents: subtotal - discount,
        items: { create: items.map((it, i) => ({ ...it, sortOrder: i })) },
      },
    });
  };
  await q(10, deep, "ONE_TIME", "SENT", -3, [{ description: "Inside the fridge", cents: 3500 }, { description: "Inside the oven", cents: 3500 }]);
  await q(11, standard, "BIWEEKLY", "DRAFT", 0);
  await q(4, deep, "ONE_TIME", "APPROVED", -6, [{ description: "Interior windows", cents: 5000 }]);
  await q(6, standard, "MONTHLY", "REJECTED", -20);

  // Customer portal: accounts, quote requests, conversations, schedule/payment requests (Phase 3).
  await seedPortalDemo({ db, cid, today, customers, cleaners, services: { standard, deep, move }, supervisorUserName: supervisorUser.name });

  // Training & Development: a company that chose to use courses and automatic onboarding (section 18).
  await seedTrainingDemo({ db, cid, today, cleaners });

  // Supplies — DEMO prices (illustrative only, clearly labelled in the UI)
  const products: [string, string, string, number, string, number, number | null, string][] = [
    ["All-purpose cleaner spray", "ALL_PURPOSE", "WALMART", 32, "fl_oz", 397, 0, "IN_STOCK"],
    ["All-purpose cleaner concentrate", "ALL_PURPOSE", "HOME_DEPOT", 1, "gal", 1498, 0, "IN_STOCK"],
    ["All-purpose cleaner, 2-pack", "ALL_PURPOSE", "AMAZON", 64, "fl_oz", 899, 0, "IN_STOCK"],
    ["Disinfecting wipes, 3-pack", "DISINFECTANT", "AMAZON", 225, "count", 1349, 0, "IN_STOCK"],
    ["Disinfecting wipes", "DISINFECTANT", "WALMART", 75, "count", 548, null, "IN_STOCK"],
    ["Disinfectant spray", "DISINFECTANT", "LOWES", 19, "oz", 798, 0, "UNKNOWN"],
    ["Glass cleaner refill", "GLASS", "HOME_DEPOT", 128, "fl_oz", 1297, 0, "IN_STOCK"],
    ["Glass cleaner spray", "GLASS", "WALMART", 23, "fl_oz", 348, 0, "IN_STOCK"],
    ["Floor cleaner (hardwood)", "FLOOR", "LOWES", 128, "fl_oz", 1998, 0, "IN_STOCK"],
    ["Floor cleaner (multi-surface)", "FLOOR", "AMAZON", 90, "fl_oz", 1249, 599, "IN_STOCK"],
    ["Microfiber cloths, 24-pack", "MICROFIBER", "AMAZON", 24, "count", 1599, 0, "IN_STOCK"],
    ["Microfiber cloths, 36-pack", "MICROFIBER", "COSTCO", 36, "count", 1999, null, "UNKNOWN"],
    ["Microfiber cloths, 12-pack", "MICROFIBER", "WALMART", 12, "count", 997, 0, "IN_STOCK"],
    ["Paper towels, 12 rolls", "PAPER_TOWELS", "WALMART", 12, "rolls", 2297, 0, "IN_STOCK"],
    ["Paper towels, 6 rolls", "PAPER_TOWELS", "TARGET", 6, "rolls", 1299, 0, "OUT_OF_STOCK"],
    ["Spin mop & bucket", "MOPS", "HOME_DEPOT", 1, "count", 3497, 0, "IN_STOCK"],
    ["Nitrile gloves, 100 ct", "GLOVES", "AMAZON", 100, "count", 1299, 0, "IN_STOCK"],
    ["Trash bags 13 gal, 90 ct", "TRASH_BAGS", "WALMART", 90, "count", 1496, 0, "IN_STOCK"],
    ["Non-scratch sponges, 9-pack", "SPONGES", "TARGET", 9, "count", 749, 0, "IN_STOCK"],
    ["Grout brush set", "BRUSHES", "LOWES", 3, "count", 1198, 0, "IN_STOCK"],
    ["Vacuum HEPA filter", "VACUUM", "AMAZON", 2, "count", 1899, 0, "IN_STOCK"],
  ];
  const demoChecked = addDays(today, -3);
  const created: { id: string; name: string }[] = [];
  for (const [name, category, retailer, size, unit, priceCents, ship, avail] of products) {
    created.push(
      await db.supplyProduct.create({
        data: { companyId: cid, name, category, retailer, packageSize: size, unit, priceCents, shippingCents: ship, availability: avail, verifiedAt: demoChecked, source: "DEMO", favorite: rand() < 0.25 },
      }),
    );
  }
  await db.shoppingListItem.createMany({
    data: [
      { companyId: cid, productId: created[0].id, name: created[0].name, quantity: 4 },
      { companyId: cid, productId: created[10].id, name: created[10].name, quantity: 1 },
      { companyId: cid, productId: created[17].id, name: created[17].name, quantity: 2 },
      { companyId: cid, name: "Lint rollers", quantity: 3 },
    ],
  });
  await db.expense.createMany({
    data: [
      { companyId: cid, date: addDays(today, -9), description: "Restock: cleaners & gloves (demo)", amountCents: 8640 },
      { companyId: cid, date: addDays(today, -2), description: "Mop heads & microfiber (demo)", amountCents: 4210 },
    ],
  });

  // Stopwatch records for recent completed jobs (slightly over/under the scheduled time).
  const timed = await db.appointment.findMany({ where: { companyId: cid, status: "COMPLETED", date: { gte: addDays(today, -21) } }, select: { id: true, date: true, startTime: true, durationMin: true } });
  for (const a of timed) {
    const start = new Date(`${a.date}T${a.startTime}:00Z`);
    start.setUTCHours(start.getUTCHours() + 5); // ~Eastern time
    const minutes = a.durationMin + Math.round((rand() - 0.5) * 40);
    await db.timeEntry.create({ data: { companyId: cid, appointmentId: a.id, startedAt: start, endedAt: new Date(start.getTime() + minutes * 60000), startedById: supervisorUser.id } });
  }
  // A job in progress today, with a running stopwatch.
  const running = await db.appointment.findFirst({ where: { companyId: cid, date: today, status: "IN_PROGRESS" } });
  if (running) {
    await db.timeEntry.create({ data: { companyId: cid, appointmentId: running.id, startedAt: new Date(Date.now() - 50 * 60000), startedById: supervisorUser.id } });
    await db.appointmentCleaner.upsert({
      where: { appointmentId_cleanerId: { appointmentId: running.id, cleanerId: cleaners[0].id } },
      create: { appointmentId: running.id, cleanerId: cleaners[0].id },
      update: {},
    });
    await db.appointmentCleaner.upsert({
      where: { appointmentId_cleanerId: { appointmentId: running.id, cleanerId: cleaners[1].id } },
      create: { appointmentId: running.id, cleanerId: cleaners[1].id },
      update: {},
    });
  }

  // A published pay statement for Joana (employee) covering two weeks ago.
  const periodStart = addDays(today, -21);
  const periodEnd = addDays(today, -8);
  const joanaJobs = await db.appointment.findMany({
    where: { companyId: cid, status: "COMPLETED", date: { gte: periodStart, lte: periodEnd }, cleaners: { some: { cleanerId: cleaners[1].id } } },
    include: { serviceType: true, timeEntries: true },
    orderBy: { date: "asc" },
  });
  if (joanaJobs.length) {
    const lines = joanaJobs.map((j, i) => {
      const minutes = Math.round(j.timeEntries.reduce((s, e) => s + ((e.endedAt?.getTime() ?? 0) - e.startedAt.getTime()), 0) / 60000) || j.durationMin;
      return { cleanerId: cleaners[1].id, appointmentId: j.id, date: j.date, description: j.serviceType?.name ?? "Cleaning", minutes, amountCents: Math.round((2000 * minutes) / 60), sortOrder: i };
    });
    await db.payrollStatement.create({
      data: {
        companyId: cid,
        cleanerId: cleaners[1].id,
        periodStart,
        periodEnd,
        status: "PUBLISHED",
        approvedAt: new Date(),
        approvedBy: "Ana Rivera",
        publishedAt: new Date(),
        totalCents: lines.reduce((s, l) => s + l.amountCents, 0),
        minutes: lines.reduce((s, l) => s + l.minutes, 0),
        notes: "Thank you for the great work!",
        lines: { create: lines },
      },
    });
  }

  // Messages between management and the field team.
  await db.message.createMany({
    data: [
      { companyId: cid, threadUserId: supervisorUser.id, senderId: supervisorUser.id, fromAdmin: false, body: "Hola, el cliente de hoy pidió limpiar también el balcón. ¿Lo agrego?", createdAt: new Date(Date.now() - 3 * 3600_000) },
      { companyId: cid, threadUserId: employeeUser.id, senderId: null, fromAdmin: true, body: "Oi Joana! Lembre de tirar fotos antes e depois em cada trabalho, por favor.", createdAt: new Date(Date.now() - 26 * 3600_000), readAt: new Date() },
      { companyId: cid, threadUserId: employeeUser.id, senderId: employeeUser.id, fromAdmin: false, body: "Combinado! 👍", createdAt: new Date(Date.now() - 25 * 3600_000), readAt: new Date() },
    ],
  });

  console.log(`Demo workspace ready: "${company.name}" — open the login page and choose "Explore the demo workspace". Customer portal: /book/${company.slug}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
