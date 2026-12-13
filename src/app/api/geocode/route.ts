import { NextResponse } from "next/server";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { geocodingAvailable, suggestAddresses } from "@/features/customers/geocode";

// Public on purpose (the signed-out sign-up form on /book/<slug>/register uses it), so every lookup
// would spend the MAPBOX_TOKEN quota. Each IP gets a budget of lookups per window. In-memory and per
// process, like the other limiters: not shared between server instances, reset on restart.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 100;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 200);
  const country = (url.searchParams.get("country") ?? "US").slice(0, 2);
  if (!geocodingAvailable()) return NextResponse.json({ available: false, suggestions: [] });
  // Same JSON shape as a normal answer, so the address form simply shows no suggestions.
  if (rateLimited(`geo:${clientIp(req.headers)}`, MAX_PER_WINDOW, WINDOW_MS)) return NextResponse.json({ available: true, suggestions: [] }, { status: 429 });
  try {
    return NextResponse.json({ available: true, suggestions: await suggestAddresses(q, country) });
  } catch {
    return NextResponse.json({ available: true, suggestions: [] });
  }
}
