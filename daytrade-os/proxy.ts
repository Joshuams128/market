import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, gateRequired, password, validSession } from "@/lib/auth";

const PUBLIC = ["/login", "/api/login"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.includes(pathname)) return NextResponse.next();

  const pw = password();
  // Local development without a password keeps working as before.
  if (!pw && !gateRequired()) return NextResponse.next();

  if (pw && validSession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return Response.json({ error: pw ? "Sign in first." : "APP_PASSWORD is not set, so the app is locked." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next's own static files. API routes are included on purpose.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
