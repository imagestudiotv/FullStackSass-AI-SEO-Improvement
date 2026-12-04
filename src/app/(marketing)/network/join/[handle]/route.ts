import { NextResponse, type NextRequest } from "next/server";

import { NETWORK_REF_COOKIE, NETWORK_REF_MAX_AGE_SECONDS } from "@/lib/club/engage-config";
import { getProfileByHandle } from "@/lib/club/profiles";

/**
 * A profile's invitation link, /network/join/<handle> (docs/network.md,
 * "Wave 2": referrals): remembers the inviting profile in a first-party
 * cookie for 30 days and sends the visitor to sign-up. The account created
 * from it is recorded once (lib/club/referrals.ts, from the sign-up hook)
 * and validated when it verifies its email and adds a website.
 *
 * Not ?ref= (that is the partner program's, next.config.ts) and not /r/
 * (the legacy credit referrals): neither cookie is touched. Always lands on
 * sign-up, whatever the handle; an unknown or hidden one sets nothing.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: RouteContext<"/network/join/[handle]">) {
  const { handle } = await context.params;
  const response = NextResponse.redirect(new URL("/sign-up", request.url));
  response.headers.set("Cache-Control", "no-store");
  try {
    const profile = await getProfileByHandle(String(handle ?? "").toLowerCase());
    if (profile && profile.visibility === "visible") {
      response.cookies.set(NETWORK_REF_COOKIE, `${profile.id}.${Math.floor(Date.now() / 1000)}`, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: NETWORK_REF_MAX_AGE_SECONDS,
      });
    }
  } catch (error) {
    console.error("[club] invitation link could not be read", error);
  }
  return response;
}
