import { nicheGroup } from "@/lib/backlinks/matching";

import { daysSince, readQuality, type SiteQuality } from "./quality";
import { cosine, topicOverlap, type Topic } from "./topics";
import { WEIGHTS, type ScoreParts } from "./weights";

/**
 * Backlink matching v2: the match score of one pair, 0-1, from six parts,
 * each 0-1 (Daniel's ticket 2026-12-12):
 *
 *   topic          35%  are the two websites about the same things
 *   editorial      25%  how good the CANDIDATE's content is
 *   site quality   15%  how trustworthy the CANDIDATE's website is
 *   language       10%  do readers of one read the other
 *   placement fit  10%  is there a natural place for this link
 *   reliability     5%  will the link stay
 *
 * THE CANDIDATE is the website being ranked: the receiving website in an
 * article's list (a link vouches for the site it points to, so the host's
 * readers should land on good content), the host in the replacement list.
 *
 * Hard rules (swap, loop, caps, repeats, eligibility) are not part of the
 * score: they block a candidate whatever it scores (lib/backlinks/v2/rules.ts).
 */

export { WEIGHTS, type ScoreParts } from "./weights";

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/* ------------------------------------------------------------------------ */
/* Topic                                                                    */
/* ------------------------------------------------------------------------ */

/**
 * Embedding cosines of two unrelated websites sit around 0.1-0.2 and of two
 * in the same market around 0.6+ (text-embedding-3-small, which pages use).
 * EMBEDDING_FLOOR maps to 0 and EMBEDDING_CEIL to 1, linearly.
 */
export const EMBEDDING_FLOOR = 0.2;
export const EMBEDDING_CEIL = 0.75;

export type TopicSide = { topics: readonly Topic[]; embedding: readonly number[] | null; niche: string | null };

/**
 * topic = 0.6 x embedding similarity + 0.4 x keyword-topic overlap, when
 * both websites have a topic embedding; the keyword overlap alone when not.
 * The coarse niche groups (lib/backlinks/matching.ts) are a floor, never a
 * ceiling: the same group is worth at least 0.4. When either website has no
 * topics or embedding to read yet and neither niche is known, 0.2 - a young
 * website is not scored as unrelated for lack of pages.
 */
export function topicScore(a: TopicSide, b: TopicSide): number {
  const keywords = topicOverlap(a.topics, b.topics);
  const cos = cosine(a.embedding, b.embedding);
  const embedding = cos === null ? null : clamp01((cos - EMBEDDING_FLOOR) / (EMBEDDING_CEIL - EMBEDDING_FLOOR));
  const fine = embedding === null ? keywords : 0.6 * embedding + 0.4 * keywords;
  const groupA = nicheGroup(a.niche);
  const groupB = nicheGroup(b.niche);
  const unread = (side: TopicSide) => side.topics.length === 0 && !side.embedding;
  const floor =
    groupA !== null && groupA === groupB ? 0.4 : groupA === null && groupB === null && (unread(a) || unread(b)) ? 0.2 : 0;
  return round3(clamp01(Math.max(fine, floor)));
}

/* ------------------------------------------------------------------------ */
/* Editorial quality                                                        */
/* ------------------------------------------------------------------------ */

export type EditorialInput = {
  words: number | null;
  hasTitle: boolean;
  hasMeta: boolean;
  hasH1: boolean;
  headings: number | null;
};

/** Words at which length scores in full. */
export const EDITORIAL_FULL_WORDS = 1200;
/** Headings at which depth scores in full. */
export const EDITORIAL_FULL_HEADINGS = 4;

/**
 * editorial = 0.5 x length (words / 1200, capped) + 0.25 x structure (title,
 * meta description and H1 present, a third each) + 0.25 x depth (headings / 4,
 * capped). Unknown length or depth counts half.
 */
export function editorialScore(input: EditorialInput): number {
  const length = input.words === null ? 0.5 : clamp01(input.words / EDITORIAL_FULL_WORDS);
  const structure = (Number(input.hasTitle) + Number(input.hasMeta) + Number(input.hasH1)) / 3;
  const depth = input.headings === null ? 0.5 : clamp01(input.headings / EDITORIAL_FULL_HEADINGS);
  return round3(0.5 * length + 0.25 * structure + 0.25 * depth);
}

/** The editorial input of a whole website, from its profile (when the exact page was not crawled). */
export function siteEditorialInput(quality: SiteQuality): EditorialInput {
  return {
    words: quality.avgWords,
    hasTitle: quality.pages > 0,
    hasMeta: (quality.metaShare ?? 0) >= 0.5,
    hasH1: quality.pages > 0,
    headings: quality.avgHeadings,
  };
}

/* ------------------------------------------------------------------------ */
/* Site quality                                                             */
/* ------------------------------------------------------------------------ */

