import { db } from "@/lib/db";
import { getCtx } from "@/lib/context";
import { getCustomer } from "@/features/portal/customer-auth";
import { forbidden, photoResponse } from "@/features/portal/portal-files";

// Customer profile photo: the customer themselves, or Owners/Managers of the company.
export async function GET(_: Request, { params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  const acc = await db.customerAccount.findUnique({ where: { id: accountId }, select: { id: true, companyId: true, photoKey: true } });
  if (!acc) return new Response("Not found", { status: 404 });
  const c = await getCustomer();
  if (c && c.account.id === acc.id) return photoResponse(acc.photoKey);
  const admin = await getCtx();
  if (admin && admin.companyId === acc.companyId) return photoResponse(acc.photoKey);
  return forbidden();
}
