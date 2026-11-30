import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Local-disk file storage. Swap this module for S3/R2/GCS in production; callers only use these functions.
const ROOT = path.resolve(process.env.UPLOAD_DIR || "./uploads");

const ALLOWED: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export async function saveImage(companyId: string, file: File): Promise<{ key: string } | { error: string }> {
  const ext = ALLOWED[file.type];
  if (!ext) return { error: "validation.imageType" };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "validation.imageSize" };
  const buf = Buffer.from(await file.arrayBuffer());
  // Verify magic bytes, not just the declared type.
  const isPng = buf.subarray(0, 4).toString("hex") === "89504e47";
  const isJpg = buf.subarray(0, 3).toString("hex") === "ffd8ff";
  if (!(ext === "png" ? isPng : isJpg)) return { error: "validation.imageType" };
  const key = `${companyId}/${crypto.randomUUID()}.${ext}`;
  const full = path.join(ROOT, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buf);
  return { key };
}

export async function readFile(key: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^[a-z0-9]+\/[0-9a-f-]+\.(png|jpg)$/i.test(key)) return null;
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT)) return null;
  try {
    const data = await fs.readFile(full);
    return { data, type: key.endsWith(".png") ? "image/png" : "image/jpeg" };
  } catch {
    return null;
  }
}

// ---- Job photos (private: served only through /api/photos/[id] after a permission check) ----
const PHOTO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export async function savePhoto(companyId: string, file: File): Promise<{ key: string } | { error: string }> {
  const ext = PHOTO_TYPES[file.type];
  if (!ext) return { error: "validation.photoType" };
  if (file.size > MAX_PHOTO_BYTES) return { error: "validation.photoSize" };
  const buf = Buffer.from(await file.arrayBuffer());
  const hex = buf.subarray(0, 12).toString("hex");
  const ok = ext === "png" ? hex.startsWith("89504e47") : ext === "jpg" ? hex.startsWith("ffd8ff") : hex.startsWith("52494646") && hex.slice(16, 24) === "57454250";
  if (!ok) return { error: "validation.photoType" };
  const key = `photos/${companyId}/${crypto.randomUUID()}.${ext}`;
  const full = path.join(ROOT, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buf);
  return { key };
}

export async function readPhoto(key: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^photos\/[a-z0-9]+\/[0-9a-f-]+\.(png|jpg|webp)$/i.test(key)) return null;
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT)) return null;
  try {
    const data = await fs.readFile(full);
    const type = key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return { data, type };
  } catch {
    return null;
  }
}

// ---- Training materials (private: served only through /api/training/files after a permission check) ----
const DOC_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const MAX_DOC_BYTES = 20 * 1024 * 1024;

export async function saveDocument(companyId: string, file: File): Promise<{ key: string; type: string } | { error: string }> {
  const ext = DOC_TYPES[file.type];
  if (!ext) return { error: "validation.documentType" };
  if (file.size > MAX_DOC_BYTES) return { error: "validation.documentSize" };
  const buf = Buffer.from(await file.arrayBuffer());
  const hex = buf.subarray(0, 12).toString("hex");
  const ok =
    ext === "pdf" ? buf.subarray(0, 5).toString("latin1") === "%PDF-" : ext === "png" ? hex.startsWith("89504e47") : ext === "jpg" ? hex.startsWith("ffd8ff") : hex.startsWith("52494646") && hex.slice(16, 24) === "57454250";
  if (!ok) return { error: "validation.documentType" };
  const key = `docs/${companyId}/${crypto.randomUUID()}.${ext}`;
  const full = path.join(ROOT, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buf);
  return { key, type: file.type };
}

export async function readDocument(key: string): Promise<{ data: Buffer; type: string } | null> {
  const m = /^docs\/[a-z0-9]+\/[0-9a-f-]+\.(pdf|png|jpg|webp)$/i.exec(key);
  if (!m) return null;
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT)) return null;
  try {
    const data = await fs.readFile(full);
    const type = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[m[1].toLowerCase() as "pdf"];
    return { data, type };
  } catch {
    return null;
  }
}

export async function deleteFile(key: string | null | undefined) {
  if (!key) return;
  const full = path.join(ROOT, key);
  if (!full.startsWith(ROOT)) return;
  await fs.unlink(full).catch(() => {});
}
