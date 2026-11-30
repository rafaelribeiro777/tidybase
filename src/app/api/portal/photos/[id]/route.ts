import { db } from "@/lib/db";
import { getCtx } from "@/lib/context";
import { getCustomer } from "@/features/portal/customer-auth";
import { requestScope } from "@/features/portal/portal-data";
import { forbidden, photoResponse } from "@/features/portal/portal-files";

// Quote-request photos: Owners/Managers of the company, or the customer who sent the request.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const photo = await db.quoteRequestPhoto.findUnique({ where: { id }, include: { request: { select: { id: true, companyId: true } } } });
  if (!photo) return new Response("Not found", { status: 404 });
  const admin = await getCtx();
  if (admin && admin.companyId === photo.request.companyId) return photoResponse(photo.key);
  const c = await getCustomer();
  if (c && (await db.quoteRequest.count({ where: { id: photo.request.id, ...requestScope(c) } }))) return photoResponse(photo.key);
  return forbidden();
}
