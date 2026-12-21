import "server-only";

import { and, asc, eq, isNotNull, lt, or, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { safeFetch } from "@/lib/net/safe-fetch";

import { syncDofollow } from "./dofollow";
import { badgeLinksToRepget } from "./badge-rules";

/**
 * The weekly badge check (Daniel: Free gets dofollow "by adding a link to
 * our website ... rechecked weekly, removed badge -> back to nofollow"):
 * each visible profile with a website and no paid plan has its homepage
 * fetched (public internet only, lib/net/safe-fetch.ts) and searched for a
 * link to repget.com (badge-rules.ts). The result is stored and
 * the link state re-synced.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_BYTES = 1_500_000;

/** Fetches a homepage's HTML (the first MAX_BYTES); null when it cannot be read. */
export async function fetchHomepage(url: string): Promise<string | null> {
  try {
    const response = await safeFetch(url, {
      headers: { "user-agent": "RepGetNetworkBadgeCheck/1.0 (+https://www.repget.com/network)", accept: "text/html" },
      timeoutMs: FETCH_TIMEOUT_MS,
      maxBytes: MAX_BYTES,
      overflow: "truncate",
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/**
 * Checks up to `limit` profiles not checked in the last week (paid ones
 * skip: their plan already makes them dofollow). Returns the counts.
 */
export async function checkBadges(
  options: { limit?: number; now?: Date; fetchPage?: (url: string) => Promise<string | null> } = {},
  executor: Executor = db,
): Promise<{ checked: number; ok: number }> {
  const now = options.now ?? new Date();
  const fetchPage = options.fetchPage ?? fetchHomepage;
  const due = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, websiteUrl: clubProfiles.websiteUrl, badgeOk: clubProfiles.badgeOk })
    .from(clubProfiles)
    .where(
      and(
        eq(clubProfiles.visibility, "visible"),
        isNotNull(clubProfiles.websiteUrl),
        sql`${clubProfiles.dofollowSource} <> 'plan'`,
        or(isNull(clubProfiles.badgeCheckedAt), lt(clubProfiles.badgeCheckedAt, new Date(now.getTime() - WEEK_MS + 60 * 60 * 1000))),
      ),
    )
    .orderBy(asc(clubProfiles.badgeCheckedAt))
    .limit(options.limit ?? 200);
  let ok = 0;
  for (const profile of due) {
    const html = profile.websiteUrl ? await fetchPage(profile.websiteUrl) : null;
    const found = html !== null && badgeLinksToRepget(html);
    if (found) ok += 1;
    await executor
      .update(clubProfiles)
      .set({
        badgeOk: found,
        badgeCheckedAt: now,
        badgeOkSince: found ? sql`coalesce(${clubProfiles.badgeOkSince}, ${now.toISOString()}::timestamp)` : null,
      })
      .where(eq(clubProfiles.id, profile.id));
  }
  if (due.length > 0) await syncDofollow(due.map((row) => row.id), executor, now);
  return { checked: due.length, ok };
}
