// In-memory rate limiting (per process, reset on restart) and the visitor's IP address.
const buckets = new Map<string, { count: number; until: number }>();
const MAX_KEYS = 20_000;
let nextPrune = 0;

/** Counts one use of `key`; returns true when it is over `max` within the window. */
export function rateLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  if (now > nextPrune) {
    nextPrune = now + 60_000;
    for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.until <= now) {
    // Bounded memory even during a flood of different keys: the oldest entry makes room.
    if (buckets.size >= MAX_KEYS) buckets.delete(buckets.keys().next().value!);
    buckets.set(key, { count: 1, until: now + windowMs });
    return false;
  }
  b.count += 1;
  return b.count > max;
}

/**
 * The visitor's IP. CLIENT_IP_HEADER names a header the hosting platform itself sets and visitors
 * can't forge (Render: cf-connecting-ip). Otherwise the LAST x-forwarded-for entry is used: it is the
 * one added by the nearest proxy, while earlier entries can be sent by the visitor.
 */
export function clientIp(h: { get(name: string): string | null }) {
  const trusted = process.env.CLIENT_IP_HEADER ? h.get(process.env.CLIENT_IP_HEADER)?.trim() : "";
  return trusted || h.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
}
