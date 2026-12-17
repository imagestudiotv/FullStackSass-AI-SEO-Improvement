import "server-only";

import { cookies } from "next/headers";

import { readSelectedWebsite } from "@/lib/websites/selected";

import { ACTING_COOKIE, chooseActing, parseActingCookie, type ActingChoice } from "./acting-choice";

/**
 * The request's side of the acting-profile rule (acting-choice.ts): the
 * dashboard's selected website and the Network switcher's choice, from
 * their cookies. Outside a request (a job, a test) neither is known and the
 * old default applies.
 */
export async function actingContext(): Promise<{ selectedWebsiteId: string | null; choice: ActingChoice | null }> {
  try {
    // Read first: outside a request it throws here, before a second read is left to fail on its own.
    const jar = await cookies();
    const selectedWebsiteId = await readSelectedWebsite();
    return { selectedWebsiteId, choice: parseActingCookie(jar.get(ACTING_COOKIE)?.value) };
  } catch {
    return { selectedWebsiteId: null, choice: null };
  }
}

/** The profile this request acts as, among the member's own (lib/club/ownership.ts ownedProfiles). */
export async function defaultActing<P extends { id: string; websiteId: string | null; visibility: string }>(owned: readonly P[]): Promise<P | null> {
  if (owned.length === 0) return null;
  return chooseActing(owned, await actingContext());
}
