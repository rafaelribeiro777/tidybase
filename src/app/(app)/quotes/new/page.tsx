import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { addDays } from "@/lib/dates";
import { loadPickerData } from "@/features/customers/picker-data";
import { Notice, PageHeader } from "@/components/ui";
import { QuoteForm, type QuoteInitial } from "../quote-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("quotes.create") };
}

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const data = await loadPickerData(ctx.companyId);
  const initial: QuoteInitial = {
    customerId: sp.customerId,
    propertyId: sp.propertyId,
    frequency: "ONE_TIME",
    expiresAt: addDays(ctx.today, ctx.company.quoteValidityDays),
    terms: ctx.company.quoteTerms,
  };
  let fromBooking = false;
  if (sp.bookingId) {
    const b = await db.bookingRequest.findFirst({ where: { id: sp.bookingId, companyId: ctx.companyId } });
    if (b) {
      fromBooking = true;
      Object.assign(initial, {
        serviceTypeId: b.serviceTypeId,
        frequency: b.frequency,
        bedrooms: b.bedrooms,
        bathrooms: b.bathrooms,
        sizeSqft: b.sizeSqft,
        specialRequirements: b.notes,
      });
    }
  }
  const customer = sp.customerId ? data.customers.find((c) => c.id === sp.customerId) : undefined;
  const prop = customer?.properties.find((p) => p.id === sp.propertyId) ?? customer?.properties[0];
  if (prop && !fromBooking) Object.assign(initial, { bedrooms: prop.bedrooms, bathrooms: prop.bathrooms, sizeSqft: prop.sizeSqft });
  if (customer?.serviceTypeId && !initial.serviceTypeId) initial.serviceTypeId = customer.serviceTypeId;

  return (
    <div>
      <PageHeader title={ctx.t("quotes.create")} back={{ href: "/quotes", label: ctx.t("nav.quotes") }} />
      {fromBooking && (
        <div className="mb-4">
          <Notice>{ctx.t("quotes.fromBooking")}</Notice>
        </div>
      )}
      <QuoteForm data={data} initial={initial} />
    </div>
  );
}
