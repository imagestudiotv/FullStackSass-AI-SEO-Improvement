import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth-guard";

export const metadata = { title: "Verify your email", robots: { index: false } };

/**
 * /verify-email, which used to be a 404 (live test 2026-11-29).
 *
 * Nothing is verified HERE. Better Auth's own /api/auth/verify-email stays
 * disabled (lib/auth.ts, disabledPaths): proving an address happens with the
 * one-time code on the plan step (lib/auth/confirm-email-actions.ts). This
 * page only sends anyone who lands on the old address - a bookmark, a typed
 * URL, an old link - to where that code is asked for: the plan step when
 * signed in, sign-in otherwise. Query strings are ignored on purpose, so a
 * token in the URL is never read and no ?next= can steer the redirect.
 */
export default async function VerifyEmailPage() {
  redirect((await getSession()) ? "/onboarding/plan" : "/sign-in");
}
