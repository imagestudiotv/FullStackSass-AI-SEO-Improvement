import { and, desc, eq, gte, sql as raw } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { ADMIN_PAGE_SIZE, type Page } from "@/lib/admin/shared";
import { db } from "@/lib/db";
import type * as schema from "@/lib/db/schema";
import { adminAuditLog } from "@/lib/db/schema";
import type { PartnerAuditAction } from "@/lib/partners/application/contracts/commands";

/**
 * Recording what an administrator did.
 *
 * Every admin action that changes something calls this. Reads do not: a log
 * of who looked at what would bury the entries that matter under noise.
 *
 * Unlike notifications, this is NOT best effort. notify() swallows its own
 * failure because a missing courtesy message is better than a failed article;
 * here the write IS part of the action. An operator who refunds money and
 * leaves no trace has done something worse than not refunding, so the caller
 * writes the log first and only then performs the irreversible half.
 */

export type AdminAction =
  | "payment.refunded"
  /** A refund with no confirmed outcome, asked of the provider again with the same key (lib/admin/operations.ts). */
  | "payment.refund_checked"
  | "credits.adjusted"
  | "organization.limits_changed"
  | "organization.deactivated"
  | "organization.reactivated"
  | "article.updated"
  | "article.deleted"
  | "user.deleted"
  | "organization.deleted"
  | "website.deleted"
  /* Articles per day for one website (lib/admin/daily-limits.ts). */
  | "website.articles_per_day_changed"
  /* "Index with SpeedyIndex" for a Free website (lib/admin/indexing-override.ts). */
  | "website.speedyindex_override_changed"
  | "website.free_started_by_admin"
  /* "Write anyway": extra AI budget for today past a Free website's limit (lib/admin/write-anyway.ts). */
  | "article.write_anyway"
  | "website.free_budget_granted"
  /* A failed site analysis (lib/admin/failed-analysis-actions.ts). */
  | "website.analysis_retried"
  | "website.analysis_failure_dismissed"
  /* A website's first content plan, started again (lib/admin/first-plan-retry.ts). */
  | "website.first_plan_retried"
  | "pipeline.repeated_failure_alert"
  /* A failed article cleared from the admin badge and overview (lib/admin/failed-articles-actions.ts). */
  | "article.failure_dismissed"
  /* The managed Partner Network (lib/backlinks/managed.ts). */
  | "network.placement_added"
  | "network.placement_removed"
  | "network.placement_credits"
  | "network.article_approved"
  | "network.article_reopened"
  | "network.article_edited"
  /* RepGet's own blog (lib/admin/blog.ts). */
  | "blog.post_created"
  | "blog.post_saved"
  | "blog.post_published"
  | "blog.post_unpublished"
  | "blog.post_deleted"
  | "blog.category_created"
  | "blog.category_saved"
  | "blog.category_deleted"
  | "blog.placement_published"
  | "blog.placement_declined"
  | "blog.placement_reopened"
  | "blog.image_deleted"
  | "blog.translation_created"
  | "blog.translations_queued"
  /* Readers' comments on the blog (lib/admin/blog-comments.ts). */
  | "blog.comment_removed"
  | "blog.comment_restored"
  /* The Network (lib/club, Admin -> Growth Club). */
  | "club.post_removed"
  | "club.post_restored"
  /* A spam profile taken out of the Network (Explore X) and put back (Admin -> Growth Club). */
  | "club.profile_removed"
  | "club.profile_restored"
  | "club.backfill_requested"
  /* The Network's paid side (lib/admin/growth-club-pay.ts). */
  | "club.request_updated"
  | "club.promotion_cancelled"
  | "club.promo_credits_granted"
  | "club.editorial_award_granted"
  // "Business of the week" (until 19 Dec 2026; past entries keep their names).
  | "club.weekly_business_chosen"
  | "club.weekly_business_cleared"
  // "Top posts": the posts shown first on the Community Feed (lib/admin/growth-club-top-posts.ts).
  | "club.top_posts_changed"
  // Members' collections on Business Discovery (until 19 Dec 2026; past entries keep their names).
  | "club.collection_removed"
  | "club.collection_restored"
  // Network wave 2 (engagement): comment moderation.
  | "club.comment_removed"
  | "club.comment_restored"
  // The profile's feedback moderation (lib/admin/growth-club-feedback.ts).
  | "club.feedback_removed"
  | "club.feedback_restored"
  /* RepGet's blog profiles (lib/admin/blog-profiles.ts). */
  | "blog.profile_created"
  | "blog.profile_saved"
  /* The blog autopilot (lib/admin/blog-autopilot.ts). */
  | "blog.autopilot_settings_saved"
  | "blog.autopilot_topics_added"
  | "blog.autopilot_topic_saved"
  | "blog.autopilot_topic_deleted"
  | "blog.autopilot_run_started"
  /* The new blog writer's rewrites of existing posts (lib/blog/rewrite/store.ts). */
  | "blog.rewrite_started"
  | "blog.rewrite_stopped"
  | "blog.rewrite_applied"
  | "blog.rewrite_discarded"
  | "blog.rewrite_restored"
  /* Feedback from customers and visitors (lib/admin/feedback.ts). */
  | "feedback.status_changed"
  | "feedback.marked_all_read"
  | "feedback.replied"
  | "feedback.deleted"
  | "testimonial.created"
  | "testimonial.saved"
  | "testimonial.published"
  | "testimonial.unpublished"
  | "testimonial.deleted"
  /* Success stories (lib/admin/success-stories.ts). */
  | "success_story.created"
  | "success_story.saved"
  | "success_story.published"
  | "success_story.unpublished"
  | "success_story.deleted"
  /* Image Studio's case study: figures, dates and monthly updates (lib/admin/image-studio-story.ts). */
  | "success_story.image_studio_saved"
  | "success_story.image_studio_text_saved"
  | "success_story.image_studio_report_saved"
  | "success_story.update_created"
  | "success_story.update_saved"
  | "success_story.update_deleted"
  /* Operations (lib/admin/operations.ts). */
  | "platform.control_changed"
  /* The most a service may cost a day and a month (lib/admin/spending.ts). */
  | "spending.limit_changed"
  | "publication.dispatch_resolved"
  | "authority.collection_requested"
  | "valuation.policy_published"
  /* What credits buy (lib/admin/credits.ts). */
  | "credits.settings_saved"
  /* The Free plan's launch cap (lib/admin/free-plan.ts). */
  | "free_plan.cap_changed"
  /* The "First article" switches on Admin -> Websites (lib/admin/first-article-settings.ts). */
  | "first_article.setting_changed"
  /* RepGet emailed the team that a new website's first content plan gave up (lib/keywords/first-plan-alert.ts). */
  | "first_plan.gave_up_alert"
  /* The bar under the public site's menu (lib/admin/site-banner.ts). */
  | "site.banner_saved"
  /* The logos under the homepage's hero (lib/admin/trusted-logos.ts). */
  | "site.trusted_logos_saved"
  /* The free tools' switches and daily AI caps (lib/admin/free-tools.ts). */
  | "free_tool.switched"
  | "free_tool.cap_changed"
  /* Earn Credits claims (lib/earn/admin.ts). */
  | "earn.approved"
  | "earn.declined"
  /* Website projects (lib/website-projects/admin.ts). */
  | "website_project.quoted"
  | "website_project.declined"
  | "website_project.fulfilled"
  | "website_project.stage"
  | "website_project.assigned"
  /* Service orders delivered by hand (lib/admin/service-orders.ts). */
  | "service_order.delivered"
  /* Email broadcasts (lib/admin/broadcasts.ts, lib/broadcasts). */
  | "broadcast.saved"
  | "broadcast.deleted"
  | "broadcast.test_sent"
  | "broadcast.scheduled"
  | "broadcast.sent"
  | "broadcast.returned"
  | "broadcast.cancelled"
  /* Website improvement opportunities (lib/opportunities/admin-actions.ts). */
  | "opportunity.regenerated"
  | "opportunity.suppressed"
  | "opportunity.unsuppressed"
  | "opportunity.marked_fixed"
  | "opportunity.settings_saved"
  | "opportunity.scans_started"
  /* The monthly banner (lib/monthly-banner/admin.ts; 22 Dec 2026): this month's banners queued now, a test sent to the admin. */
  | "monthly_banner.run_now"
  | "monthly_banner.test_sent"
  /* Backlink matching v2 (lib/backlinks/v2, Dec 12 ticket). */
  | "network.matching_settings_changed"
  | "network.profiles_recomputed"
  | "network.replacement_dismissed"
  /* The cash partner program (lib/partners). */
  | PartnerAuditAction
  /* The Free 3-article flow's Admin switch (lib/admin/free-plan.ts, 12 Dec 2026). */
  | "free_plan.flow_changed"
  /* "Made with RepGet": RepGet's own articles on its blog (lib/blog/made-with, lib/admin/blog-made-with.ts; 17 Dec 2026). */
  | "blog.own_article_posted"
  | "blog.own_article_skipped"
  | "blog.own_article_restored"
  /* "Mark as published" in Admin -> Articles, and its undo (lib/admin/mark-published.ts; 17 Dec 2026). */
  | "article.marked_published"
  | "article.marked_unpublished"
  /* RepGet Impact: an administrator's work in a project (lib/impact/manage.ts, lib/impact/admin.ts; 20 Dec 2026). */
  | "impact.project_changed"
  | "impact.project_deleted"
  | "impact.project_removed"
  | "impact.project_restored"
  | "impact.project_featured"
  | "impact.project_sample"
  /* Admin -> Free Grow: a period given or stopped, and the month's limit for points (lib/admin/free-grow.ts; 19 Dec 2026). */
  | "free_grow.given"
  | "free_grow.stopped"
  | "free_grow.limit_changed";

