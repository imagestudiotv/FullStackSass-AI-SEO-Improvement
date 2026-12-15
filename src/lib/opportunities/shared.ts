/**
 * Website improvement opportunities (Daniel, 12 Dec ticket): plain values and
 * types for any screen, client components included. The rules live in
 * detect/, the pipeline in run.ts, the database in service.ts.
 */

/**
 * What RepGet can find and offer to do. Each one is a rule in detect/rules.ts
 * except "no_cta", which only the AI step decides, from the screenshot.
 */
export const OPPORTUNITY_KINDS = [
  "no_blog",
  "stale_blog",
  "no_contact",
  "no_booking",
  "no_testimonials",
  "no_faq",
  "single_language",
  "mobile_issues",
  "slow_mobile",
  "broken_pages",
  "missing_service_pages",
  "no_lead_capture",
  "no_cta",
] as const;
export type OpportunityKind = (typeof OPPORTUNITY_KINDS)[number];

export function isOpportunityKind(value: unknown): value is OpportunityKind {
  return typeof value === "string" && (OPPORTUNITY_KINDS as readonly string[]).includes(value);
}

export const OPPORTUNITY_STATUSES = [
  "detected",
  "ready",
  "notified",
  "viewed",
  "interested",
  "requested",
  "snoozed",
  "dismissed",
  "fixed",
  "expired",
] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export function isOpportunityStatus(value: unknown): value is OpportunityStatus {
  return typeof value === "string" && (OPPORTUNITY_STATUSES as readonly string[]).includes(value);
}

/** Shown to the customer: ready to look at, and not answered yet. */
export const OPEN_STATUSES: readonly OpportunityStatus[] = ["ready", "notified", "viewed", "interested"];
/** Not yet opened: the sidebar's "1 new" and the dashboard banner. */
export const NEW_STATUSES: readonly OpportunityStatus[] = ["ready", "notified"];
/** Still about a live problem: the monthly re-check looks at these. */
export const RECHECK_STATUSES: readonly OpportunityStatus[] = ["ready", "notified", "viewed", "interested", "snoozed"];

/** The "after" preview templates (templates.ts). */
export const TEMPLATE_IDS = [
  "blog_section",
  "contact_form",
  "booking_block",
  "testimonials_strip",
  "faq",
  "language_switcher",
  "mobile_menu",
  "speed_card",
  "fix_card",
  "service_pages",
  "lead_capture",
  "hero_cta",
] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const KIND_TEMPLATE: Record<OpportunityKind, TemplateId> = {
  no_blog: "blog_section",
  stale_blog: "blog_section",
  no_contact: "contact_form",
  no_booking: "booking_block",
  no_testimonials: "testimonials_strip",
  no_faq: "faq",
  single_language: "language_switcher",
  mobile_issues: "mobile_menu",
  slow_mobile: "speed_card",
  broken_pages: "fix_card",
  missing_service_pages: "service_pages",
  no_lead_capture: "lead_capture",
  no_cta: "hero_cta",
};

/** The website project focus each kind opens (workspace-shared.ts IMPROVEMENT_FOCUS). */
export const KIND_FOCUS: Record<OpportunityKind, "performance" | "technical" | "experience" | "seo" | "conversion" | "functionality" | "review"> = {
  no_blog: "seo",
  stale_blog: "seo",
  no_contact: "conversion",
  no_booking: "functionality",
  no_testimonials: "conversion",
  no_faq: "seo",
  single_language: "functionality",
  mobile_issues: "experience",
  slow_mobile: "performance",
  broken_pages: "technical",
  missing_service_pages: "seo",
  no_lead_capture: "conversion",
  no_cta: "conversion",
};

/** Previews that show a phone, not a desktop. */
export const MOBILE_KINDS: readonly OpportunityKind[] = ["mobile_issues", "slow_mobile"];

/** The customer's in-app page (inside the app layout, sidebar visible). */
export const IMPROVEMENTS_PATH = "/improvements";

export function improvementsHref(websiteId: string, opportunityId?: string | null): string {
  const base = `/websites/${encodeURIComponent(websiteId)}/improvements`;
  return opportunityId ? `${base}?o=${encodeURIComponent(opportunityId)}` : base;
}

/**
 * A stored picture, through the access-checked route. "after_mobile" is the
 * phone "after" of a desktop finding (15 Dec): its path lives in the row's
 * evidence (afterMobilePathOf), not in a column.
 */
export type ImageRole = "before" | "before_mobile" | "after" | "after_mobile";
export const IMAGE_ROLES: readonly ImageRole[] = ["before", "before_mobile", "after", "after_mobile"];

export function opportunityImageHref(opportunityId: string, role: ImageRole): string {
  return `/api/opportunities/image?id=${encodeURIComponent(opportunityId)}&role=${role}`;
}

/**
 * The phone "after" of a desktop finding, kept in the row's evidence (no
 * column for it). Only a path the pipeline wrote for THIS opportunity counts
 * (`<websiteId>/<opportunityId>/...`), so nothing else in evidence can point
 * the image route at another picture.
 */
export function afterMobilePathOf(row: { id: string; websiteId: string; evidence: unknown }): string | null {
  const value = row.evidence && typeof row.evidence === "object" ? (row.evidence as { afterMobilePath?: unknown }).afterMobilePath : null;
  if (typeof value !== "string" || !value.startsWith(`${row.websiteId}/${row.id}/`) || value.includes("..")) return null;
  return value;
}

type Pictures = Pick<OpportunityView, "kind" | "before" | "beforeMobile" | "after" | "afterMobile">;

/**
 * The before/after pair to compare on a device. A phone finding has one
 * pair, on the phone. A desktop finding has the desktop pair and, when both
 * phone pictures were made (scans since 15 Dec), the phone pair: never the
 * desktop "after" in a phone frame.
 */
export function picturePair(opportunity: Pictures, device: "desktop" | "mobile"): { before: string | null; after: string | null } {
  if (MOBILE_KINDS.includes(opportunity.kind)) return { before: opportunity.beforeMobile ?? opportunity.before, after: opportunity.after };
  if (device === "mobile") return { before: opportunity.beforeMobile, after: opportunity.afterMobile };
  return { before: opportunity.before, after: opportunity.after };
}

/** The "On a phone" switch: only a desktop finding with BOTH phone pictures. */
export function hasPhonePair(opportunity: Pictures): boolean {
  return !MOBILE_KINDS.includes(opportunity.kind) && Boolean(opportunity.beforeMobile && opportunity.afterMobile);
}

/** "Remind me later": seven days. */
export const SNOOZE_DAYS = 7;

/** One opportunity, as the customer's screens need it. */
export type OpportunityView = {
  id: string;
  websiteId: string;
  kind: OpportunityKind;
  status: OpportunityStatus;
  pageUrl: string;
  headline: string;
  problem: string;
  solution: string;
  benefits: string[];
  cta: string | null;
  /** Picture links; null when the picture could not be made. */
  before: string | null;
  beforeMobile: string | null;
  /** The finding's own device's "after" (a phone for MOBILE_KINDS). */
  after: string | null;
  /** A desktop finding's phone "after"; null for phone findings and older scans. */
  afterMobile: string | null;
  projectId: string | null;
  detectedAt: Date;
  /** The fixed price, from the admin's setting; null hides it. */
  price: { euros: number; days: number | null } | null;
};
