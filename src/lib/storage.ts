import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Local-disk file storage. Swap this module for S3/R2/GCS in production; callers only use these functions.
const ROOT = path.resolve(process.env.UPLOAD_DIR || "./uploads");

// The stored-key formats (one per kind of file). Reads and deletes accept nothing else.
const IMAGE_KEY = /^[a-z0-9]+\/[0-9a-f-]+\.(png|jpg)$/i;
const PHOTO_KEY = /^photos\/[a-z0-9]+\/[0-9a-f-]+\.(png|jpg|webp)$/i;
const DOC_KEY = /^docs\/[a-z0-9]+\/[0-9a-f-]+\.(pdf|png|jpg|webp)$/i;

/** Absolute path of a key, or null when it would point outside the upload folder. */
function fullPath(key: string) {
  const full = path.join(ROOT, key);
  return full.startsWith(ROOT + path.sep) ? full : null;
}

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
  await fs.writeFile(full, stripMetadata(buf, ext));
  return { key };
}

export async function readFile(key: string): Promise<{ data: Buffer; type: string } | null> {
  const full = IMAGE_KEY.test(key) ? fullPath(key) : null;
  if (!full) return null;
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
  await fs.writeFile(full, stripMetadata(buf, ext));
  return { key };
}

export async function readPhoto(key: string): Promise<{ data: Buffer; type: string } | null> {
  const full = PHOTO_KEY.test(key) ? fullPath(key) : null;
  if (!full) return null;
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
  const m = DOC_KEY.exec(key);
  const full = m ? fullPath(key) : null;
  if (!m || !full) return null;
  try {
    const data = await fs.readFile(full);
    const type = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[m[1].toLowerCase() as "pdf"];
    return { data, type };
  } catch {
    return null;
  }
}

/** Deletes a stored file. Only keys in one of the formats above are accepted; anything else is ignored. */
export async function deleteFile(key: string | null | undefined) {
  if (!key || !(IMAGE_KEY.test(key) || PHOTO_KEY.test(key) || DOC_KEY.test(key))) return;
  const full = fullPath(key);
  if (!full) return;
  await fs.unlink(full).catch(() => {});
}

// ---- Photo metadata ----
// Phone photos carry EXIF/XMP: GPS position, time, device. It is removed before a photo is stored
// (and so before it is ever sent to Claude for an estimate). Only a JPEG's orientation is kept, in a
// tiny new EXIF block, so portrait photos don't turn sideways. Pixels are never re-encoded.

/** Returns the image without metadata; the original bytes if it can't be parsed (its type was already checked). */
export function stripMetadata(buf: Buffer, ext: string): Buffer {
  try {
    if (ext === "jpg") return stripJpeg(buf);
    if (ext === "png") return stripPng(buf);
    if (ext === "webp") return stripWebp(buf);
  } catch {}
  return buf;
}

/** Reads the EXIF orientation (1–8) from a TIFF block, or 1. */
function tiffOrientation(tiff: Buffer): number {
  const le = tiff.toString("latin1", 0, 2) === "II";
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const ifd = u32(4);
  const n = u16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (u16(e) === 0x0112) {
      const v = u16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

/** A TIFF block holding only the orientation tag (big-endian, one IFD entry). */
function orientationTiff(o: number) {
  const t = Buffer.alloc(26);
  t.write("MM", 0, "latin1");
  t.writeUInt16BE(42, 2);
  t.writeUInt32BE(8, 4); // IFD0 offset
  t.writeUInt16BE(1, 8); // one entry
  t.writeUInt16BE(0x0112, 10); // Orientation
  t.writeUInt16BE(3, 12); // SHORT
  t.writeUInt32BE(1, 14); // count
  t.writeUInt16BE(o, 18); // value (next IFD offset at 22 stays 0)
  return t;
}

function stripJpeg(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 2)]; // SOI
  let orientation = 1;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new Error("bad marker");
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1; // fill byte
      continue;
    }
    if (marker === 0xda) {
      // Start of scan: the compressed image follows up to the end; copy it unchanged.
      out.push(buf.subarray(i));
      if (orientation !== 1) {
        const tiff = orientationTiff(orientation);
        const seg = Buffer.alloc(4 + 6 + tiff.length);
        seg.writeUInt16BE(0xffe1, 0);
        seg.writeUInt16BE(2 + 6 + tiff.length, 2);
        seg.write("Exif\0\0", 4, "latin1");
        tiff.copy(seg, 10);
        out.splice(out[1]?.[1] === 0xe0 ? 2 : 1, 0, seg); // after the JFIF header, if there is one
      }
      return Buffer.concat(out);
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) throw new Error("bad segment");
    const seg = buf.subarray(i, i + 2 + len);
    if (marker === 0xe1) {
      // APP1 = EXIF or XMP: dropped (only the orientation is read).
      if (seg.toString("latin1", 4, 10) === "Exif\0\0") orientation = tiffOrientation(seg.subarray(10));
    } else if (marker !== 0xed) {
      out.push(seg); // APP13 (Photoshop/IPTC) is dropped too
    }
    i += 2 + len;
  }
  throw new Error("no image data");
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) throw new Error("bad chunk");
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === "IEND") return Buffer.concat(out);
  }
  throw new Error("no IEND");
}

function stripWebp(buf: Buffer): Buffer {
  const out: Buffer[] = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const type = buf.toString("latin1", i, i + 4);
    const len = buf.readUInt32LE(i + 4);
    const end = i + 8 + len + (len % 2); // chunks are padded to an even size
    if (end > buf.length) throw new Error("bad chunk");
    if (type === "VP8X") {
      const c = Buffer.from(buf.subarray(i, end));
      c[8] &= ~(0x08 | 0x04); // clear the EXIF and XMP flags
      out.push(c);
    } else if (type !== "EXIF" && type !== "XMP ") {
      out.push(buf.subarray(i, end));
    }
    i = end;
  }
  if (i !== buf.length) throw new Error("trailing bytes");
  const body = Buffer.concat(out);
  const head = Buffer.from(buf.subarray(0, 12));
  head.writeUInt32LE(4 + body.length, 4); // RIFF size: "WEBP" + chunks
  return Buffer.concat([head, body]);
}
