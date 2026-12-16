import { format, formatDate, formatNumber, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { ProofCopy } from "@/lib/i18n/improvement-proof";

import { tidyLabel } from "./deep/evidence";
import { isDeepKind } from "./deep/kinds";
import type { FactRow, FactStyle } from "./deep/types";
import type { OpportunityKind } from "./shared";

/**
 * The proof of a problem (Daniel, 15 Dec: no before/after; "real solution
 * businesses will appreciate"): what RepGet measured or looked for on the
 * customer's own website, read from the row's stored evidence. Plain values,
 * for the in-app page, the dashboard card and the email alike. Nothing here
 * is written by the AI and nothing is estimated: a fact the scan did not
 * store is left out.
 */

/** Something the scan looked for on the website and did not find. */
export const CHECK_IDS = [
  "contact_form",
  "phone_link",
  "whatsapp",
  "email_link",
  "booking_tool",
  "booking_page",
  "reviews",
  "faq_section",
  "faq_page",
  "newsletter",
  "lead_form",
  "clear_button",
  "blog_link",
  "blog_articles",
  "second_language",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export const PHONE_PROBLEMS = ["no_viewport", "fixed_width", "tiny_text", "horizontal_scroll", "zoom_disabled"] as const;
export type PhoneProblem = (typeof PHONE_PROBLEMS)[number];

/** Google's limit for a "good" Largest Contentful Paint (web.dev/lcp). */
export const GOOD_SECONDS = 2.5;

export type Proof =
  /** Measured by Google PageSpeed on a phone: seconds until the main content shows. */
  | { type: "speed"; seconds: number; goodSeconds: number }
  /** Pages of the website that do not open, with the answer the server gave. */
  | { type: "pages"; pages: { path: string; status: number | null }[]; total: number }
  /** The services the business offers, without and with a page of their own. */
  | { type: "services"; missing: string[]; have: string[] }
  | { type: "blog"; lastPostAt: string; days: number }
  | { type: "phone"; problems: PhoneProblem[] }
  | { type: "checks"; checks: CheckId[] }
  /** The deeper checks (deep/): the pages, links or searches it is about, each with a short note. */
  | { type: "facts"; kind: string; style: FactStyle; rows: FactRow[]; total: number };

const KIND_CHECKS: Partial<Record<OpportunityKind, readonly CheckId[]>> = {
  no_contact: ["contact_form", "phone_link", "whatsapp"],
  no_booking: ["booking_tool", "booking_page"],
  no_testimonials: ["reviews"],
  no_faq: ["faq_section", "faq_page"],
  no_lead_capture: ["newsletter", "lead_form"],
  no_cta: ["clear_button"],
  no_blog: ["blog_link", "blog_articles"],
  single_language: ["second_language"],
};

const words = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, max) : [];

const positive = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    let path = parsed.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      // A malformed escape: shown as it is.
    }
    return path.length > 80 ? `${path.slice(0, 79)}…` : path;
  } catch {
    return url.slice(0, 80);
  }
}

const text = (value: unknown, max: number): string | undefined => (typeof value === "string" && value.trim() ? value.slice(0, max) : undefined);

/** A stored fact, checked field by field; null when it has nothing to show. */
function factRow(value: unknown): FactRow | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const main = text(raw.text, 160);
  if (!main) return null;
  const values = raw.values && typeof raw.values === "object" ? Object.fromEntries(Object.entries(raw.values).filter((entry): entry is [string, string | number] => typeof entry[1] === "string" || (typeof entry[1] === "number" && Number.isFinite(entry[1])))) : undefined;
  const detail = text(raw.detail, 240);
  const url = text(raw.url, 200);
  const note = text(raw.note, 60);
  return { text: tidyLabel(main), ...(raw.mono === true ? { mono: true } : {}), ...(detail ? { detail } : {}), ...(url ? { url } : {}), ...(note ? { note } : {}), ...(values ? { values } : {}) };
}

/** A fact's note in words, or null without one: numbers in the language's own form, "one|many" by {count}. */
export function factNote(row: FactRow, copy: ProofCopy, locale: Locale): string | null {
  const template = row.note ? copy.facts.notes[row.note] : undefined;
  if (!template) return null;
  const values = Object.fromEntries(Object.entries(row.values ?? {}).map(([key, value]) => [key, typeof value === "number" ? formatNumber(value, locale) : value]));
  const count = row.values?.count;
  return template.includes("|") && typeof count === "number" ? plural(template, count, values) : format(template, values);
}

