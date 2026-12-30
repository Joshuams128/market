import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS, password, passwordMatches, safeNext, sessionToken } from "@/lib/auth";

export async function GET() {
  return Response.json({ configured: !!password() });
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const input = String(form?.get("password") ?? "");
  const next = safeNext(String(form?.get("next") ?? "/"));
  const base = new URL(req.url);

  if (!password() || !passwordMatches(input)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    const back = new URL("/login", base);
    back.searchParams.set("error", password() ? "wrong" : "unset");
    back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const res = NextResponse.redirect(new URL(next, base), 303);
  res.cookies.set(SESSION_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: base.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return res;
}
