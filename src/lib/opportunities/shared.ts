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

/** A stored picture, through the access-checked route. */
export type ImageRole = "before" | "before_mobile" | "after";

export function opportunityImageHref(opportunityId: string, role: ImageRole): string {
  return `/api/opportunities/image?id=${encodeURIComponent(opportunityId)}&role=${role}`;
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
  after: string | null;
  projectId: string | null;
  detectedAt: Date;
  /** The fixed price, from the admin's setting; null hides it. */
  price: { euros: number; days: number | null } | null;
};
