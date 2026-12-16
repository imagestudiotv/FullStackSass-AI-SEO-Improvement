import "server-only";

import type { MeasureAi } from "@/lib/ai/article-tasks";
import { recordPipelineEvent, type PipelineEvent } from "@/lib/pipeline-events";

import { readBannerCustom } from "./blocks/banner-html";
import { checkArticleEvidence } from "./evidence-check";
import { assessArticle, draftFindings } from "./final-check";
import { assessmentFormat, type ArticleFormatCheck } from "./format-record";
import type { ArticleBrief } from "./generate";
import { ASSESSMENT_POLICY, assessmentVerdict, type ArticleAssessment, type AssessmentBasis, type AssessmentCheck, type ExcludedSeller, type ResearchDiagnostics, type VoicePlan } from "./guard-types";
import { checkResearchEvidence } from "./research";
import type { ResearchBrief, ResearchSource } from "./research-types";
import { reviewHash, type ReviewFields } from "./review";

/**
 * What the generation job (inngest/functions/generate-article.ts) does only
 * for an article on the "Safer articles" switch (article-guard.ts), kept here
 * so the job itself changes as little as possible. `brief.guarded`, decided in
 * its first step, is the only thing asked here.
 */

/** What the research step found, and which sellers it refused and why. */
export type FoundSources = { sources: ResearchSource[]; diagnostics: ResearchDiagnostics | null; excluded: ExcludedSeller[] };

/** The research step's stored result. A run that took that step before this build stored the sources alone. */
export function readFoundSources(stored: ResearchSource[] | FoundSources): FoundSources {
  return Array.isArray(stored) ? { sources: stored, diagnostics: null, excluded: [] } : stored;
}

const NEUTRAL: VoicePlan = { person: "neutral", basis: "default" };

/** What else on the finished page is the business's own word: its facts sheet, which the blocks use, and the banner texts and button it typed itself. */
export type OwnWordsOnPage = { statements: string[]; urls: string[] };

export function ownWordsOnPage(facts: { text: string }[], articleBanner: unknown): OwnWordsOnPage {
  const { buttonUrl, buttonText, headerHeadline, headerLine, footerHeadline, footerLine } = readBannerCustom(articleBanner);
  const typed = [buttonText, headerHeadline, headerLine, footerHeadline, footerLine].filter((text): text is string => Boolean(text));
  return { statements: [...facts.map((fact) => fact.text), ...typed], urls: buttonUrl ? [buttonUrl] : [] };
}

/** Everything the article is compared with, from the brief its writer had; null when the article is not on the switch. */
export function assessmentBasis(brief: ArticleBrief, run: { carriedUrls: string[]; excludedSellers: ExcludedSeller[]; own?: OwnWordsOnPage | null }): AssessmentBasis | null {
  if (!brief.guarded || !brief.seller) return null;
  const statements = [
    brief.description, ...brief.services, ...brief.usps, ...brief.facts, ...(brief.siteFacts ?? []).map((fact) => fact.text),
    // What the customer typed for the writer is its own word too ("we deliver free in the city").
    brief.articleInstructions, brief.customInstructions, ...(run.own?.statements ?? []),
  ];
  return {
    topic: { title: brief.title, targetKeyword: brief.targetKeyword, intent: brief.intent },
    language: brief.language,
    seller: brief.seller,
    excludedSellers: run.excludedSellers,
    offers: brief.offers ?? [],
    ownStatements: [...new Set(statements.filter((text): text is string => Boolean(text?.trim())))],
    voice: brief.voice ?? NEUTRAL,
    links: {
      allowedUrls: [...new Set([brief.backlink?.url, ...run.carriedUrls, ...(run.own?.urls ?? []), ...brief.socialLinks.map((link) => link.url)].filter((url): url is string => Boolean(url)))],
      internalLinkTarget: brief.internalLinkTarget ?? 0,
      sources: Boolean(brief.articleSources),
    },
  };
}

/**
 * The evidence check of one draft. On the switch it is the meaning check,
 * which also runs when research is incomplete, with what code alone can prove
 * (another seller's name, an unknown amount, an unsupported promise) added to
 * its list, so the correction that follows removes both. Otherwise the check
 * as it was.
 */
export async function checkDraft(
  html: string, brief: ArticleBrief, research: ResearchBrief, basis: AssessmentBasis | null, measure?: MeasureAi,
): Promise<NonNullable<ResearchBrief["quality"]>> {
  if (!basis) return checkResearchEvidence(html, brief, research, measure);
  const quality = await checkArticleEvidence(html, brief, research, measure);
  return quality.checked ? { ...quality, issues: [...new Set([...quality.issues, ...draftFindings(html, basis, research)])] } : quality;
}

/**
 * The finished article's assessment, and whether a person has to look at it
 * first. `kept` is what a rewrite took over from the article it replaces
 * (rewrite-keep.ts): its own links are allowed, and what could not be kept is
 * a finding like any other.
 */
export function finalAssessment(input: {
  basis: AssessmentBasis | null;
  article: ReviewFields;
  research: ResearchBrief | null;
  researchMode: "off" | "pilot" | "on";
  formatCheck: ArticleFormatCheck;
  kept?: { findings: AssessmentCheck[]; links: string[] } | null;
}): { assessment: ArticleAssessment | null; held: boolean } {
  const { article, research, researchMode, kept } = input;
  if (!input.basis) return { assessment: null, held: false };
  const { links } = input.basis;
  const basis: AssessmentBasis = kept?.links.length ? { ...input.basis, links: { ...links, allowedUrls: [...new Set([...links.allowedUrls, ...kept.links])] } } : input.basis;
  let assessment: ArticleAssessment;
  try {
    assessment = assessArticle({ article, basis, research, researchMode, format: assessmentFormat(input.formatCheck) });
    if (kept?.findings.length) assessment = { ...assessment, checks: [...assessment.checks, ...kept.findings] };
  } catch (error) {
    // A written article is never lost to a fault in its checks: it is saved and held, saying so.
    console.error("[articles] the final checks could not run", error instanceof Error ? error.name : "unknown");
    assessment = {
      version: 1, policy: ASSESSMENT_POLICY, revision: reviewHash(article), assessedAt: new Date().toISOString(), basis,
      checks: [{ component: "evidence", status: "unavailable", code: "checks_failed", field: null, detail: "The automatic checks could not run on this article. Check it again, or read it in full.", excerpt: null }],
    };
  }
  return { assessment, held: assessmentVerdict(assessment, assessment.revision) !== "clear" };
}

/** The checks that were not simply passed, as "code: status": counts for Admin, never the article's words. */
export function openChecks(assessment: ArticleAssessment): Record<string, string> {
  return Object.fromEntries(assessment.checks.filter((item) => !["pass", "not_applicable"].includes(item.status)).map((item) => [item.code, item.status]));
}

/** Records what a step of this run could not do (lib/pipeline-events.ts), once per run however often a step is repeated. */
export function runEvents(run: { key: string; articleId: string; websiteId: string }) {
  return (stage: PipelineEvent["stage"], code: string, level: PipelineEvent["level"] = "warning", detail?: PipelineEvent["detail"]) =>
    recordPipelineEvent({ stage, code, level, websiteId: run.websiteId, articleId: run.articleId, detail, dedupeKey: `${run.key}:${stage}:${code}` });
}
