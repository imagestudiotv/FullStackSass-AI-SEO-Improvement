import { db } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Writing a notification.
 *
 * Split from the read path deliberately: this is called from Inngest jobs,
 * which must never import a "use server" module — Next would try to treat its
 * exports as server actions.
 *
 * Every call is best-effort. A notification is a courtesy, and failing an
 * article generation because we could not tell someone about it would trade a
 * real product for a message about the product.
 */

/**
 * Kinds we raise. A union rather than a free string so a typo is a compile
 * error, and so the set stays reviewable in one place.
 */
export type NotificationType =
  | "article.ready"
  | "article.failed"
  | "article.published"
  /** Google indexed a published article (lib/indexing). */
  | "article.indexed"
  /** Scheduled writing stopped because the plan's articles are used up. */
  | "articles.limit_reached"
  /** Free articles through PayPal all written: the plan waits for "Start your plan now" (lib/billing/end-free-trial.ts). */
  | "billing.free_articles_written"
  | "audit.ready"
  | "audit.failed"
  | "keywords.ready"
  | "keywords.failed"
  | "geo.ready"
  | "referral.rewarded"
  /** A referral reward taken back after the referred payment was refunded in full. */
  | "referral.reversed"
  /** An Earn Credits claim approved (credits added) or declined (lib/earn/admin.ts). */
  | "earn.approved"
  | "earn.declined"
  | "addon.purchased"
  /** A delayed payment for credits failed: nothing was added. */
  | "addon.payment_failed"
  /** A website project moving along (lib/website-projects). */
  | "website.quote_requested"
  | "website.quote_ready"
  | "website.paid"
  | "website.fulfilled"
  | "website.declined"
  /** The website team wrote in the project's conversation, or shared a file. */
  | "website.message"
  /** The website team sent a quote, asked for a review, shared progress, moved the stage or completed the project. */
  | "website.update"
  /** A WordPress site this workspace published to was connected to another RepGet website. */
  | "plugin.moved"
  /** A network backlink was found marked nofollow/sponsored/ugc on its live page. */
  | "backlink.nofollow"
  /** Backlink requests that waited too long for an automatic host: closed, their held credits free again (lib/backlinks/stalled.ts). */
  | "backlink.released"
  /** The Free 3-article flow: a written Free article waits to be published (lib/plans/free-flow.ts). */
  | "free_flow.article_waiting"
  /** The Free 3-article flow: the free articles are written; tomorrow's locked article, unlock to publish. */
  | "free_flow.unlock_next"
  /** RepGet found a website improvement to offer, or saw one already done (lib/opportunities). */
  | "website.opportunity"
  | "website.opportunity_fixed";

export type NewNotification = {
  organizationId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** Relative path inside the app. */
  href?: string | null;
  /** Who triggered the work, when known. */
  userId?: string | null;
};

/** Anything that can insert: the app's db, or a transaction its caller passes on purpose. */
type Writer = Pick<Executor, "insert">;

/**
 * Writes a notification through `writer`, and throws if it cannot.
 *
 * NOT best-effort. For the rare caller whose notice must commit or roll back
 * with its own writes: it passes its transaction here explicitly (the
 * recovery after delivery, inngest/functions/generate-article.ts). The global
 * db is never enlisted in a transaction by itself. Everyone else calls
 * notify().
 */
export async function recordNotification(writer: Writer, input: NewNotification): Promise<void> {
  await writer.insert(notifications).values({
    organizationId: input.organizationId,
    userId: input.userId ?? null,
    type: input.type,
    // Trimmed to keep a runaway error message out of the UI.
    title: input.title.slice(0, 200),
    body: input.body?.slice(0, 500) ?? null,
    href: input.href ?? null,
  });
}

/**
 * Records a notification, swallowing any failure.
 *
 * Returns whether it was written, so a caller that genuinely cares can check,
 * while the common case ignores it.
 */
export async function notify(input: NewNotification): Promise<boolean> {
  try {
    await recordNotification(db, input);
    return true;
  } catch (error) {
    /**
     * Logged, not thrown. This runs inside jobs whose real work has already
     * succeeded; throwing here would mark a completed article as failed.
     */
    console.error("[notifications] could not record notification", error);
    return false;
  }
}
