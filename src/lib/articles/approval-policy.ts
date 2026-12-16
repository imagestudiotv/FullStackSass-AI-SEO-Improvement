import { reassessArticle } from "./final-check";
import { readFormatCheck } from "./format-record";
import { assessmentVerdict, MANDATORY_COMPONENTS, openFindings, readAssessment, type ArticleAssessment, type AssessmentCheck, type CheckComponent, type CheckField, type CheckStatus } from "./guard-types";
import { readResearch } from "./research-types";
import { reviewHash, type ReviewFields } from "./review";

/**
 * Who may let a written article go, decided from the saved row alone. Two
 * separate decisions, and neither is the other's shortcut:
 *
 *   automaticApproval - RepGet itself (lib/articles/first-article-release.ts).
 *       Needs a positive, complete result for exactly this text. A check that
 *       is missing, unfinished, unreadable or of an older text is a reason to
 *       wait for a person, never a pass - whatever research_review_required
 *       says, which is only a hold, not a proof that something was checked.
 *   humanApproval - an administrator (approveArticle, lib/backlinks/managed.ts).
 *       May decide over warnings and missing results. A serious finding needs
 *       a corrected text, or the finding accepted with a written reason.
 *
 * No database and no model here: the callers read and lock the row.
 */

export type ApprovalRow = ReviewFields & {
  research: unknown;
  formatCheck?: unknown;
  /** articles.assessment as stored; null for an article written without the safer rules. */
  assessment?: unknown;
};

/** The start of formatHoldWarning (format-plan.ts), which a researched article carries among its notes. */
const FORMAT_HOLD_NOTE = "The article does not deliver its format";

/** The least an administrator writes to accept serious findings. */
export const MIN_ACCEPT_REASON = 10;

const COMPONENT_LABELS: Record<CheckComponent, string> = {
  evidence: "Facts",
  research: "Research",
  competitors: "Other sellers",
  prices: "Prices",
  conditions: "Delivery and terms",
  offer: "The customer's offer",
  links: "Links",
  voice: "Voice",
  language: "Language",
  format: "Format",
  media: "Pictures",
};

const FIELD_LABELS: Record<CheckField, string> = {
  title: "Title",
  slug: "URL slug",
  meta: "Meta description",
  body: "Text",
  image: "Featured image",
  banner: "Banner",
};

/** What the administrator can do about a finding, with the tools of the review page. */
const NEXT_STEPS: Record<CheckComponent, string> = {
  evidence: "Edit the sentence so it says only what a source or the customer's own website supports, or remove it.",
  research: "Check the main facts yourself before approving.",
  competitors: "Remove the other business's name and offer from the text.",
  prices: "Replace it with the customer's own price, or remove it.",
  conditions: "Compare it with the customer's website. Correct it, or remove it.",
  offer: "Add what the customer sells: the product, its price and a link to its page.",
  links: "Correct the link, or remove it.",
  voice: "Rewrite the sentence in the same person as the rest of the article.",
  language: "Correct the wording.",
  format: "Add what the title promises, or change the title.",
  media: "Look at the picture and its description, and approve only if they fit the article.",
};

/* ---------------------------- automatic approval ---------------------------- */

/**
 * Why RepGet may not approve this article by itself, in the team's words;
 * empty when every automatic check passed for exactly this text.
 */
export function automaticApprovalIssues(row: ApprovalRow, options: { modelExperiment: boolean }): string[] {
  const reasons = row.assessment != null ? assessedIssues(row) : unassessedIssues(row);
  const research = readResearch(row.research);
  if (research?.mode === "pilot") reasons.unshift("Research is in its pilot: every article is checked by a person.");
  if (options.modelExperiment) reasons.push("A model under test wrote part of this article.");
  return [...new Set(reasons)].slice(0, 8);
}

