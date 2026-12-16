import "server-only";

import { and, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { queueJobOutcome } from "@/inngest/send";
import { plannedDayHasCome, twoStepArticles, type DraftRefusal } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { member, user } from "@/lib/db/auth-tables";
import { articles, calendarItems, integrationKeys, publicationDispatches, websites } from "@/lib/db/schema";
import { ARTICLE_DELIVERY, draftRefusalText, type ArticleDeliveryCopy } from "@/lib/i18n/article-delivery";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { emailFirstArticleReady } from "@/lib/email/lifecycle-triggers";
import { notify } from "@/lib/notifications/create";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { nudgePluginIfDue } from "@/lib/plugin/sync";
import { PUBLISHING_KINDS } from "@/lib/publishing/kinds";
import {
  automaticStatus,
  FIRST_ARTICLE_STATUS,
  hasConnectedIntegration,
  pendingFirstArticle,
} from "@/lib/publishing/policy";

/**
 * What happens the moment the RepGet team approves an article.
 *
 * Delivery then follows the customer's own publishing mode and planned day,
 * exactly as an unreviewed article's would:
 *
 *  - the website's first article (policy.ts) goes out now - live, as the
 *    first article always does - but only once its planned DAY has come;
 *  - "review" mode (auto-publish off): nothing is sent; the customer's
 *    Publish press now works;
 *  - "draft" or "live" mode: sent now if its planned day has come; before
 *    that, the daily release sends it on the day.
 *
 * APPROVED LATE: an article approved after its planned day is released at
 * once. The calendar keeps the original date - nothing is rewritten to make
 * the schedule look kept.
 *
 * Sends go through the durable job queue with an id tied to this approval's
 * version, so a retried approval cannot queue two publishes. The publish job
 * re-checks the gate itself before sending anything. NONE of this can undo the
 * approval: when the job could not be written down ("not_queued") the article
 * stays approved and due, the daily release tries it again by itself, and the
 * customer's Publish press works.
 *
 * UNDER THE TWO-STEP FLOW (lib/publishing/controls.ts) the first-article line
 * above does not apply: pendingFirstArticle finds nothing, so a first article
 * follows the same three modes. An article already on the website is only ever
 * updated by the customer's press: an approval never republishes a post.
 */
export type ReleaseOutcome =
  /** The publish job is sent, or written down and sent as soon as the queue takes it. */
  | "queued"
  /** The publish job could not be written down: nothing is on its way. */
  | "not_queued"
  /** The WordPress plugin ran its check, or already has this article. Not a claim that it is live. */
  | "plugin"
  /** A plugin is connected but could not be asked now: it collects the article at its own next check. */
  | "plugin_waiting"
  /** A plugin is connected and has nothing of this website to collect now. */
  | "plugin_nothing_due"
  | "waiting_for_day"
  | "customer_publishes"
  | "nothing_connected";

/** On its way to the website now: the result (live, or why not) is the customer's next message. */
const GOING_OUT: readonly ReleaseOutcome[] = ["queued", "plugin"];

/** How far back a hand-over of this article counts as the answer to this approval. */
const JUST_COLLECTED_MS = 2 * 60 * 1000;

export async function releaseAfterApproval(articleId: string): Promise<ReleaseOutcome> {
  const [row] = await db
    .select({
      id: articles.id,
      websiteId: articles.websiteId,
      reviewVersion: articles.reviewVersion,
      scheduledFor: calendarItems.scheduledFor,
      organizationId: websites.organizationId,
      autoPublish: websites.autoPublish,
      publishAs: websites.publishAs,
      publishedUrl: articles.publishedUrl,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!row) return "nothing_connected";
  if (row.publishedUrl && (await twoStepArticles())) return "customer_publishes";

  const first = await pendingFirstArticle(row.websiteId);
  let status: "publish" | "draft";
  if (first?.id === row.id) {
    status = FIRST_ARTICLE_STATUS;
  } else if (!row.autoPublish) {
    return "customer_publishes";
  } else if (!plannedDayHasCome(row.scheduledFor)) {
    return "waiting_for_day";
  } else {
    status = automaticStatus(row);
  }

  if (await hasConnectedIntegration(row.websiteId)) {
    const outcome = await queueJobOutcome({
      id: `article-approved:${row.id}:${row.reviewVersion}`,
      name: "article/publish.requested",
      data: { articleId: row.id, websiteId: row.websiteId, organizationId: row.organizationId, status, trigger: "approval" },
    });
    if (outcome !== "not_recorded") return "queued";
    await recordPipelineEvent({
      stage: "delivery", code: "publish_job_not_recorded", level: "error",
      websiteId: row.websiteId, articleId: row.id, dedupeKey: `${row.id}:${row.reviewVersion}:delivery:publish_job_not_recorded`,
    });
    return "not_queued";
  }
  /*
    No CMS and no plugin: nothing will collect it. Without this a website that
    connected nothing came out as "plugin", so the first-article email said
    "being published on your website now" and the ready notification was skipped (2026-12-05).
  */
  if (!(await hasPluginKey(row.websiteId))) return "nothing_connected";
  // WordPress plugin sites pull: ask it to collect now (it only receives due articles).
  const nudged = await nudgePluginIfDue(row.websiteId);
  if (nudged === "no-key") return "nothing_connected";
  if (nudged === "synced") return "plugin";
  // Its own check may have been quicker than the question, or the answer got lost on the way back.
  if (await justCollected(row.id)) return "plugin";
  return nudged === "nothing-due" ? "plugin_nothing_due" : "plugin_waiting";
}

/** The plugin has taken this article in the last moments: handed over, or already reported. */
async function justCollected(articleId: string): Promise<boolean> {
  const [taken] = await db
    .select({ id: publicationDispatches.id })
    .from(publicationDispatches)
    .where(
      and(
        eq(publicationDispatches.articleId, articleId),
        eq(publicationDispatches.channel, "plugin"),
        inArray(publicationDispatches.status, ["in_flight", "sent"]),
        gte(publicationDispatches.claimedAt, new Date(Date.now() - JUST_COLLECTED_MS)),
      ),
    )
    .limit(1);
  return Boolean(taken);
}

/** A WordPress plugin has connected with a key still valid (the same test as notifyReady's "connected"). */
async function hasPluginKey(websiteId: string): Promise<boolean> {
  const [key] = await db
    .select({ id: integrationKeys.id })
    .from(integrationKeys)
    .where(and(eq(integrationKeys.websiteId, websiteId), isNull(integrationKeys.revokedAt), isNotNull(integrationKeys.lastUsedAt)))
    .limit(1);
  return Boolean(key);
}

/** Notifications are stored once, for everyone in the workspace, in its owner's language. */
/** The workspace owner's language, for a notice written by a job. */
export async function ownerLanguage(organizationId: string): Promise<Locale> {
  const [owner] = await db
    .select({ locale: user.locale })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, "owner")))
    .limit(1);
  return owner?.locale && isLocale(owner.locale) ? owner.locale : DEFAULT_LOCALE;
}

