import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../../product-form";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("supplies.editProduct") };
}

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const p = await db.supplyProduct.findFirst({ where: { id, companyId: ctx.companyId } });
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={ctx.t("supplies.editProduct")} back={{ href: "/supplies", label: ctx.t("nav.supplies") }} />
      <ProductForm p={p} today={ctx.today} />
    </div>
  );
}
