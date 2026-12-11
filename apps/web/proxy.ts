import { NextResponse, type NextRequest } from "next/server";

/**
 * Maintenance mode: set MAINTENANCE_MODE=true and every page shows /maintenance with a 503
 * (so search engines know it's temporary), and the API proxy answers 503 JSON.
 */
export function proxy(req: NextRequest) {
  if (process.env.MAINTENANCE_MODE !== "true") return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Folio is down for maintenance. Try again shortly." }, { status: 503, headers: { "retry-after": "600" } });
  }
  if (pathname === "/maintenance") return NextResponse.next();
  return NextResponse.rewrite(new URL("/maintenance", req.url), { status: 503, headers: { "retry-after": "600" } });
}

export const config = {
  // Skip Next's own assets and the favicon.
  matcher: ["/((?!_next/|icon\\.svg|favicon\\.ico).*)"],
};
