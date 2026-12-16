import "server-only";

import { and, eq, isNull, notExists, sql } from "drizzle-orm";
import { cache } from "react";

import { heldFromCustomerSql, reviewHashSql, takenOfflineSql, twoStepOffSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, calendarItems, keywords } from "@/lib/db/schema";
import { PREPARING_TITLE } from "@/lib/i18n/article-delivery";

import {
  emptyCounts,
  queueStateOf,
  READY_STATES,
  readyCount,
  sortQueue,
  type PublishingQueue,
  type QueueArticle,
} from "./publishing-queue-state";

/**
 * Every article of one website in the publishing centre's words
 * (publishing-queue-state.ts), with the counts and the next ones to act on.
 *
 * READ ONLY, and for a website the caller has already been authorised for
 * (requireWebsitePage / requireWebsite): it takes the id as given.
 *
 * Translations are left out - they follow their original - and so is a held
 * article's working copy: its title is the stored revision's, the customer's
 * own plan row, or the preparing marker, as everywhere else.
 *
 * Cached per request (React cache): the app layout reads it for the menu count
 * on every page, and Home and Planned Articles read it again for their cards.
 */
export const loadPublishingQueue = cache(readPublishingQueue);

async function readPublishingQueue(websiteId: string): Promise<PublishingQueue> {
  const [rows, planned] = await Promise.all([
    db
      .select({
        id: articles.id,
        title: articles.title,
        status: articles.status,
        reviewStatus: articles.reviewStatus,
        approvedAt: articles.reviewApprovedAt,
        createdAt: articles.createdAt,
        publishedUrl: articles.publishedUrl,
        firstLiveAt: articles.firstLiveAt,
        takenOffline: takenOfflineSql,
        researchHeld: sql<boolean>`${articles.researchReviewRequired} and ${articles.researchApprovedHash} is distinct from ${reviewHashSql}`,
        twoStep: sql<boolean>`not ${twoStepOffSql}`,
        held: heldFromCustomerSql,
        storedTitle: sql<string | null>`${articles.approvedRevision} ->> 'title'`,
        plannedTitle: calendarItems.title,
        plannedFor: calendarItems.scheduledFor,
        volume: keywords.volume,
      })
      .from(articles)
      .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
      .leftJoin(keywords, and(eq(keywords.websiteId, articles.websiteId), eq(keywords.term, articles.targetKeyword)))
      .where(and(eq(articles.websiteId, websiteId), isNull(articles.translationOf))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(calendarItems)
      .where(
        and(
          eq(calendarItems.websiteId, websiteId),
          notExists(db.select({ one: sql`1` }).from(articles).where(eq(articles.calendarItemId, calendarItems.id))),
        ),
      ),
  ]);

  const counts = emptyCounts();
  const byArticle: PublishingQueue["byArticle"] = {};
  const actionable: QueueArticle[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    // A keyword term can match twice only through bad data; one row per article.
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const state = queueStateOf({ ...row, hasStored: row.storedTitle !== null });
    counts[state] += 1;
    byArticle[row.id] = state;
    if (READY_STATES.includes(state)) {
      actionable.push({
        id: row.id,
        title: row.held ? (row.storedTitle ?? row.plannedTitle ?? PREPARING_TITLE) : row.title,
        state,
        plannedDay: row.plannedFor ? row.plannedFor.toISOString().slice(0, 10) : null,
        volume: row.volume ?? null,
        readyAt: (row.approvedAt ?? row.createdAt).toISOString(),
      });
    }
  }
  counts.planned = planned[0]?.count ?? 0;
  actionable.sort(sortQueue);

  return {
    counts,
    ready: readyCount(counts),
    written: seen.size,
    next: actionable,
    byArticle,
  };
}
