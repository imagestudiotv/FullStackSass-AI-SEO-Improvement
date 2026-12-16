import { and, asc, eq, isNotNull, isNull, lte, notInArray, or, sql as raw } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles, calendarItems, publishLogs, websites } from "@/lib/db/schema";
import { isFirstArticle } from "@/lib/publishing/policy";
import { liveOnSiteSql, notBeforePlannedSql, releasableSql, twoStepOffSql } from "@/lib/articles/review";
import { translationState } from "@/lib/articles/translation-source";
import { notFrozenSql } from "@/lib/publishing/controls";
import { notInFlightSql } from "@/lib/publishing/dispatch";

/** Approved (and still as approved: releasableSql) on its planned UTC day or after it. */
const approvedOnOrAfterPlannedDaySql = raw`(
  ${articles.reviewStatus} = 'approved'
  and ${articles.reviewApprovedAt} is not null
  and ${articles.reviewApprovedAt}::date >= ${calendarItems.scheduledFor}::date
)`;

/**
 * Articles the WordPress plugin should create now, for one website.
 *
 * Only articles that are DUE, with the post status to create them as.
 *
 * This used to hand over every written article that was not yet live, and
 * the plugin published each one on its next check - so articles written two
 * days ahead went live early, a site with auto-publish OFF published anyway,
 * and "Publish as: Draft" was ignored. The plugin must follow exactly the
 * rules the direct WordPress connection follows (see publishDueDrafts in
 * inngest/functions/scheduled-articles.ts):
 *
 *  - it is the website's FIRST article, which goes out as soon as it is
 *    written whatever the setting (lib/publishing/policy.ts), or
 *  - somebody pressed Publish on it (publish_requested), or
 *  - the site has auto-publish on AND the article's planned date has come -
 *    an article with no planned date is due as soon as it is written.
 *
 * The status comes from the Publish press, or else the site's "Publish as"
 * setting. Plugins before 1.3.2 ignore it and always publish live; they
 * still only receive due articles.
 *
 * A translation (lib/articles/translations.ts) is due by the same rules once
 * its original is live, and only to a plugin that files it under its
 * language (`translations`: 1.9.0+, pluginTranslates) - an older one would
 * publish it as one more post in the site's main language. Left out of the
 * query, not skipped after it, so it never takes a batch place it cannot use.
 * One whose original was edited since waits for its new translation
 * (translationState), and leaves its place in the batch to the next article.
 */
export async function dueArticlesForPlugin(
  websiteId: string,
  limit: number,
  now: Date = new Date(),
  options: { translations?: boolean; updates?: boolean } = {},
) {
  const waiting: string[] = [];
  for (;;) {
    const due = await dueRows(websiteId, limit, now, options, waiting);
    const before = waiting.length;
    for (const row of due) {
      if (row.translationOf && (await translationState(db, { translationId: row.id, websiteId }))?.outdated) waiting.push(row.id);
    }
    // Each round leaves more of them out, so this ends.
    if (waiting.length === before) return due;
  }
}

function dueRows(websiteId: string, limit: number, now: Date, options: { translations?: boolean; updates?: boolean }, waiting: string[]) {
  return db
    .select({
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      bodyHtml: articles.bodyHtml,
      metaDescription: articles.metaDescription,
      imageUrl: articles.imageUrl,
      imageAlt: articles.imageAlt,
      translationOf: articles.translationOf,
      languageCode: articles.languageCode,
      publishRequested: articles.publishRequested,
      publishAs: websites.publishAs,
      autoPublish: websites.autoPublish,
      // Goes out live whatever the mode. See FIRST_ARTICLE_STATUS.
      isFirst: raw<boolean>`coalesce((${isFirstArticle}), false)`,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
    .where(
      and(
        eq(articles.websiteId, websiteId),
        waiting.length > 0 ? notInArray(articles.id, waiting) : undefined,
        /*
          Written but not yet live. A published row already has its post - except
          under the two-step flow, where a person's press goes to a plugin that
          can act on it (pluginUpdates): an approved update of a LIVE post
          updates the post it already has for this article, and a Publish press
          on a post held as a WordPress DRAFT publishes that post. The plugin
          decides that one on its own site, from the draft as it is by then, and
          overwrites nobody's work: the hand-over carries existingDraft
          (claimDispatch). Automatic sends never come through here.
        */
        or(
          and(eq(articles.status, "draft"), isNull(articles.publishedUrl)),
          options.updates
            ? and(
                isNotNull(articles.publishRequested),
                raw`not ${twoStepOffSql}`,
                or(liveOnSiteSql, and(eq(articles.publishRequested, "publish"), isNotNull(articles.publishedUrl))),
              )
            : undefined,
        ),
        // Never an article held for, or changed since, the RepGet team's
        // review - whatever else makes it due. See lib/articles/review.ts.
        releasableSql,
        /*
          Nothing while publishing is frozen, and not an article already
          handed to the plugin and not yet acknowledged (it is offered again
          only once that hand-over times out). The route still claims each
          article at the dispatch boundary; these just keep the feed honest.
        */
        notFrozenSql,
        notInFlightSql,
        options.translations
          ? raw`(${articles.translationOf} is null or exists (
              select 1 from ${articles} original
              where original.id = ${articles.translationOf} and original.published_url is not null
            ))`
          : isNull(articles.translationOf),
        or(
          // The first article: nothing sent for this site yet, and this is
          // its earliest article. Same rule as pendingFirstArticle - which
          // for a reviewed article also waits for its planned day.
          and(isFirstArticle, notBeforePlannedSql),
          isNotNull(articles.publishRequested),
          and(
            eq(websites.autoPublish, true),
            or(
              isNull(calendarItems.scheduledFor),
              lte(calendarItems.scheduledFor, now),
              /*
                Approved by the RepGet team on its planned day, or later:
                due at once, as the direct connection sends it at approval
                (releaseAfterApproval, lib/articles/release.ts). This waited
                for the day's time slot (09:00, 12:00 or 15:00 UTC) instead,
                so an article approved at 07:33 on its day stayed back, and
                "Check for articles now" found nothing (2026-10-03). An
                article approved before its day still goes at its slot.
              */
              approvedOnOrAfterPlannedDaySql,
            ),
          ),
        ),
      ),
    )
    // Oldest first: the queue should drain in the order it filled.
    .orderBy(asc(articles.createdAt))
    .limit(limit);
}

/**
 * The WordPress posts the plugin has created for a website, with the article
 * each one is. The plugin uses this to move them when the customer changes
 * which content type RepGet articles are published as (1.5.0+) - including
 * posts created before the plugin tagged them itself.
 *
 * Plugin publishes carry no integration id; direct CMS publishes do, and are
 * not the plugin's to move.
 */
export function pluginPostsForWebsite(websiteId: string) {
  return db
    .selectDistinct({
      articleId: publishLogs.articleId,
      postId: publishLogs.remoteId,
    })
    .from(publishLogs)
    .innerJoin(articles, eq(articles.id, publishLogs.articleId))
    .where(
      and(
        eq(articles.websiteId, websiteId),
        eq(publishLogs.status, "published"),
        isNull(publishLogs.integrationId),
        isNotNull(publishLogs.remoteId),
      ),
    )
    .limit(500);
}