/** An article with an assessment: the verdict "clear" for this revision, and nothing less. */
function assessedIssues(row: ApprovalRow): string[] {
  const assessment = readAssessment(row.assessment);
  if (!assessment) return ["The saved automatic checks could not be read."];
  const revision = reviewHash(row);
  if (assessmentVerdict(assessment, revision) === "clear") return [];
  const reasons: string[] = [];
  if (assessment.revision !== revision) reasons.push("The text changed after the automatic checks, so this version is not checked.");
  const missing = missingComponents(assessment);
  if (missing.length > 0) reasons.push(`These checks have no result: ${missing.map((component) => COMPONENT_LABELS[component]).join(", ")}.`);
  for (const finding of openFindings(assessment)) reasons.push(finding.detail);
  return reasons.length > 0 ? reasons : ["The automatic checks did not all pass."];
}

/**
 * An article without one (the writer as it was): its research, the evidence
 * check and the format record.
 *
 * The research NOTES are not failures (3 Dec 2026, see
 * lib/articles/first-article-release.ts); a format hold, saved among them, is.
 */
function unassessedIssues(row: ApprovalRow): string[] {
  const failed: string[] = [];
  const research = readResearch(row.research);
  if (!research) {
    failed.push("No research is saved with this article, so its facts were not checked.");
  } else {
    if (research.status !== "ready") failed.push(`The research is ${research.status}: not enough sources were found.`);
    if (!research.quality?.checked) failed.push("The evidence check did not run to the end.");
    for (const issue of research.quality?.issues ?? []) failed.push(issue);
    for (const warning of research.warnings) if (warning.startsWith(FORMAT_HOLD_NOTE)) failed.push(warning);
  }
  const format = readFormatCheck(row.formatCheck);
  if (format?.verdict === "held" && !failed.some((reason) => reason.startsWith(FORMAT_HOLD_NOTE))) {
    failed.push(`${FORMAT_HOLD_NOTE} after one automatic correction: ${format.problems.join(" ")}`.trim());
  }
  return failed;
}

function missingComponents(assessment: ArticleAssessment): CheckComponent[] {
  const present = new Set(assessment.checks.map((check) => check.component));
  return MANDATORY_COMPONENTS.filter((component) => !present.has(component));
}

/* ------------------------------ checking again ------------------------------ */

/**
 * The saved checks run again on the text as it is now: free, local, no model
 * and no article slot (reassessArticle). Null for an article without an
 * assessment, or with one that cannot be read.
 *
 * `allowedUrls`: addresses the team itself put in the text since the last
 * check (placed network links, team links). Without them its own link would
 * come back as a finding.
 */
export function checkAgain(input: { article: ApprovalRow; allowedUrls?: string[]; now?: Date }): { assessment: ArticleAssessment; changed: boolean } | null {
  const stored = readAssessment(input.article.assessment);
  if (!stored) return null;
  const allowedUrls = [...new Set([...stored.basis.links.allowedUrls, ...(input.allowedUrls ?? [])])];
  const previous: ArticleAssessment = { ...stored, basis: { ...stored.basis, links: { ...stored.basis.links, allowedUrls } } };
  const fields: ReviewFields = {
    title: input.article.title,
    slug: input.article.slug,
    metaDescription: input.article.metaDescription,
    bodyHtml: input.article.bodyHtml,
    imageUrl: input.article.imageUrl,
    imageAlt: input.article.imageAlt,
  };
  const assessment = reassessArticle(previous, fields, readResearch(input.article.research), input.now);
  // The time alone is no news: an unchanged result is not written again.
  const result = (value: ArticleAssessment) => JSON.stringify([value.policy, value.revision, value.checks, value.basis.links.allowedUrls]);
  return { assessment, changed: result(assessment) !== result(stored) };
}

/* ------------------------------ human approval ------------------------------ */

export type HumanApproval =
  | { ok: true; /** Serious findings the administrator accepted, with their reason; empty when none stood. */ accepted: AssessmentCheck[]; reason: string | null }
  | { ok: false; error: string };

