import type { FactsRecord } from "./business-facts";
import { formatOutcome, type FormatPlan, type FormatReview } from "./format-plan";

/**
 * What a generation's format check found, saved on the article
 * (articles.format_check, migration 0101) so Admin can show it. Before this
 * the plan and the verdicts existed only in the job's logs (Phase B plan,
 * section 4).
 *
 * The verdict, in words an administrator reads:
 *  - no_format: the format could not be chosen; the article was written as
 *    before, with nothing to check.
 *  - guide: a plain guide; it has no special format to deliver.
 *  - not_checked: the check was not run (too long) or could not finish.
 *  - delivers: the first draft delivered its format.
 *  - corrected: it did not, the one correction did, and its re-check said so.
 *  - held: still not delivered after the one correction (or the correction
 *    could not be checked); the article waits for a person.
 */
export type FormatVerdict = "no_format" | "guide" | "not_checked" | "delivers" | "corrected" | "held";

export type ArticleFormatCheck = {
  version: 1;
  checkedAt: string;
  plan: FormatPlan | null;
  firstCheck: FormatReview | null;
  /** A correction toward the format was applied to the draft. */
  corrected: boolean;
  recheck: FormatReview | null;
  verdict: FormatVerdict;
  /** Why it is held; empty otherwise. */
  problems: string[];
  /** Quality switch only: the business facts the writer was given, and which the saved text states. */
  businessFacts?: FactsRecord;
  /** Quality switch only: the writer's models and the site's own posts given as style examples. */
  writer?: { qualityV2: true; outlineModel: string; bodyModel: string; styleExamples: string[] };
};

export function formatVerdict(plan: FormatPlan | null, first: FormatReview | null, corrected: boolean, recheck: FormatReview | null): FormatVerdict {
  if (!plan) return "no_format";
  if (plan.format === "guide") return "guide";
  if (!first) return "not_checked";
  if (first.delivers) return "delivers";
  return formatOutcome(first, corrected, recheck).held ? "held" : "corrected";
}

export function formatCheckRecord(input: {
  plan: FormatPlan | null;
  firstCheck: FormatReview | null;
  corrected: boolean;
  recheck: FormatReview | null;
  now?: Date;
  businessFacts?: FactsRecord;
  writer?: ArticleFormatCheck["writer"];
}): ArticleFormatCheck {
  const outcome = formatOutcome(input.firstCheck, input.corrected, input.recheck);
  return {
    version: 1,
    checkedAt: (input.now ?? new Date()).toISOString(),
    plan: input.plan,
    firstCheck: input.firstCheck,
    corrected: input.corrected,
    recheck: input.recheck,
    verdict: formatVerdict(input.plan, input.firstCheck, input.corrected, input.recheck),
    problems: outcome.held ? outcome.problems : [],
    ...(input.businessFacts ? { businessFacts: input.businessFacts } : {}),
    ...(input.writer ? { writer: input.writer } : {}),
  };
}

/**
 * The format result as the final check reads it (final-check.ts). An article
 * that had no special format to deliver has nothing left to check. One that
 * had, and whose check did not run (too long) or did not finish, is not
 * checked, and says so.
 */
export function assessmentFormat(record: Pick<ArticleFormatCheck, "verdict" | "problems">): { held: boolean; problems: string[]; checked: boolean } {
  return { held: record.verdict === "held", problems: record.problems, checked: record.verdict !== "not_checked" };
}

/** A stored value read back: anything that is not a record of this shape reads as none. */
export function readFormatCheck(value: unknown): ArticleFormatCheck | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<ArticleFormatCheck>;
  return record.version === 1 && typeof record.verdict === "string" ? (record as ArticleFormatCheck) : null;
}
