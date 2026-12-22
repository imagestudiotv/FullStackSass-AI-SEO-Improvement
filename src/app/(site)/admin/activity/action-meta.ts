import {
  Gift,
  Award,
  Building2,
  ChartNoAxesCombined,
  Coins,
  FileText,
  Gauge,
  Globe,
  Handshake,
  Mail,
  Megaphone,
  MessageSquare,
  Network,
  Newspaper,
  Quote,
  Receipt,
  ScrollText,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import type { AdminAction, AuditRow } from "@/lib/admin/audit";

/**
 * How the activity log names what happened.
 *
 * A Record over AdminAction, not a hand-picked list: every code the platform
 * can write must have a label, so adding a code to AdminAction without one
 * fails the type check instead of leaving it unfilterable. (The old filter
 * offered 9 of the codes; the rest could only be reached by typing the URL.)
 *
 * Icons follow the admin nav, so an entry reads as belonging to the section
 * where it is handled. Deletions share one icon, in the danger colour; the
 * label says the same thing in words.
 */

export type ActionMeta = {
  label: string;
  icon: LucideIcon;
  /** Something was deleted or removed. The label already says so. */
  removal?: boolean;
};

/** In the order the filter lists them: grouped by the area they belong to. */
export const ACTION_META: Record<AdminAction, ActionMeta> = {
  "payment.refunded": { label: "Payment refunded", icon: Receipt },
  "payment.refund_checked": { label: "Refund checked again", icon: Receipt },
  "credits.adjusted": { label: "Credits adjusted", icon: Coins },
  "credits.settings_saved": { label: "Credit prices changed", icon: Coins },
  "site.banner_saved": { label: "Site banner changed", icon: Megaphone },
  "site.trusted_logos_saved": { label: "Homepage logos changed", icon: Megaphone },
  "free_tool.switched": { label: "Free tool switched on or off", icon: Gauge },
  "free_tool.cap_changed": { label: "Free tool daily AI cap changed", icon: Gauge },
  "earn.approved": { label: "Earn Credits claim approved", icon: Coins },
  "earn.declined": { label: "Earn Credits claim declined", icon: Coins },
  "website_project.quoted": { label: "Website project quoted", icon: Globe },
  "website_project.declined": { label: "Website project declined", icon: Globe },
  "website_project.fulfilled": { label: "Website project delivered", icon: Globe },
  "website_project.stage": { label: "Website project stage changed", icon: Globe },
  "website_project.assigned": { label: "Website project assigned", icon: Globe },
  "opportunity.regenerated": { label: "Website improvement regenerated", icon: Globe },
  "opportunity.suppressed": { label: "Website improvement hidden", icon: Globe },
  "opportunity.unsuppressed": { label: "Website improvement shown again", icon: Globe },
  "opportunity.marked_fixed": { label: "Website improvement marked fixed", icon: Globe },
  "opportunity.settings_saved": { label: "Website improvement settings changed", icon: Gauge },
  "opportunity.scans_started": { label: "Website improvement scans started", icon: Globe },
  "monthly_banner.run_now": { label: "Monthly banners made now", icon: Globe },
  "monthly_banner.test_sent": { label: "Monthly banner test sent", icon: Globe },

  "organization.limits_changed": { label: "Workspace limits changed", icon: Building2 },
  "organization.deactivated": { label: "Workspace deactivated", icon: Building2 },
  "organization.reactivated": { label: "Workspace reactivated", icon: Building2 },
  "organization.deleted": { label: "Workspace deleted", icon: Trash2, removal: true },
  "website.deleted": { label: "Website deleted", icon: Trash2, removal: true },
  "website.articles_per_day_changed": { label: "Articles per day changed", icon: Gauge },
  "website.speedyindex_override_changed": { label: "Index with SpeedyIndex changed", icon: Gauge },
  "website.free_started_by_admin": { label: "Free started by an administrator", icon: Globe },
  "website.free_budget_granted": { label: "Extra Free AI budget for today", icon: Globe },
  "website.analysis_retried": { label: "Website analysis retried", icon: Globe },
  "website.analysis_failure_dismissed": { label: "Failed website analysis dismissed", icon: Globe },
  "website.first_plan_retried": { label: "First content plan started again", icon: Globe },
  "pipeline.repeated_failure_alert": { label: "Team alerted: a step keeps failing", icon: Gauge },
  "user.deleted": { label: "User deleted", icon: Trash2, removal: true },

  "article.updated": { label: "Article edited", icon: FileText },
  "article.write_anyway": { label: "Article written anyway (Free limit)", icon: FileText },
  "article.deleted": { label: "Article deleted", icon: Trash2, removal: true },
  "article.failure_dismissed": { label: "Failed article dismissed", icon: FileText },
  "article.marked_published": { label: "Article marked as published", icon: FileText },
  "article.marked_unpublished": { label: "“Marked as published” undone", icon: FileText },
  "free_grow.given": { label: "Free Grow given", icon: Gift },
  "free_grow.stopped": { label: "Free Grow stopped", icon: Gift },
  "free_grow.limit_changed": { label: "Free Grow limit changed", icon: Gift },

  "impact.project_changed": { label: "Impact project changed", icon: ChartNoAxesCombined },
  "impact.project_deleted": { label: "Impact project deleted", icon: Trash2, removal: true },
  "impact.project_removed": { label: "Impact project taken down", icon: Trash2, removal: true },
  "impact.project_restored": { label: "Impact project put back", icon: ChartNoAxesCombined },
  "impact.project_featured": { label: "Impact project featured or not", icon: ChartNoAxesCombined },
  "impact.project_sample": { label: "Impact project's sample mark changed", icon: ChartNoAxesCombined },

  "network.placement_added": { label: "Partner link placed", icon: Network },
  "network.placement_removed": { label: "Partner link removed", icon: Trash2, removal: true },
  "network.placement_credits": { label: "Partner link credits changed", icon: Network },
  "network.article_approved": { label: "Partner article approved", icon: Network },
  "network.article_reopened": { label: "Partner article reopened", icon: Network },
  "network.article_edited": { label: "Partner article edited", icon: Network },

  "blog.post_created": { label: "Blog post created", icon: Newspaper },
  "blog.post_saved": { label: "Blog post saved", icon: Newspaper },
  "blog.post_published": { label: "Blog post published", icon: Newspaper },
  "blog.post_unpublished": { label: "Blog post unpublished", icon: Newspaper },
  "blog.post_deleted": { label: "Blog post deleted", icon: Trash2, removal: true },
  "blog.category_created": { label: "Blog category added", icon: Newspaper },
  "blog.category_saved": { label: "Blog category changed", icon: Newspaper },
  "blog.category_deleted": { label: "Blog category deleted", icon: Trash2, removal: true },
  "blog.placement_published": { label: "Featured placement published", icon: Newspaper },
  "blog.placement_declined": { label: "Featured placement declined", icon: Newspaper },
  "blog.placement_reopened": { label: "Featured placement back to review", icon: Newspaper },
  "blog.image_deleted": { label: "Blog picture deleted", icon: Newspaper },
  "blog.translation_created": { label: "Blog translation started", icon: Newspaper },
  "blog.translations_queued": { label: "Blog translations queued", icon: Newspaper },
  "blog.own_article_posted": { label: "RepGet's own article posted to the blog", icon: Newspaper },
  "blog.own_article_skipped": { label: "RepGet's own article skipped", icon: Newspaper },
  "blog.own_article_restored": { label: "RepGet's own article back in the list", icon: Newspaper },
  "blog.comment_removed": { label: "Blog comment removed", icon: Trash2, removal: true },
  "blog.comment_restored": { label: "Blog comment restored", icon: Newspaper },
  "club.post_removed": { label: "Network post removed", icon: Trash2, removal: true },
  "club.post_restored": { label: "Network post restored", icon: Newspaper },
  "club.profile_removed": { label: "Network profile removed", icon: Trash2, removal: true },
  "club.profile_restored": { label: "Network profile restored", icon: Newspaper },
  "club.backfill_requested": { label: "Network profiles created for existing websites", icon: Newspaper },
  "club.request_updated": { label: "Network sponsored request updated", icon: Newspaper },
  "club.promotion_cancelled": { label: "Network promotion stopped", icon: Trash2, removal: true },
  "club.promo_credits_granted": { label: "Network promo credits granted", icon: Newspaper },
  "club.editorial_award_granted": { label: "Network Contributor of the week awarded", icon: Newspaper },
  "club.top_posts_changed": { label: "Network top posts changed", icon: Newspaper },
  "club.weekly_business_chosen": { label: "Network Business of the week chosen", icon: Newspaper },
  "club.weekly_business_cleared": { label: "Network Business of the week taken away", icon: Trash2, removal: true },
  "club.collection_removed": { label: "Network collection removed", icon: Trash2, removal: true },
  "club.collection_restored": { label: "Network collection restored", icon: Newspaper },
  "club.comment_removed": { label: "Network comment removed", icon: Trash2, removal: true },
  "club.comment_restored": { label: "Network comment restored", icon: Newspaper },
  "club.feedback_removed": { label: "Network profile feedback removed", icon: Trash2, removal: true },
  "club.feedback_restored": { label: "Network profile feedback restored", icon: Newspaper },
  "blog.profile_created": { label: "Blog profile added", icon: Newspaper },
  "blog.profile_saved": { label: "Blog profile changed", icon: Newspaper },
  "blog.autopilot_settings_saved": { label: "Blog autopilot settings changed", icon: Newspaper },
  "blog.autopilot_topics_added": { label: "Blog autopilot topics added", icon: Newspaper },
  "blog.autopilot_topic_saved": { label: "Blog autopilot topic changed", icon: Newspaper },
  "blog.autopilot_topic_deleted": { label: "Blog autopilot topic removed", icon: Trash2, removal: true },
  "blog.autopilot_run_started": { label: "Blog autopilot article started", icon: Newspaper },
  "blog.rewrite_started": { label: "Blog rewrites started", icon: Newspaper },
  "blog.rewrite_stopped": { label: "Blog rewrites stopped", icon: Newspaper },
  "blog.rewrite_applied": { label: "Blog post rewrite applied", icon: Newspaper },
  "blog.rewrite_discarded": { label: "Blog post rewrite discarded", icon: Trash2, removal: true },
  "blog.rewrite_restored": { label: "Blog post old text restored", icon: Newspaper },
  "feedback.status_changed": { label: "Feedback status changed", icon: MessageSquare },
  "feedback.marked_all_read": { label: "Feedback marked read", icon: MessageSquare },
  "feedback.replied": { label: "Feedback replied to", icon: MessageSquare },
  "feedback.deleted": { label: "Feedback deleted", icon: Trash2, removal: true },
  "testimonial.created": { label: "Testimonial added", icon: Quote },
  "testimonial.saved": { label: "Testimonial saved", icon: Quote },
  "testimonial.published": { label: "Testimonial published", icon: Quote },
  "testimonial.unpublished": { label: "Testimonial unpublished", icon: Quote },
  "testimonial.deleted": { label: "Testimonial deleted", icon: Quote },
  "free_plan.cap_changed": { label: "Free plan cap changed", icon: Gauge },
  "first_article.setting_changed": { label: "First article setting changed", icon: Gauge },
  "first_plan.gave_up_alert": { label: "Team alerted: no first content plan", icon: Gauge },
  "success_story.created": { label: "Success story added", icon: Award },
  "success_story.saved": { label: "Success story saved", icon: Award },
  "success_story.published": { label: "Success story published", icon: Award },
  "success_story.unpublished": { label: "Success story unpublished", icon: Award },
  "success_story.deleted": { label: "Success story deleted", icon: Trash2, removal: true },
  "success_story.image_studio_saved": { label: "Image Studio figures saved", icon: Award },
  "success_story.image_studio_text_saved": { label: "Image Studio page text saved", icon: Award },
  "success_story.image_studio_report_saved": { label: "Image Studio search report saved", icon: Award },
  "success_story.update_created": { label: "Image Studio update added", icon: Award },
  "success_story.update_saved": { label: "Image Studio update saved", icon: Award },
  "success_story.update_deleted": { label: "Image Studio update deleted", icon: Trash2, removal: true },

  "service_order.delivered": { label: "Service order delivered", icon: Coins },

  "broadcast.saved": { label: "Email broadcast saved", icon: Mail },
  "broadcast.deleted": { label: "Email broadcast draft deleted", icon: Trash2, removal: true },
  "broadcast.test_sent": { label: "Email broadcast test sent", icon: Mail },
  "broadcast.scheduled": { label: "Email broadcast scheduled", icon: Mail },
  "broadcast.sent": { label: "Email broadcast started", icon: Mail },
  "broadcast.returned": { label: "Scheduled email broadcast not sent", icon: Mail },
  "broadcast.cancelled": { label: "Email broadcast cancelled", icon: Mail },

  "network.matching_settings_changed": { label: "Backlink matching v2 settings changed", icon: Network },
  "network.profiles_recomputed": { label: "Backlink site profiles recomputed", icon: Network },
  "network.replacement_dismissed": { label: "Partner link replacement dismissed", icon: Network },

  "platform.control_changed": { label: "Platform control changed", icon: Gauge },
  "spending.limit_changed": { label: "Spending limit changed", icon: Coins },
  "publication.dispatch_resolved": { label: "Delivery resolved", icon: Gauge },
  "authority.collection_requested": { label: "Domain Authority refresh requested", icon: Gauge },
  "valuation.policy_published": { label: "Valuation policy published", icon: Gauge },

  "partner.application_approved": { label: "Partner application approved", icon: Handshake },
  "partner.application_rejected": { label: "Partner application rejected", icon: Handshake },
  "partner.suspended": { label: "Partner suspended", icon: Handshake },
  "partner.reactivated": { label: "Partner reactivated", icon: Handshake },
  "partner.payout_hold_set": { label: "Partner payouts held", icon: Handshake },
  "partner.payout_hold_released": { label: "Partner payout hold released", icon: Handshake },
  "partner.control_changed": { label: "Affiliate program switch changed", icon: Handshake },
  "partner.attribution_disqualified": { label: "Partner referral disqualified", icon: Handshake },
  "partner.attribution_confirmed": { label: "Partner referral confirmed", icon: Handshake },
  "partner.commission_adjusted": { label: "Partner commission adjusted", icon: Handshake },
  "partner.commission_held": { label: "Partner commission held", icon: Handshake },
  "partner.commission_released": { label: "Partner commission released", icon: Handshake },
  "partner.commission_approved": { label: "Partner commission approved", icon: Handshake },
  "partner.commission_rejected": { label: "Partner commission rejected", icon: Handshake },
  "partner.coupon_created": { label: "Partner coupon created", icon: Handshake },
  "partner.coupon_deactivated": { label: "Partner coupon deactivated", icon: Handshake },
  "partner.review_resolved": { label: "Partner review case resolved", icon: Handshake },
  "partner.settlement_created": { label: "Partner payout prepared", icon: Handshake },
  "partner.paypal_payout_recorded": { label: "Manual PayPal payout recorded", icon: Handshake },
  "partner.paypal_payout_confirmed": { label: "Manual PayPal payout confirmed", icon: Handshake },
  "partner.paypal_payout_voided": { label: "Manual PayPal payout voided", icon: Handshake },
  "partner.settlement_retried": { label: "Partner payout retried", icon: Handshake },
  "partner.settlement_canceled": { label: "Partner payout cancelled", icon: Handshake },
  "partner.transfer_reversal_requested": { label: "Partner transfer reversal requested", icon: Handshake },
  "partner.reconciliation_run": { label: "Partner reconciliation run", icon: Handshake },
  "partner.provider_events_retried": { label: "Partner Stripe work retried", icon: Handshake },
  "partner.referral_code_changed": { label: "Partner link name changed", icon: Handshake },
  "partner.country_changed": { label: "Partner country changed", icon: Handshake },
  "partner.stripe_reservation_cleared": { label: "Unconfirmed Stripe account cleared", icon: Handshake },
  "partner.cash_notice_started": { label: "Partners told they are paid in money", icon: Handshake },
  "free_plan.flow_changed": { label: "Free 3-article flow switched", icon: Gauge },
};

/** Every code, labelled, for the Action filter. */
export const ACTION_OPTIONS = (Object.keys(ACTION_META) as AdminAction[]).map((value) => ({
  value,
  label: ACTION_META[value].label,
}));

/**
 * The label for a stored code. The column is plain text, so a row may carry a
 * code this build does not know (an older or newer one): it is shown as
 * written rather than hidden. Own-property check, so "constructor" in a row or
 * URL is not mistaken for a known code.
 */
export function actionMeta(code: string): ActionMeta {
  return Object.hasOwn(ACTION_META, code)
    ? ACTION_META[code as AdminAction]
    : { label: code, icon: ScrollText };
}

const TARGET_LABELS: Record<string, string> = {
  payment: "Payment",
  organization: "Workspace",
  website: "Website",
  user: "User",
  article: "Article",
  placement: "Partner link",
  blog_post: "Blog post",
  blog_category: "Blog category",
  platform_control: "Platform control",
  earn_submission: "Earn Credits claim",
  publication_dispatch: "Delivery",
  authority: "Domain Authority",
  valuation_policy: "Valuation policy",
  broadcast: "Email broadcast",
  service_order: "Service order",
  partner: "Partner",
  partner_application: "Partner application",
  partner_attribution: "Partner referral",
  partner_commission: "Partner commission",
  partner_coupon: "Partner coupon",
  partner_review_case: "Partner review case",
  partner_settlement: "Partner payout",
  partner_program: "Affiliate program",
  blog_rewrite: "Blog rewrites",
};

/** What kind of thing the entry acted on, in words. */
export function targetLabel(targetType: string): string {
  if (Object.hasOwn(TARGET_LABELS, targetType)) return TARGET_LABELS[targetType];
  const words = targetType.replace(/[_.-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

export type TargetLink = { href: string; destination: string };

/**
 * Where the entry's target is handled today, when an admin page exists for it.
 *
 * Only routes that exist: there are no organization, user or website detail
 * pages, and a deleted user, website or workspace has nothing to open. A
 * deleted blog post is not linked either. An article may have been removed
 * by its customer since; its page then says it does not exist.
 */
export function targetLink(row: Pick<AuditRow, "action" | "targetType" | "targetId" | "organizationId">): TargetLink | null {
  const id = row.targetId ? encodeURIComponent(row.targetId) : null;
  switch (row.targetType) {
    case "article":
      return id ? { href: `/admin/articles/${id}`, destination: "the article" } : null;
    case "blog_post":
      return id && row.action !== "blog.post_deleted" ? { href: `/admin/blog/${id}`, destination: "the blog post" } : null;
    case "blog_category":
      return { href: "/admin/blog", destination: "the blog" };
    case "blog_rewrite":
      return { href: "/admin/blog/rewrite", destination: "blog rewrites" };
    case "payment":
      return row.organizationId
        ? { href: `/admin/payments?org=${encodeURIComponent(row.organizationId)}`, destination: "this workspace's payments" }
        : null;
    case "placement":
      return { href: "/admin/network", destination: "the Partner Network" };
    case "earn_submission":
      return { href: "/admin/earn-credits", destination: "Earn Credits claims" };
    case "broadcast":
      return { href: "/admin/email-broadcasts", destination: "email broadcasts" };
    case "service_order":
      return { href: "/admin/service-orders", destination: "service orders" };
    case "impact_project":
      return id ? { href: `/admin/impact/${id}`, destination: "the Impact project" } : { href: "/admin/impact", destination: "Impact" };
    case "website_opportunity":
      return { href: id ? `/admin/opportunities?id=${id}` : "/admin/opportunities", destination: "website improvement opportunities" };
    case "platform_control":
    case "publication_dispatch":
    case "authority":
    case "valuation_policy":
      return { href: "/admin/network/operations", destination: "Network Operations" };
    case "partner":
      return id ? { href: `/admin/partners/partners/${id}`, destination: "the partner" } : null;
    case "partner_application":
      return { href: "/admin/partners/applications", destination: "partner applications" };
    case "partner_attribution":
      return { href: "/admin/partners/attribution", destination: "partner referrals" };
    case "partner_commission":
      return { href: "/admin/partners/commissions", destination: "partner commissions" };
    case "partner_coupon":
      return { href: "/admin/partners/coupons", destination: "partner coupons" };
    case "partner_review_case":
      return { href: "/admin/partners/reviews", destination: "partner review cases" };
    case "partner_settlement":
      return id ? { href: `/admin/partners/payouts/${id}`, destination: "the partner payout" } : { href: "/admin/partners/payouts", destination: "partner payouts" };
    case "partner_program":
      return { href: "/admin/partners", destination: "the affiliate program" };
    case "service_spend_limit":
      return { href: "/admin/spending#services", destination: "spending" };
    default:
      return null;
  }
}
