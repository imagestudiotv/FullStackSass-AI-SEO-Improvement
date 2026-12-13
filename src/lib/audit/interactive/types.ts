import type { CrawlerAccess } from "@/lib/audit/ai-crawlers";
import type { Severity } from "@/lib/audit/rules";

import type { SpeedResult } from "./speed-source";

/**
 * The interactive audit's stored report (Dec 12 ticket, "Interactive audit"
 * switch). Stored whole - every finding - under an unguessable id
 * (report-store.ts); what a given visitor may SEE of it is decided at render
 * time (view.ts), so a locked finding never reaches their browser.
 */

export const AUDIT_CATEGORIES = ["technical", "onpage", "content", "speed", "ai", "local"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

/** One kind of problem, grouped across the pages it affects. */
export type ReportFinding = {
  type: string;
  category: AuditCategory;
  severity: Severity;
  /** "page": counted per affected page; "site": one fact about the whole site. */
  scope: "page" | "site";
  /** English detail from the rule (lib/audit/rules.ts), localised at render time. */
  detail: string;
  /** Values for the interactive checks' own templates (lib/i18n/dec12-s7.ts). */
  params?: Record<string, string | number>;
  /** Up to three affected pages. */
  urls: string[];
  /** How many pages it affects (1 for a site-wide finding). */
  pageCount: number;
};

export type CategoryResult = {
  category: AuditCategory;
  /** 0-100, or null when the category could not be measured (Speed without a test). */
  score: number | null;
  /** Findings (grouped types) per severity. */
  counts: Record<Severity, number>;
};

export type InteractiveReport = {
  version: 1;
  /** Unguessable, URL-safe (report-store.ts newReportId). */
  id: string;
  domain: string;
  /** ISO time the crawl finished. */
  createdAt: string;
  pagesChecked: number;
  siteName: string | null;
  language: string | null;
  platform: string | null;
  previewImage: string | null;
  /** Cross-page checks a too-small crawl could not run (lib/audit/rules.ts). */
  notAssessed: string[];
  /** 0-100, weighted over the categories that have a score. */
  overall: number;
  categories: CategoryResult[];
  /** Every finding, most important first. */
  findings: ReportFinding[];
  crawlers: CrawlerAccess[];
  llmsTxt: boolean;
  speed: SpeedResult;
  /** schema.org types seen on any page, for the AI search card. */
  schemaTypes: string[];
};

/** The steps the live scan shows, in order (the stream's "step" events). */
export const SCAN_STEPS = ["homepage", "pages", "technical", "content", "onpage", "speed", "ai", "local", "report"] as const;
export type ScanStep = (typeof SCAN_STEPS)[number];

/** One line of the scan's NDJSON stream (app/api/audit/interactive/route.ts). */
export type ScanEvent =
  | { type: "step"; step: ScanStep; status: "running" | "done" }
  | { type: "pages"; crawled: number; found: number; max: number }
  | { type: "cached" }
  | { type: "done"; reportId: string }
  | { type: "error"; kind: "invalid_url" | "rate_limited" | "unreachable" | "disabled" | "failed"; message: string };

/**
 * Who is looking at a report (viewer.ts): what they may see, and where
 * "Unlock" and "Fix it with RepGet" take them. `websiteId` is their own
 * website with the audited domain, when they have one.
 */
export type AuditViewer =
  | { kind: "anonymous" }
  | { kind: "free"; websiteId: string | null }
  | { kind: "paid"; websiteId: string | null };