export type AuditEntry = {
  actorEmail: string;
  action: AdminAction;
  /** "payment", "organization", "article", "user". */
  targetType: string;
  targetId?: string | null;
  organizationId?: string | null;
  /** One line a human can read months later. Written for a person. */
  summary: string;
  detail?: Record<string, unknown> | null;
};

/** Anything that can insert: the shared client, or an open transaction. */
type AuditWriter = Pick<PgDatabase<PgQueryResultHKT, typeof schema>, "insert">;

/**
 * Writes one entry. Throws on failure, deliberately — see above.
 *
 * Pass `writer` to write inside a transaction, so the entry commits or rolls
 * back together with the change it records.
 */
export async function recordAdminAction(
  entry: AuditEntry,
  writer: AuditWriter = db,
): Promise<void> {
  await writer.insert(adminAuditLog).values({
    actorEmail: entry.actorEmail,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    organizationId: entry.organizationId ?? null,
    summary: entry.summary.slice(0, 500),
    detail: entry.detail ?? null,
  });
}

export type AuditRow = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  organizationId: string | null;
  summary: string;
  createdAt: Date;
};

/**
 * Entries, newest first, one page at a time.
 *
 * This took a bare limit(100) and returned an array, the same silent
 * truncation every other admin list was fixed for — and it matters most here.
 * An operator checking whether a refund was issued reads this page; an entry
 * that exists but is past the hundredth row tells them it never happened.
 *
 * Filterable by actor and by action, because the questions asked of an audit
 * log are "what did this person do" and "show me every refund", and neither
 * is answerable by scrolling.
 */
