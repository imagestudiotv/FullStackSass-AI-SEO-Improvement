import "server-only";

import { eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * The Backlink Exchange switch: AUTOMATIC partner links, ON BY DEFAULT for
 * every website, Free plan included (client, 2026-12-04: "enable options for
 * backlink exchange for free register plan websites. Also it's on by
 * default."). The owner can still switch it off, per website, and an OFF is
 * kept for good.
 *
 * History: from 2026-11-27 it was opt-in and default OFF, because Google
 * treats excessive link exchanges as a link scheme. The safety rules that
 * keep the links few and relevant did not change with the default: relevance,
 * language, no reciprocal links, never the same workspace or domain, and the
 * host's monthly cap (lib/backlinks/matching.ts).
 *
 * WHAT IT GATES - the automatic paths only:
 *  - matching (lib/backlinks/matching.ts findHost): a website is offered as
 *    an automatic host only with the switch on;
 *  - article writing (inngest/functions/generate-article.ts): an
 *    automatically matched ("pending") partner link is written into an
 *    article only for a website with the switch on.
 * NOT the RepGet team's own placements (Admin -> Partner Network,
 * lib/backlinks/managed.ts): those stay possible whatever the switch says,
 * under their existing rules (the website takes part in the network, is
 * connected, relevance, no reciprocal links...).
 *
 * NOTHING STALLS (lib/backlinks/stalled.ts, daily): an automatic link not yet
 * written on a host that is OFF goes back to waiting, a waiting request is
 * matched to a host that is ON, and one that waited more than 14 days is
 * closed with its held credits released and its workspace told.
 *
 * STORED WITHOUT A MIGRATION, as the administrators' per-website number
 * settings are (lib/publishing/daily-cap.ts "articles_per_day:<id>"): one
 * credit_settings row `backlink_exchange:<websiteId>`, value 1 for on, 0 for
 * off. NO ROW IS ON (EXCHANGE_DEFAULT_ON): every website that never chose is
 * in, existing ones too, with no data written; a stored 0 - the owner
 * switched it off, or left the Partner Network (network-settings.ts
 * setParticipation) - stays off.
 */
export const EXCHANGE_PREFIX = "backlink_exchange:";

/** What a website that never chose gets (client, 2026-12-04). */
export const EXCHANGE_DEFAULT_ON = true;

export const exchangeKey = (websiteId: string) => `${EXCHANGE_PREFIX}${websiteId}`;

/** Whether this website's Backlink Exchange is on: its stored choice, or EXCHANGE_DEFAULT_ON when it made none. */
export async function backlinkExchangeOn(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  const [row] = await executor
    .select({ value: creditSettings.value })
    .from(creditSettings)
    .where(eq(creditSettings.key, exchangeKey(websiteId)))
    .limit(1);
  return row ? row.value > 0 : EXCHANGE_DEFAULT_ON;
}

/**
 * The same test inside a query, for the website id in `websiteIdColumn`:
 * on unless an OFF is stored. A null id - a host website that was deleted
 * (placements.host_website_id is set null) - is OFF: nothing would ever
 * write its link.
 */
export function backlinkExchangeOnSql(websiteIdColumn: SQLWrapper): SQL<boolean> {
  if (!EXCHANGE_DEFAULT_ON) {
    return sql<boolean>`exists (
      select 1 from ${creditSettings} cs
      where cs.key = ${EXCHANGE_PREFIX} || (${websiteIdColumn})::text and cs.value > 0
    )`;
  }
  return sql<boolean>`((${websiteIdColumn}) is not null and not exists (
    select 1 from ${creditSettings} cs
    where cs.key = ${EXCHANGE_PREFIX} || (${websiteIdColumn})::text and cs.value <= 0
  ))`;
}

/** Stores the choice (1 on, 0 off). The caller has checked who may change it. */
export async function writeBacklinkExchange(websiteId: string, on: boolean, updatedBy: string | null, executor: Executor = db): Promise<void> {
  const now = new Date();
  await executor
    .insert(creditSettings)
    .values({ key: exchangeKey(websiteId), value: on ? 1 : 0, updatedBy, updatedAt: now })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value: on ? 1 : 0, updatedBy, updatedAt: now } });
}
