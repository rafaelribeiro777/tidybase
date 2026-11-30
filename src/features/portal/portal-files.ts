// Private file responses for the customer portal (quote photos, profile photos, message
// attachments). Callers decide who may read; this only streams the bytes safely.
import { readPhoto } from "@/lib/storage";

export async function photoResponse(key: string | null | undefined) {
  if (!key) return new Response("Not found", { status: 404 });
  const file = await readPhoto(key);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}

export const forbidden = () => new Response("Forbidden", { status: 403 });
