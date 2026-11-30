import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Field-level encryption for sensitive customer data (household access instructions:
// lockbox, gate and alarm codes…). AES-256-GCM with a random IV per value.
//
// Key: DATA_ENCRYPTION_KEY (32 bytes, base64 or hex). It is REQUIRED in production. In local
// development a random key is created once in ./.data-key (git-ignored) so the app works
// out of the box; losing that file makes previously saved instructions unreadable.

let cached: Buffer | null = null;

function loadKey(): Buffer {
  if (cached) return cached;
  const env = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (env) {
    const buf = /^[0-9a-f]{64}$/i.test(env) ? Buffer.from(env, "hex") : Buffer.from(env, "base64");
    if (buf.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes (base64 or 64 hex characters)");
    return (cached = buf);
  }
  if (process.env.NODE_ENV === "production") throw new Error("DATA_ENCRYPTION_KEY is not set");
  const file = path.resolve(".data-key");
  try {
    const buf = Buffer.from(fs.readFileSync(file, "utf8").trim(), "base64");
    if (buf.length === 32) return (cached = buf);
  } catch {}
  const buf = crypto.randomBytes(32);
  fs.writeFileSync(file, buf.toString("base64"), { mode: 0o600 });
  return (cached = buf);
}

/** Encrypts a string → "v1:<iv>:<tag>:<ciphertext>" (base64 parts). */
export function encryptText(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", loadKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${data.toString("base64")}`;
}

/** Decrypts a value from encryptText. Returns null when it can't be read (wrong key, tampered). */
export function decryptText(value: string | null | undefined): string | null {
  if (!value) return null;
  const [v, iv, tag, data] = value.split(":");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", loadKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
