import { requireCustomer } from "@/features/portal/customer-auth";
import { geocodingAvailable } from "@/features/customers/geocode";
import { formatAddress } from "@/features/customers/geocode";
import { listMyProperties } from "@/features/portal/portal-data";
import { QuoteWizard } from "./quote-wizard";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.quote.title") };
}

export default async function NewQuoteRequestPage() {
  const c = await requireCustomer();
  const { t } = c;
  const properties = await listMyProperties(c);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.quote.title")}</h1>
      <p className="mt-1 text-sm text-gray-500">{t("portal.quote.subtitle")}</p>
      <div className="mt-6">
        <QuoteWizard
          geocoding={geocodingAvailable()}
          locale={c.locale}
          contact={{
            name: c.verified ? c.customer.name : c.account.name,
            phone: c.verified ? (c.customer.phone ?? c.account.phone) : c.account.phone,
            email: (c.verified ? c.customer.email : null) ?? c.account.email ?? "",
          }}
          properties={properties.map((p) => ({
            id: p.id,
            address: formatAddress(p),
            label: p.label,
            isPrimary: p.isPrimary,
            bedrooms: p.bedrooms,
            bathrooms: p.bathrooms,
            sizeSqft: p.sizeSqft,
            propertyType: p.propertyType,
            floors: p.floors,
            pets: p.petsNotes,
          }))}
        />
      </div>
    </div>
  );
}
