// Password-reset links. The token is encrypted and tamper-proof (src/lib/crypto.ts), so nothing is
// stored: it names the account, expires after an hour, and stops working once the password changes
// (it carries a fingerprint of the current password hash), which makes it single-use.
import crypto from "node:crypto";
import { decryptText, encryptText } from "@/lib/crypto";

export type ResetKind = "STAFF" | "CUSTOMER";
export const RESET_MINUTES = 60;

const fingerprint = (hash: string) => crypto.createHash("sha256").update(hash).digest("hex").slice(0, 32);

export function createResetToken(kind: ResetKind, id: string, passwordHash: string) {
  const data = { p: "reset", k: kind, i: id, f: fingerprint(passwordHash), e: Date.now() + RESET_MINUTES * 60_000 };
  return Buffer.from(encryptText(JSON.stringify(data))).toString("base64url");
}

/** The account a valid, unexpired token names. The caller must still check `matches(passwordHash)`. */
export function readResetToken(token: string) {
  try {
    const d = JSON.parse(decryptText(Buffer.from(token, "base64url").toString("utf8")) ?? "");
    if (d.p !== "reset" || (d.k !== "STAFF" && d.k !== "CUSTOMER") || typeof d.i !== "string" || !(d.e > Date.now())) return null;
    return { kind: d.k as ResetKind, id: d.i as string, matches: (hash: string) => fingerprint(hash) === d.f };
  } catch {
    return null;
  }
}
