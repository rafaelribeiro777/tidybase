import { KeyRound, ShieldCheck } from "lucide-react";
import { requireCustomer } from "@/features/portal/customer-auth";
import { geocodingAvailable } from "@/features/customers/geocode";
import { HOME_ACCESS_FIELDS, parseJson } from "@/features/portal/portal-constants";
import { listMyProperties } from "@/features/portal/portal-data";
import { readHomeAccess } from "@/features/customers/home-access";
import { Card, Notice } from "@/components/ui";
import { AddressManager, HomeAccessForms, PasswordForm, PersonalForm, PhotoForm, PreferencesForm } from "./profile-forms";

export async function generateMetadata() {
  const { t } = await requireCustomer();
  return { title: t("portal.nav.profile") };
}

export default async function MyProfilePage() {
  const c = await requireCustomer();
  const { t } = c;
  const properties = await listMyProperties(c);
  const access = await Promise.all(properties.map(async (p) => ({ propertyId: p.id, data: await readHomeAccess(p.id) })));
  const cust = c.customer;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{t("portal.nav.profile")}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("portal.profile.subtitle")}</p>
      </div>

      <Card title={t("portal.profile.personal")}>
        <div className="space-y-6">
          <PhotoForm current={c.account.photoKey ? `/api/portal/avatar/${c.account.id}?v=${encodeURIComponent(c.account.photoKey)}` : null} />
          <PersonalForm
            initial={{
              name: c.verified ? cust.name : c.account.name,
              phone: c.verified ? (cust.phone ?? c.account.phone) : c.account.phone,
              email: (c.verified ? cust.email : null) ?? c.account.email ?? "",
              locale: c.locale,
            }}
          />
        </div>
      </Card>

      <Card title={t("portal.profile.addresses")}>
        <p className="mb-4 text-sm text-gray-600">{t("portal.profile.addressesHelp")}</p>
        <AddressManager
          geocoding={geocodingAvailable()}
          properties={properties.map((p) => ({
            id: p.id,
            label: p.label,
            isPrimary: p.isPrimary,
            street: p.street,
            unit: p.unit,
            city: p.city,
            state: p.state,
            zip: p.zip,
            country: p.country,
            bedrooms: p.bedrooms,
            bathrooms: p.bathrooms,
            sizeSqft: p.sizeSqft,
            propertyType: p.propertyType,
            floors: p.floors,
          }))}
        />
      </Card>

      <section id="access" className="scroll-mt-36 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-soft">
        <header className="flex items-center gap-2.5 border-b border-gray-100 bg-brand-50/60 px-5 py-3.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink">
            <KeyRound className="h-3.5 w-3.5 text-brand-500" aria-hidden />
          </span>
          <h2 className="text-[0.9375rem] font-semibold text-gray-900">{t("portal.access.title")}</h2>
        </header>
        <div className="space-y-4 p-5">
          <p className="text-sm text-gray-600">{t("portal.access.intro")}</p>
          <p className="flex items-start gap-2 rounded-xl bg-gray-50 p-3 text-xs leading-relaxed text-gray-600 ring-1 ring-inset ring-gray-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t("portal.access.security")}
          </p>
          {properties.length === 0 ? (
            <p className="text-sm text-gray-500">{t("portal.access.noAddress")}</p>
          ) : (
            <HomeAccessForms
              properties={properties.map((p) => ({ id: p.id, label: p.label ? `${p.label} — ${p.street}` : `${p.street}${p.unit ? `, ${p.unit}` : ""}` }))}
              values={Object.fromEntries(
                access.map((a) => [a.propertyId, Object.fromEntries(HOME_ACCESS_FIELDS.filter((f) => a.data?.[f]).map((f) => [f, a.data![f] as string]))]),
              )}
            />
          )}
        </div>
      </section>

      <Card title={t("portal.profile.preferences")}>
        {c.verified ? (
          <PreferencesForm initial={{ frequency: cust.preferredFrequency ?? "", services: parseJson<string[]>(cust.preferredServices, []), text: cust.servicePreferences ?? "" }} />
        ) : (
          <Notice tone="warn">{t("portal.pending.short")}</Notice>
        )}
      </Card>

      <Card title={t("portal.profile.security")}>
        <PasswordForm />
      </Card>
    </div>
  );
}
