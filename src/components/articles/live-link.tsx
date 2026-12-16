import { and, desc, eq, sql } from "drizzle-orm";

import { takenOfflineSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articleIndexing, articles } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { fillLiveLink, LIVE_LINK_COPY } from "@/lib/i18n/live-link";
import { LIVE_CHECK_STATUSES } from "@/lib/indexing/live-check";
import { sendsToGoogle } from "@/lib/indexing/run";

import { LiveLinkForm } from "./live-link-form";

/** How long "Found it" stays after an article is found live, unless its indexing line takes over. */
const FOUND_SHOWN_MS = 24 * 3_600_000;

/**
 * "Published it yourself? Paste the link" (client, 2026-12-08), on a
 * delivered article RepGet does not know to be live: the customer published
 * it by hand (a WordPress draft, or a site that is not connected) and gives
 * its address (lib/indexing/live-link-actions.ts).
 *
 * Once the article is known to be live - from the link, or the daily check
 * (lib/indexing/live-check.ts) - the card says where it was found, until the
 * Google indexing line (indexing-status.tsx) has something to say, for a day
 * at most. Nothing for an article live before, still being written, failed,
 * or for a viewer. `websiteId` is the site the page already checked access to.
 */
export async function ArticleLiveLink({
  websiteId,
  articleId,
  domain,
  canEdit,
  locale,
  now = new Date(),
}: {
  websiteId: string;
  articleId: string;
  domain: string;
  canEdit: boolean;
  locale: Locale;
  now?: Date;
}) {
  if (!canEdit) return null;
  const [row] = await db
    .select({
      status: articles.status,
      firstLiveAt: articles.firstLiveAt,
      publishedUrl: articles.publishedUrl,
      takenOffline: takenOfflineSql,
      hasBody: sql<boolean>`${articles.bodyHtml} is not null`,
    })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), eq(articles.id, articleId)))
    .limit(1);
  if (!row || !row.hasBody || !LIVE_CHECK_STATUSES.includes(row.status)) return null;

  let found: { url: string; sendsToGoogle: boolean } | null = null;
  // Taken offline by a later delivery: not live, so the link may be pasted again.
  if (row.firstLiveAt && !row.takenOffline) {
    const recent = now.getTime() - row.firstLiveAt.getTime() < FOUND_SHOWN_MS;
    const [latest] = await db
      .select({ status: articleIndexing.status })
      .from(articleIndexing)
      .where(and(eq(articleIndexing.websiteId, websiteId), eq(articleIndexing.articleId, articleId)))
      .orderBy(desc(articleIndexing.createdAt))
      .limit(1);
    const indexingSays = latest !== undefined && latest.status !== "skipped";
    if (!recent || indexingSays || !row.publishedUrl) return null;
    found = { url: row.publishedUrl, sendsToGoogle: await sendsToGoogle(websiteId).catch(() => false) };
  }

  const copy = LIVE_LINK_COPY[locale];
  return (
    <section className="mb-6 rounded-xl border bg-card p-5 text-card-foreground" aria-labelledby="live-link-heading">
      <h2 id="live-link-heading" className="font-semibold">
        {copy.heading}
      </h2>
      {found ? null : <p className="mt-1 text-sm text-muted-foreground">{copy.help}</p>}
      <LiveLinkForm
        websiteId={websiteId}
        articleId={articleId}
        domain={domain}
        found={found}
        copy={{ ...copy, placeholder: fillLiveLink(copy.placeholder, { domain }) }}
      />
    </section>
  );
}