/** DataForSEO Rank at which authority scores in full. */
export const AUTHORITY_FULL = 60;
/** Clicks + sessions over 28 days at which traffic scores in full (log scale). */
export const TRAFFIC_FULL = 2000;

/**
 * site quality =
 *   0.35 x authority  (Rank / 60, capped; unknown 0.4)
 * + 0.20 x traffic    (log10(1 + t) / log10(1 + 2000), capped; no data 0.5)
 * + 0.15 x not thin   (1 - thin-page share; unknown 0.5)
 * + 0.15 x no spam    (1 - 0.25 per spam-word hit, floored at 0)
 * + 0.05 x outbound   (1 until 0.5 partner links per live article, 0 at 2)
 * + 0.10 x activity   (1 if active within 30 days, 0 at 180, linear; never 0)
 */
export function siteQualityScore(quality: SiteQuality, now: Date = new Date()): number {
  const authority = quality.authority === null ? 0.4 : clamp01(quality.authority / AUTHORITY_FULL);
  const traffic = quality.traffic28d === null ? 0.5 : clamp01(Math.log10(1 + Math.max(0, quality.traffic28d)) / Math.log10(1 + TRAFFIC_FULL));
  const notThin = quality.thinShare === null ? 0.5 : clamp01(1 - quality.thinShare);
  const noSpam = clamp01(1 - 0.25 * quality.spamHits);
  const outbound = quality.outboundPerArticle === null ? 1 : clamp01(1 - Math.max(0, quality.outboundPerArticle - 0.5) / 1.5);
  const idle = daysSince(quality.lastActivityAt, now);
  const activity = idle === null ? 0 : idle <= 30 ? 1 : clamp01(1 - (idle - 30) / 150);
  return round3(0.35 * authority + 0.2 * traffic + 0.15 * notThin + 0.15 * noSpam + 0.05 * outbound + 0.1 * activity);
}

/* ------------------------------------------------------------------------ */
/* Language                                                                 */
/* ------------------------------------------------------------------------ */

/** The primary subtag: "en-GB" and "en" are the same language for readers. */
function primary(language: string | null | undefined): string | null {
  const value = String(language ?? "").trim().toLowerCase();
  return value ? value.split(/[-_]/)[0] : null;
}

/** language = 1 same language, 0.5 when either is unknown, 0 when different (placement refuses that pair anyway). */
export function languageScore(a: string | null | undefined, b: string | null | undefined): number {
  const left = primary(a);
  const right = primary(b);
  if (!left || !right) return 0.5;
  return left === right ? 1 : 0;
}

/* ------------------------------------------------------------------------ */
/* Placement fit                                                            */
/* ------------------------------------------------------------------------ */

/**
 * placement fit, in an article: 0 when no paragraph can carry the link
 * naturally (no anchor found); otherwise 0.3 + 0.7 x the chosen paragraph's
 * relevance to the target page (lib/backlinks/v2/placement.ts).
 *
 * For a host in the replacement list (no article chosen yet): 1 when it has
 * an article waiting for review that the link could go into, else 0.3.
 */
export function placementFitScore(input: { anchorFound: boolean; paragraphRelevance: number } | { waitingArticles: number }): number {
  if ("waitingArticles" in input) return input.waitingArticles > 0 ? 1 : 0.3;
  return input.anchorFound ? round3(0.3 + 0.7 * clamp01(input.paragraphRelevance)) : 0;
}

/* ------------------------------------------------------------------------ */
/* Reliability                                                              */
/* ------------------------------------------------------------------------ */

/**
 * reliability = 0.6 x connection freshness (1 if seen within 7 days, 0 at 60,
 * linear; never seen 0) + 0.4 x kept ratio (the share of links it hosted that
 * are still on the page; 0.8 for a website with no history yet).
 */
export function reliabilityScore(quality: SiteQuality, now: Date = new Date()): number {
  const seen = daysSince(quality.connectionSeenAt, now);
  const fresh = seen === null ? 0 : seen <= 7 ? 1 : clamp01(1 - (seen - 7) / 53);
  const kept = quality.keptRatio === null ? 0.8 : clamp01(quality.keptRatio);
  return round3(0.6 * fresh + 0.4 * kept);
}

/* ------------------------------------------------------------------------ */
/* Total                                                                    */
/* ------------------------------------------------------------------------ */

/** The weighted total, 0-1, rounded to 3 decimals. */
export function totalScore(parts: ScoreParts): number {
  let total = 0;
  for (const key of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) total += WEIGHTS[key] * clamp01(parts[key]);
  return round3(total);
}

/**
 * Spread across hosts (replacement list only): a host that already gave links
 * this month ranks a little lower, 5% per link, at most 20%, so links spread
 * over the network instead of piling onto the best-scoring site.
 */
export function spreadFactor(hostedThisMonth: number): number {
  return 1 - Math.min(0.2, 0.05 * Math.max(0, hostedThisMonth));
}

export { readQuality };
