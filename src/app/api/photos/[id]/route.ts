import { db } from "@/lib/db";
import { getActiveMember } from "@/lib/context";
import { scopeOf } from "@/lib/permissions";
import { readPhoto } from "@/lib/storage";
import { assertJobAccess } from "@/features/jobs/job-access";

// Job photos are private: admins see all; Supervisors/Employees only photos of jobs assigned to them.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await getActiveMember();
  if (!m || scopeOf(m.role, "checklistsPhotos") === false) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const photo = await db.jobPhoto.findFirst({ where: { id, companyId: m.companyId } });
  if (!photo) return new Response("Not found", { status: 404 });
  try {
    await assertJobAccess(m, photo.appointmentId);
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const file = await readPhoto(photo.key);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