/** The heading above each kind of proof, on the screens and in the email. */
export function proofTitle(proof: Proof, copy: ProofCopy): string {
  if (proof.type === "facts") return copy.facts.titles[proof.kind] ?? copy.title;
  return { speed: copy.speedTitle, pages: copy.pagesTitle, services: copy.servicesTitle, blog: copy.blogTitle, phone: copy.phoneTitle, checks: copy.checksTitle }[proof.type];
}

/** The proof behind a row, from its evidence (jsonb: every field is checked). Null when there is nothing to show. */
export function proofOf(kind: OpportunityKind, evidence: unknown): Proof | null {
  const facts = evidence && typeof evidence === "object" ? (evidence as Record<string, unknown>) : {};
  switch (kind) {
    case "slow_mobile": {
      const seconds = positive(facts.mainContentInSeconds);
      return seconds && seconds > GOOD_SECONDS ? { type: "speed", seconds, goodSeconds: GOOD_SECONDS } : null;
    }
    case "broken_pages": {
      const urls = words(facts.brokenPages, 10);
      if (urls.length === 0) return null;
      const statuses = facts.statuses && typeof facts.statuses === "object" ? (facts.statuses as Record<string, unknown>) : {};
      return { type: "pages", pages: urls.map((url) => ({ path: pathOf(url), status: positive(statuses[url]) })), total: Math.max(urls.length, positive(facts.count) ?? 0) };
    }
    case "missing_service_pages": {
      const missing = words(facts.services, 8);
      return missing.length > 0 ? { type: "services", missing, have: words(facts.servicesWithPage, 8) } : null;
    }
    case "stale_blog": {
      const last = typeof facts.lastPostAt === "string" ? new Date(facts.lastPostAt) : null;
      const days = positive(facts.daysSinceLastPost);
      return last && !Number.isNaN(last.getTime()) && days ? { type: "blog", lastPostAt: last.toISOString(), days } : null;
    }
    case "mobile_issues": {
      const problems = words(facts.problems, 5).filter((item): item is PhoneProblem => (PHONE_PROBLEMS as readonly string[]).includes(item));
      return problems.length > 0 ? { type: "phone", problems } : null;
    }
    default: {
      if (isDeepKind(kind)) {
        const rows = (Array.isArray(facts.rows) ? facts.rows : []).map(factRow).filter((row): row is FactRow => row !== null).slice(0, 8);
        return rows.length > 0 ? { type: "facts", kind, style: facts.style === "google" ? "google" : "list", rows, total: Math.max(rows.length, positive(facts.total) ?? 0) } : null;
      }
      const checks = [...(KIND_CHECKS[kind] ?? [])];
      // An email link IS a way to write: only its absence is a fact to show.
      if (kind === "no_contact" && facts.emailLinks === 0) checks.push("email_link");
      return checks.length > 0 ? { type: "checks", checks } : null;
    }
  }
}

/** The proof as plain sentences, for the email and for screen readers. */
export function proofText(proof: Proof, copy: ProofCopy, locale: Locale): string[] {
  switch (proof.type) {
    case "speed":
      return [
        format(copy.speedLine, { seconds: formatNumber(proof.seconds, locale) }),
        format(copy.speedGood, { seconds: formatNumber(proof.goodSeconds, locale) }),
      ];
    case "pages":
      return proof.pages.map((page) => (page.status ? format(copy.pageStatus, { path: page.path, status: String(page.status) }) : format(copy.pageBroken, { path: page.path })));
    case "services":
      return [...proof.missing.map((name) => format(copy.serviceMissing, { name })), ...proof.have.map((name) => format(copy.serviceHas, { name }))];
    case "blog":
      return [
        format(copy.blogLast, { date: formatDate(new Date(proof.lastPostAt), locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
        plural(copy.blogDays, proof.days, { days: formatNumber(proof.days, locale) }),
      ];
    case "phone":
      return proof.problems.map((problem) => copy.phone[problem]);
    case "checks":
      return proof.checks.map((check) => copy.checks[check]);
    case "facts": {
      const onePage = new Set(proof.rows.map((row) => row.values?.page)).size === 1;
      return proof.rows.map((row) => {
        // The page is named by the words beside the proof: in a short line it is worth repeating only when there are several.
        const key = row.note?.replace(/_more$/, "") ?? "";
        const brief = copy.facts.brief?.[onePage ? key : `${key}_on`] ?? copy.facts.brief?.[key];
        if (brief) return format(brief, { text: row.text, ...row.values });
        const note = factNote(row, copy, locale);
        return note ? `${row.text}: ${note}` : row.text;
      });
    }
  }
}
