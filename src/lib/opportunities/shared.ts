import { DEEP_KINDS, deepMeta, type DeepKind } from "./deep/kinds";
import type { Proof } from "./proof";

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
  // The deeper checks (deep/): off until an administrator switches each one on.
  ...DEEP_KINDS,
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

/** The deeper checks draw no new section: their proof and the fix say it all (hasPreview). */
const forDeep = <T>(value: (kind: DeepKind) => T) => Object.fromEntries(DEEP_KINDS.map((kind) => [kind, value(kind)])) as Record<DeepKind, T>;

export const KIND_TEMPLATE: Record<OpportunityKind, TemplateId> = {
  ...forDeep((): TemplateId => "fix_card"),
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
  ...forDeep((kind) => deepMeta(kind)?.focus ?? "seo"),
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

/**
 * Kinds whose fix is something to look at (a new section): "How it will look"
 * shows it. A faster page or a repaired one looks the same: for those the
 * proof and the fix say it all.
 */
export const hasPreview = (kind: OpportunityKind): boolean => kind !== "slow_mobile" && kind !== "broken_pages" && deepMeta(kind) === null;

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
export type ImageRole = "before" | "before_mobile" | "after" | "after_mobile" | "proof";
export const IMAGE_ROLES: readonly ImageRole[] = ["before", "before_mobile", "after", "after_mobile", "proof"];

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
  return ownPath(row, (row.evidence as { afterMobilePath?: unknown } | null)?.afterMobilePath);
}

function ownPath(row: { id: string; websiteId: string }, value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(`${row.websiteId}/${row.id}/`) || value.includes("..")) return null;
  return value;
}

/**
 * The proof's picture (15 Dec): the customer's own page as the scan saw it -
 * the error page itself, or their phone screen with the missing place marked.
 * In the row's evidence ({ proofPicture: { path, device } }), no column.
 */
export function proofPictureOf(row: { id: string; websiteId: string; evidence: unknown }): { path: string; device: "desktop" | "mobile" } | null {
  const value = (row.evidence as { proofPicture?: unknown } | null)?.proofPicture;
  if (!value || typeof value !== "object") return null;
  const path = ownPath(row, (value as { path?: unknown }).path);
  return path ? { path, device: (value as { device?: unknown }).device === "mobile" ? "mobile" : "desktop" } : null;
}

/** Every stored picture of a row, to delete them with it. */
export function picturePathsOf(row: { id: string; websiteId: string; evidence: unknown; beforeDesktopPath: string | null; beforeMobilePath: string | null; afterPath: string | null }): string[] {
  return [row.beforeDesktopPath, row.beforeMobilePath, row.afterPath, afterMobilePathOf(row), proofPictureOf(row)?.path ?? null].filter((path): path is string => Boolean(path));
}

/**
 * A test scan's finding (Admin: "Test only"): saved hidden, its owner is told
 * nothing. Its signature starts with this, so it never stands in the way of a
 * real scan's.
 */
export const TEST_PREFIX = "test:";
export const isTestRow = (row: { signature: string }): boolean => row.signature.startsWith(TEST_PREFIX);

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
  /** What was measured or looked for, from the stored evidence (proof.ts). */
  proof: Proof | null;
  /** The customer's own page as the scan saw it; null when no picture could be made. */
  proofPicture: { src: string; device: "desktop" | "mobile" } | null;
  /** "How it will look": the new section on their own website. Null for a kind without one (hasPreview), or when the picture failed. */
  preview: { src: string; device: "desktop" | "mobile" } | null;
  projectId: string | null;
  detectedAt: Date;
  /** The fixed price, from the admin's setting; null hides it. */
  price: { euros: number; days: number | null } | null;
};
