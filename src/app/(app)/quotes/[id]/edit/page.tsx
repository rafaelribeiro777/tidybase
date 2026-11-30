import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { formatAddress } from "@/features/customers/geocode";
import { loadPickerData } from "@/features/customers/picker-data";
import { PageHeader } from "@/components/ui";
import { QuoteForm } from "../../quote-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("quotes.edit") };
}

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const q = await db.quote.findFirst({
    where: { id, companyId: ctx.companyId },
    include: { items: { orderBy: { sortOrder: "asc" } }, customer: { include: { properties: true } } },
  });
  if (!q) notFound();
  const data = await loadPickerData(ctx.companyId);
  return (
    <div>
      <PageHeader title={ctx.t("quotes.edit")} back={{ href: `/quotes/${id}`, label: ctx.t("quotes.quoteNumber", { number: q.number }) }} />
      <QuoteForm
        data={data}
        fixedCustomer={{ name: q.customer.name, properties: q.customer.properties.map((p) => ({ id: p.id, label: p.label, address: formatAddress(p) })) }}
        initial={{
          id: q.id,
          customerId: q.customerId,
          propertyId: q.propertyId,
          serviceTypeId: q.serviceTypeId,
          frequency: q.frequency,
          interval: q.interval,
          intervalUnit: q.intervalUnit,
          terms: q.terms,
          bedrooms: q.bedrooms,
          bathrooms: q.bathrooms,
          sizeSqft: q.sizeSqft,
          durationMin: q.durationMin,
          specialRequirements: q.specialRequirements,
          notes: q.notes,
          expiresAt: q.expiresAt,
          discountCents: q.discountCents,
          items: q.items.map((i) => ({ kind: i.kind as "SERVICE" | "ADDON" | "CUSTOM", description: i.description, quantity: i.quantity, unitPriceCents: i.unitPriceCents })),
        }}
      />
    </div>
  );
}
