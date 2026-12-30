import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Password gate for the whole app. The password lives only in the APP_PASSWORD env var
 * (set it in Vercel > Project > Settings > Environment Variables). The session cookie holds
 * an HMAC derived from it, so changing the password signs every device out.
 */
export const SESSION_COOKIE = "dto_session";
export const SESSION_DAYS = 30;

export const password = () => process.env.APP_PASSWORD ?? "";
/** On Vercel (or any production build) the app refuses to run without a password. */
export const gateRequired = () => !!process.env.VERCEL || process.env.NODE_ENV === "production";

export function sessionToken(pw = password()): string {
  return createHmac("sha256", pw).update("daytrade-os-session-v1").digest("hex");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function validSession(cookie: string | undefined): boolean {
  const pw = password();
  if (!pw || !cookie) return false;
  return safeEqual(cookie, sessionToken(pw));
}

export function passwordMatches(input: string): boolean {
  const pw = password();
  if (!pw) return false;
  // Compare HMACs so the comparison is constant-time regardless of input length.
  return safeEqual(sessionToken(input), sessionToken(pw));
}

/** Only allow redirects back to a path on this site. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