async function ownerCopy(organizationId: string): Promise<ArticleDeliveryCopy> {
  return ARTICLE_DELIVERY[await ownerLanguage(organizationId)];
}

/** The plugin would not publish a draft somebody pressed Publish on: what happened, and what to do. Never fails the report. */
export async function notifyDraftRefused(input: { organizationId: string; href: string; title: string; refusal: DraftRefusal }): Promise<void> {
  try {
    const copy = await ownerCopy(input.organizationId);
    await notify({
      organizationId: input.organizationId,
      type: "article.failed",
      title: copy.notifyNotPublished,
      body: `${input.title}. ${draftRefusalText(input.refusal, copy)}`,
      href: input.href,
    });
  } catch (error) {
    console.error("[release] the draft refusal notification failed", error);
  }
}

/**
 * The one "ready" notification after the team's approval, sent when the
 * customer has something to do or to expect: they publish it, it waits for its
 * planned day (Publish now sends it sooner), their website is not connected
 * yet, or it could not be sent or collected just now. One approval is one message: approving twice is refused
 * (approveArticle), and an article going out right now tells them when it is
 * live or if it failed (the publish job). Never fails the approval.
 *
 * With the two-step flow on AND off (client, 2026-12-04: nothing told
 * customers an approved article was ready, so nobody published it). It used to
 * be sent under the flow only, so with the flow off a team-approved article
 * waiting for its planned day said nothing at all. The flow-off first-article
 * auto-release does not call this: the generation job's own message covers it
 * (lib/articles/first-article-release.ts).
 */
export async function notifyReady(articleId: string, release: ReleaseOutcome): Promise<void> {
  // The website's first article, by email, with the flow on or off: the team's approval is when it can be read and published. Never throws.
  const goingOut = GOING_OUT.includes(release);
  await emailFirstArticleReady({ articleId, publishing: goingOut });
  if (goingOut) return;
  try {
    const [target] = await db
      .select({
        organizationId: websites.organizationId,
        websiteId: articles.websiteId,
        title: articles.title,
        publishedUrl: articles.publishedUrl,
        connected: sql<boolean>`exists (select 1 from integrations i where i.website_id = ${articles.websiteId}
            and i.status = 'connected' and i.kind in (${sql.join(PUBLISHING_KINDS.map((kind) => sql`${kind}`), sql`, `)}))
          or exists (select 1 from integration_keys k where k.website_id = ${articles.websiteId}
            and k.revoked_at is null and k.last_used_at is not null)`,
      })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .where(eq(articles.id, articleId))
      .limit(1);
    if (!target) return;
    const copy = await ownerCopy(target.organizationId);
    await notify({
      organizationId: target.organizationId,
      type: "article.ready",
      title: target.publishedUrl ? copy.notifyUpdate : copy.notifyReady,
      body: !target.connected
        ? format(copy.notifyConnect, { title: target.title })
        : release === "waiting_for_day"
          ? format(copy.notifyDay, { title: target.title })
          : target.title,
      href: `/websites/${target.websiteId}/articles/${articleId}`,
    });
  } catch (error) {
    console.error("[release] approved, but the ready notification failed", error);
  }
}
