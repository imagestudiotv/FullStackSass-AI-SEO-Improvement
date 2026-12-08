import { NextResponse, type NextRequest } from "next/server";

import { isSessionCookieName, PUBLIC_VIEW_COOKIE, PUBLIC_VIEW_COOKIE_MAX_AGE, publicNetworkReturn } from "@/lib/club/member-view";

/**
 * A public Network page reached with a session cookie that no longer works
 * (expired, revoked, from an old sign-in in another browser): clears the
 * session cookies and goes back to the public page, instead of the sign-in
 * page (Daniel, 2026-12-08: "I want that network be public"). Reached from
 * lib/auth/sign-in-redirect.ts; `to` must be a public Network page, else
 * /network. See lib/club/member-view.ts.
 */
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const to = publicNetworkReturn(request.nextUrl.searchParams.get("to")) ?? "/network";
  const response = NextResponse.redirect(new URL(to, request.url));
  response.headers.set("Cache-Control", "no-store");
  for (const cookie of request.cookies.getAll()) {
    if (!isSessionCookieName(cookie.name)) continue;
    // __Secure- cookies are only replaced by a Secure Set-Cookie; the rest match the attributes Better Auth set.
    response.cookies.set(cookie.name, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: cookie.name.startsWith("__Secure-") || cookie.name.startsWith("__Host-") || process.env.NODE_ENV === "production" });
  }
  response.cookies.set(PUBLIC_VIEW_COOKIE, "1", { path: "/", maxAge: PUBLIC_VIEW_COOKIE_MAX_AGE, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return response;
}
