import { requireCtx } from "@/lib/context";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("supplies.addProduct") };
}

export default async function NewProductPage() {
  const ctx = await requireCtx();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={ctx.t("supplies.addProduct")} back={{ href: "/supplies", label: ctx.t("nav.supplies") }} />
      <ProductForm today={ctx.today} />
    </div>
  );
}
