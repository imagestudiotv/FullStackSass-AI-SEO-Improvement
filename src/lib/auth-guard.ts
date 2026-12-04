import { headers } from "next/headers";
import { cache } from "react";

import { auth } from "@/lib/auth";
import { redirectToSignIn } from "@/lib/auth/sign-in-redirect";

/**
 * Memoised per request: a single render may call this several times
 * (layout guard, requireOrg, page) and it should hit the database once.
 */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/**
 * Use in the (app) layout AND in every server action / route handler that
 * touches tenant data. A layout guard alone is not a complete authorization
 * boundary: layouts do not re-run on client-side navigation under partial
 * rendering, so checks must also live close to the data.
 *
 * No session: sign-in, then back to the same page (lib/auth/sign-in-redirect.ts).
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) {
    return redirectToSignIn();
  }
  return session;
}
