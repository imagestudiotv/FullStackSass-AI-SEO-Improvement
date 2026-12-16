import "server-only";

import { sql } from "drizzle-orm";

import { emptyArticleCounts, isArticleFact, type ArticleCounts } from "@/lib/admin/article-state";
import { liveOnSiteAs } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { LIVE_LOOKUP_FAILED } from "@/lib/indexing/live-check";

/**
 * Where each article of a website stands, for Admin -> Websites: one state per
 * article, so the states add up to the count beside them. Read from what
 * RepGet already keeps; changes nothing.
 *
 *  - "live" is the one rule every other screen reads (lib/articles/review.ts).
 *    An address alone is not it: WordPress gives a draft one too.
 *  - What the website stored of the last delivery says draft, scheduled or
 *    taken back. Where it never said, the state is "unconfirmed", not "draft".
 *  - Deleted articles are counted from the allowance ledger, as everywhere
 *    (deletedArticlesSql, lib/articles/pace.ts); the administrators' log says
 *    which of them the team deleted. Ids only: no deleted text is read.
 *
 * Not a "use server" module: for pages that have called requireAdmin.
 */
export type WebsiteArticleFacts = {
  counts: ArticleCounts;
  /** Of the articles written and deleted since, those the team deleted from the review queue. */
  deletedByTeam: number;
  /** The last daily look at the website got no answer: whether an article is live there is unknown. */
  lookupFailed: boolean;
};

/** The daily check runs once a day: a failure older than this has been followed by a check that worked. */
const LOOKUP_FAILED_HOURS = 30;

const rowsOf = (result: unknown) => (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as Record<string, unknown>[];

export async function websiteArticleFacts(websiteIds: string[], now: Date = new Date()): Promise<Map<string, WebsiteArticleFacts>> {
  const facts = new Map<string, WebsiteArticleFacts>(
    websiteIds.map((id) => [id, { counts: emptyArticleCounts(), deletedByTeam: 0, lookupFailed: false }]),
  );
  if (websiteIds.length === 0) return facts;
  const ids = sql.join(websiteIds.map((id) => sql`${id}`), sql`, `);

  const [states, byTeam, failedLookups] = await Promise.all([
    db.execute(sql`
      select a.website_id::text as website_id, (case
          when ${liveOnSiteAs("a")} then 'live'
          when a.status = 'queued' then 'queued'
          when a.status = 'generating' then 'writing'
          when a.status = 'failed' then 'failed'
          when a.body_html is null then 'empty'
          when a.review_status = 'pending' then 'held'
          when sent.id is null and logged.id is null and a.published_url is null then 'ready'
          when coalesce(sent.remote_status, logged.remote_status) in ('draft', 'pending', 'auto-draft') then 'draft'
          when coalesce(sent.remote_status, logged.remote_status) = 'future' then 'scheduled'
          when coalesce(sent.remote_status, logged.remote_status) in ('trash', 'private') then 'offline'
          else 'unconfirmed'
        end) as fact, count(*)::int as n
      from articles a
      left join lateral (
        select pd.id, pd.remote_status from publication_dispatches pd
        where pd.article_id = a.id and pd.status = 'sent' and not pd.late
        order by pd.claimed_at desc limit 1
      ) sent on true
      left join lateral (
        select pl.id, pl.remote_status from publish_logs pl
        where pl.article_id = a.id and pl.status = 'published'
        order by pl.created_at desc limit 1
      ) logged on true
      where a.website_id::text in (${ids})
      group by 1, 2
    `),
    db.execute(sql`
      select substr(r.key, length('articles:') + 1) as website_id, count(distinct r.subject_id)::int as n
      from spend_reservations r
      where r.key in (${sql.join(websiteIds.map((id) => sql`${`articles:${id}`}`), sql`, `)}) and r.state = 'consumed'
        and not exists (select 1 from articles a where a.id::text = r.subject_id)
        and exists (select 1 from admin_audit_log l where l.action = 'article.deleted' and l.target_type = 'article' and l.target_id = r.subject_id)
      group by 1
    `),
    // On its own: a reading that fails costs this one hint, not the states.
    db
      .execute(sql`
        select distinct e.website_id::text as website_id from pipeline_events e
        where e.website_id::text in (${ids}) and e.code = ${LIVE_LOOKUP_FAILED}
          and e.created_at >= ${new Date(now.getTime() - LOOKUP_FAILED_HOURS * 3_600_000).toISOString()}::timestamp
      `)
      .catch((error) => {
        console.error("[admin] failed live checks could not be read", error);
        return [];
      }),
  ]);

  for (const row of rowsOf(states)) {
    const site = facts.get(String(row.website_id));
    if (site && isArticleFact(row.fact)) site.counts[row.fact] = Number(row.n);
  }
  for (const row of rowsOf(byTeam)) {
    const site = facts.get(String(row.website_id));
    if (site) site.deletedByTeam = Number(row.n);
  }
  for (const row of rowsOf(failedLookups)) {
    const site = facts.get(String(row.website_id));
    if (site) site.lookupFailed = true;
  }
  return facts;
}
