import { db } from "@/lib/db";
import { formatAddress, geocodingAvailable } from "@/features/customers/geocode";
import { parseDiscounts } from "@/features/sales/pricing";

export type FormCustomer = Awaited<ReturnType<typeof loadPickerData>>["customers"][number];

/** Data needed by forms that pick a customer/property/service/cleaners. Always tenant-scoped. */
export async function loadPickerData(companyId: string) {
  const [customers, serviceTypes, cleaners, addOns, company] = await Promise.all([
    db.customer.findMany({
      where: { companyId, archived: false },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        locale: true,
        serviceTypeId: true,
        standardPriceCents: true,
        properties: { orderBy: { createdAt: "asc" } },
      },
    }),
    db.serviceType.findMany({ where: { companyId, active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.cleaner.findMany({ where: { companyId, active: true }, orderBy: { name: "asc" } }),
    db.addOn.findMany({ where: { companyId, active: true }, orderBy: { name: "asc" } }),
    db.company.findUniqueOrThrow({ where: { id: companyId } }),
  ]);
  return {
    customers: customers.map((c) => ({
      ...c,
      properties: c.properties.map((p) => ({
        id: p.id,
        label: p.label,
        address: formatAddress(p),
        bedrooms: p.bedrooms,
        bathrooms: p.bathrooms,
        sizeSqft: p.sizeSqft,
      })),
    })),
    serviceTypes: serviceTypes.map((s) => ({
      id: s.id,
      name: s.name,
      basePriceCents: s.basePriceCents,
      perBedroomCents: s.perBedroomCents,
      perBathroomCents: s.perBathroomCents,
      perSqftCents: s.perSqftCents,
      minPriceCents: s.minPriceCents,
      defaultDurationMin: s.defaultDurationMin,
    })),
    cleaners: cleaners.map((c) => ({ id: c.id, name: c.name, color: c.color })),
    addOns: addOns.map((a) => ({ id: a.id, name: a.name, priceCents: a.priceCents })),
    discounts: parseDiscounts(company.frequencyDiscounts),
    defaultDurationMin: company.defaultDurationMin,
    geocoding: geocodingAvailable(),
  };
}

export type PickerData = Awaited<ReturnType<typeof loadPickerData>>;
