import { NextResponse, type NextRequest } from "next/server";

// Fast cookie presence checks. Real session validation and tenant scoping happen server-side
// in every page/action (requireCtx / requireWorker for staff, requireCustomer for the portal).
const PUBLIC_PREFIXES = ["/login", "/signup", "/forgot", "/reset", "/api/health", "/book", "/api/files", "/api/geocode", "/api/public", "/api/portal", "/_next", "/favicon", "/brand/", "/icon", "/apple-icon", "/opengraph-image"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return NextResponse.next();

  // Customer portal: separate customer session cookie (staff sessions don't open it).
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    if (req.cookies.get("tb_customer")) return NextResponse.next();
    const slug = req.cookies.get("tb_portal")?.value;
    const url = req.nextUrl.clone();
    url.pathname = slug ? `/book/${encodeURIComponent(slug)}/login` : "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!req.cookies.get("tb_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