const findingKey = (check: AssessmentCheck) => `${check.component} ${check.code} ${check.field ?? ""} ${check.excerpt ?? ""}`;

/**
 * May an administrator approve this exact text? Without an assessment: yes, as
 * ever. Over warnings and missing results: yes, the review page shows them. A
 * serious finding must be corrected, or accepted knowingly: only findings the
 * page could show (the saved checks, of this very text) can be accepted, with
 * a written reason.
 */
export function humanApproval(input: {
  article: ApprovalRow;
  /** checkAgain's result for the same row. */
  current: ArticleAssessment | null;
  acceptFindings?: boolean;
  reason?: string | null;
}): HumanApproval {
  const blocks = (input.current?.checks ?? []).filter((check) => check.status === "block");
  if (blocks.length === 0) return { ok: true, accepted: [], reason: null };

  const parts = [...new Set(blocks.map((check) => COMPONENT_LABELS[check.component]))].join(", ");
  const found = `The automatic checks found ${blocks.length === 1 ? "a serious problem" : `${blocks.length} serious problems`} in this version (${parts}).`;
  if (input.acceptFindings !== true) {
    return { ok: false, error: `${found} Edit the text, which checks it again for free, or accept the findings with a reason under Automatic checks.` };
  }
  const stored = readAssessment(input.article.assessment);
  const shown = new Set(stored?.revision === reviewHash(input.article) ? stored.checks.filter((check) => check.status === "block").map(findingKey) : []);
  if (!blocks.every((check) => shown.has(findingKey(check)))) {
    return { ok: false, error: `${found} Not all of them were on your screen. Read them under Automatic checks, then approve again.` };
  }
  const reason = input.reason?.trim() ?? "";
  if (reason.length < MIN_ACCEPT_REASON) {
    return { ok: false, error: `Write why these findings are acceptable (at least ${MIN_ACCEPT_REASON} characters).` };
  }
  return { ok: true, accepted: blocks, reason: reason.slice(0, 1000) };
}

/** The serious findings of a saved assessment hold the article for the team: the customer cannot approve it. */
export function heldByChecks(row: ApprovalRow): boolean {
  return assessmentVerdict(readAssessment(row.assessment), reviewHash(row)) === "blocked";
}

/* ------------------------------ the review page ------------------------------ */

export type CheckFinding = {
  status: Exclude<CheckStatus, "pass" | "not_applicable">;
  label: string;
  field: string | null;
  detail: string;
  excerpt: string | null;
  nextStep: string;
};

/** What the administrator's review page shows of the saved checks. Never for a customer's page. */
export type ChecksView = {
  /** "unreadable": stored, but not in a shape this version reads. */
  verdict: "clear" | "review" | "blocked" | "unreadable";
  /** The checks are of an earlier text. */
  stale: boolean;
  assessedAt: string | null;
  findings: CheckFinding[];
  /** Mandatory checks without any result. */
  missing: string[];
};

/** Null for an article without an assessment: its page stays as it was. */
export function checksView(row: ApprovalRow): ChecksView | null {
  if (row.assessment == null) return null;
  const assessment = readAssessment(row.assessment);
  if (!assessment) return { verdict: "unreadable", stale: false, assessedAt: null, findings: [], missing: [] };
  const revision = reviewHash(row);
  return {
    verdict: assessmentVerdict(assessment, revision),
    stale: assessment.revision !== revision,
    assessedAt: assessment.assessedAt,
    findings: openFindings(assessment).map((check) => ({
      status: check.status as CheckFinding["status"],
      label: COMPONENT_LABELS[check.component],
      field: check.field ? FIELD_LABELS[check.field] : null,
      detail: check.detail,
      excerpt: check.excerpt,
      nextStep: check.status === "unavailable" ? "This check has no result for the current text. Read this part yourself before approving." : NEXT_STEPS[check.component],
    })),
    missing: missingComponents(assessment).map((component) => COMPONENT_LABELS[component]),
  };
}