export async function listAdminActions(
  options: {
    page?: number;
    organizationId?: string;
    actor?: string;
    action?: string;
    since?: Date | null;
  } = {},
): Promise<Page<AuditRow>> {
  const conditions = [];

  if (options.organizationId) {
    conditions.push(eq(adminAuditLog.organizationId, options.organizationId));
  }
  if (options.actor && options.actor !== "all") {
    conditions.push(eq(adminAuditLog.actorEmail, options.actor));
  }
  if (options.action && options.action !== "all") {
    conditions.push(eq(adminAuditLog.action, options.action));
  }
  if (options.since) {
    conditions.push(gte(adminAuditLog.createdAt, options.since));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const page = options.page ?? 1;

  const [counted] = await db
    .select({ n: raw<number>`count(*)::int` })
    .from(adminAuditLog)
    .where(where);

  const rows = await db
    .select({
      id: adminAuditLog.id,
      actorEmail: adminAuditLog.actorEmail,
      action: adminAuditLog.action,
      targetType: adminAuditLog.targetType,
      targetId: adminAuditLog.targetId,
      organizationId: adminAuditLog.organizationId,
      summary: adminAuditLog.summary,
      createdAt: adminAuditLog.createdAt,
    })
    .from(adminAuditLog)
    .where(where)
    .orderBy(desc(adminAuditLog.createdAt))
    .limit(ADMIN_PAGE_SIZE)
    .offset((page - 1) * ADMIN_PAGE_SIZE);

  return { rows, total: counted?.n ?? 0, page, pageSize: ADMIN_PAGE_SIZE };
}

/**
 * Who has ever appeared in the log, for the actor filter.
 *
 * Read from the log itself rather than from ADMIN_EMAILS: the allowlist is
 * who can act now, while this is who did act — someone removed from the
 * allowlist still has entries, and filtering by them must stay possible.
 */
export async function listAuditActors(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ email: adminAuditLog.actorEmail })
    .from(adminAuditLog)
    .orderBy(adminAuditLog.actorEmail);
  return rows.map((row) => row.email);
}
