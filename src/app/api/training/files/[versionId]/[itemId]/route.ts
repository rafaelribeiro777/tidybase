import { db } from "@/lib/db";
import { getActiveMember } from "@/lib/context";
import { readDocument } from "@/lib/storage";
import { parseItems } from "@/features/training/training";

// Training material files: Owners/Managers of the company, or team members assigned that course version.
export async function GET(_: Request, { params }: { params: Promise<{ versionId: string; itemId: string }> }) {
  const { versionId, itemId } = await params;
  const m = await getActiveMember();
  if (!m) return new Response("Unauthorized", { status: 401 });
  const version = await db.trainingCourseVersion.findUnique({ where: { id: versionId }, include: { course: { select: { companyId: true } } } });
  if (!version || version.course.companyId !== m.companyId) return new Response("Not found", { status: 404 });
  if (!m.isAdmin) {
    const assigned = m.cleanerId ? await db.trainingAssignment.count({ where: { versionId, cleanerId: m.cleanerId } }) : 0;
    if (!assigned) return new Response("Forbidden", { status: 403 });
  }
  const item = parseItems(version.content).find((i) => i.id === itemId && i.type === "FILE" && i.fileKey);
  if (!item?.fileKey) return new Response("Not found", { status: 404 });
  const file = await readDocument(item.fileKey);
  if (!file) return new Response("Not found", { status: 404 });
  const name = (item.fileName ?? "file").replace(/[^\w.\- ]/g, "");
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": file.type, "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" },
  });
}
