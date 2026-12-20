import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db } from "./db";

export const SESSION_COOKIE = "tb_session";
const SESSION_DAYS = 30;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

// Compared against when there is no account, so a sign-in takes as long whether or not the account
// exists (the timing must not reveal which emails/phones have an account).
const DUMMY_HASH = bcrypt.hashSync("tidybase-no-account", 10);

/** Like verifyPassword, but for a lookup that may have found no account: always runs one bcrypt compare. */
export async function verifyPasswordOrDummy(pw: string, hash: string | null | undefined) {
  const ok = await bcrypt.compare(pw, hash ?? DUMMY_HASH);
  return !!hash && ok;
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.session.create({ data: { id: sha256(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function getSessionUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { include: { company: true } } },
  });
  if (!session) return null;
  if (!session.user.active) return null; // disabled accounts lose access immediately
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.user;
}

// Basic in-memory brute-force protection for sign-in (per process). Sign-in keys each account twice:
// "<login>|<ip>" (8 failures lock that pair, so a stranger can't lock the real owner out from another
// network) and "<login>" alone with a higher limit (30), which still caps guessing spread over many IPs.
const attempts = new Map<string, { count: number; until: number }>();
export function tooManyAttempts(key: string, max = 8) {
  const a = attempts.get(key);
  return !!a && a.count >= max && a.until > Date.now();
}
export function recordFailedAttempt(key: string) {
  const now = Date.now();
  // Expired windows are dropped once the map grows, so failures for keys that never sign in
  // successfully (typos, guessed emails) don't pile up for the life of the process.
  if (attempts.size > 1000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  const a = attempts.get(key);
  if (!a || a.until < now) attempts.set(key, { count: 1, until: now + 15 * 60_000 });
  else a.count += 1;
}
export function clearAttempts(key: string) {
  attempts.delete(key);
}
