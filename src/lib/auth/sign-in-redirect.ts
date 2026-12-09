import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { REQUEST_PATH_HEADER, signInPath } from "@/lib/auth/next";
import { publicNetworkReturn, publicViewResetHref } from "@/lib/club/member-view";

/**
 * Sends someone with no session (signed out, or the session expired) to
 * sign-in, and back to the page they were on once they have signed in.
 *
 * WHY (client, 2026-12-04): an admin tab left open past the session's end
 * showed "This page could not be loaded" on /admin and /admin/network -
 * requireAdmin threw instead of asking them to sign in again.
 *
 * The page comes from the header src/proxy.ts sets; signInPath keeps only a
 * path on this origin. Without the header (a route the proxy does not cover,
 * or outside a request) it is `fallback`, else plain sign-in, which lands on
 * the dashboard - what every caller did before.
 *
 * Not for the public Network pages (/network, /@handle, ...): those are
 * public, so a dead session cookie there is cleared and the public page
 * shown (app/(marketing)/network/signed-out, Daniel 2026-12-08).
 *
 * Its own module, not auth-guard.ts, so tests that mock getSession still run
 * the real redirect.
 */
export async function redirectToSignIn(fallback: string | null = null): Promise<never> {
  let here: string | null = null;
  try {
    here = (await headers()).get(REQUEST_PATH_HEADER);
  } catch {
    // Outside a request (a script or a test): no page to come back to.
  }
  // A public Network page (the proxy drew it as the member view for a session cookie that no longer
  // works): the public page again, never sign-in (lib/club/member-view.ts).
  const network = publicNetworkReturn(here);
  if (network) redirect(publicViewResetHref(network));
  redirect(signInPath(here || fallback));
}
