import { db } from "@/lib/db";
import { getCustomer } from "@/features/portal/customer-auth";
import { invoicePdf, quotePdf } from "@/features/documents/documents";
import { requestScope } from "@/features/portal/portal-data";

// The customer's own documents as PDF (in their language): sent quotes and issued invoices.
export async function GET(_: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const c = await getCustomer();
  if (!c) return new Response("Unauthorized", { status: 401 });
  let doc: { bytes: Uint8Array; filename: string } | null = null;
  if (kind === "quote") {
    const q = await db.quote.findFirst({ where: { id, companyId: c.companyId, customerId: c.customerId, sentAt: { not: null }, status: { not: "DRAFT" }, quoteRequest: requestScope(c) } });
    if (q) doc = await quotePdf(c.companyId, q.id);
  } else if (kind === "invoice" && c.verified) {
    const inv = await db.invoice.findFirst({ where: { id, companyId: c.companyId, customerId: c.customerId, status: { in: ["SENT", "PAID"] } } });
    if (inv) doc = await invoicePdf(c.companyId, inv.id);
  }
  if (!doc) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(doc.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${doc.filename.replace(/[^\w.\- ]/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
