import "server-only";

import { and, eq, isNotNull, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { socialAccounts, socialSuggestions } from "@/lib/db/schema";

/**
 * The safety net under refusal.ts (2026-12-16): not every way a network says
 * "this account is blocked" is known, and repeating a refused post daily is
 * how accounts get banned. So a refusal nobody can read (countsAsRefusal) is
 * counted, and the third in a row on an account, with nothing published in
 * between, pauses it and asks the customer to check it there.
 *
 * Counted in social_accounts.paused_reason while the account is NOT paused
 * ("2 unclear refusals in a row: ..."; nothing else reads it without
 * paused_at), because the posts cannot tell: a refused one posted by hand or
 * published again loses its reason. A post that goes out clears it, and so
 * does turning automatic posting on again. Shared by posts and videos: one
 * account.
 */
export const REFUSALS_IN_A_ROW = 3;

const COUNTED = /^(\d+) unclear refusals? in a row: /;
/** How a pause by this count is stored; the customer sees SOCIAL_READY_COPY.checkAccount, administrators the last reason too. */
const CHECK = "Check the account: ";

/** Whether an account's pause asks the customer to check it at the network. */
export const asksToCheck = (pausedReason: string | null | undefined): boolean => Boolean(pausedReason?.startsWith(CHECK));

/** Counts one refusal nobody could read; true when it was the third in a row and the account is paused now. */
export async function noteRefusal(websiteId: string, platform: string, reason: string, now: Date): Promise<boolean> {
  const where = and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, platform));
  return db.transaction(async (tx) => {
    const [account] = await tx.select({ pausedAt: socialAccounts.pausedAt, reason: socialAccounts.pausedReason }).from(socialAccounts).where(where).for("update");
    if (!account || account.pausedAt) return false;
    const count = Number(COUNTED.exec(account.reason ?? "")?.[1] ?? 0) + 1;
    const pause = count >= REFUSALS_IN_A_ROW;
    const text = `${count} unclear refusal${count === 1 ? "" : "s"} in a row: ${reason}`.replace(/\s+/g, " ").trim();
    await tx
      .update(socialAccounts)
      .set({ pausedReason: `${pause ? CHECK : ""}${text}`.slice(0, 300), ...(pause ? { pausedAt: now } : {}), updatedAt: now })
      .where(where);
    if (pause) {
      // As for any pause: its waiting posts are the customer's to post (publish.ts).
      await tx
        .update(socialSuggestions)
        .set({ status: "new", scheduledFor: null, updatedAt: now })
        .where(and(eq(socialSuggestions.websiteId, websiteId), eq(socialSuggestions.platform, platform), eq(socialSuggestions.status, "scheduled")));
    }
    return pause;
  });
}

/** A post went out: the account is fine, and the count starts again. */
export async function notePublished(websiteId: string, platform: string): Promise<void> {
  await db
    .update(socialAccounts)
    .set({ pausedReason: null })
    .where(and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, platform), isNull(socialAccounts.pausedAt), isNotNull(socialAccounts.pausedReason)));
}
