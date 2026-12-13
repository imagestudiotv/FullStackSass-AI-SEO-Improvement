import { comparableLinkUrl } from "@/lib/backlinks/follow";

import type { AnchorUse } from "./anchors";
import type { ReceivingSite, ReceivingTarget } from "./data";
import { suggestPlacement, type Suggestion } from "./placement";
import { readQuality, type EligibilityReason } from "./quality";
import { graphBlocks, type BlockReason, type LinkEdge } from "./rules";
import {
  editorialScore,
  languageScore,
  placementFitScore,
  reliabilityScore,
  siteEditorialInput,
  siteQualityScore,
  spreadFactor,
  topicScore,
  totalScore,
  type ScoreParts,
} from "./score";
import type { SiteProfile } from "./profiles";
import { sharedTopics } from "./topics";

/**
 * Backlink matching v2: ranking the receiving websites for ONE article.
 * Pure - lib/backlinks/v2/review.ts loads the data and calls rankForArticle.
 *
 * Every candidate gets the six-part score (lib/backlinks/v2/score.ts), the
 * hard rules it breaks (lib/backlinks/v2/rules.ts, plus the existing ones the
 * review page already knew: relevance, language, minimum authority, credits,
 * already linked) and, for the best SUGGESTED_LIMIT that break none, the
 * suggested target page, anchor and paragraph. Unblocked candidates come
 * first, best score first; blocked ones after, also best first; ties by domain.
 */

/** Candidates that get a suggestion (placing a link into the text is tried for each, so this is bounded). */
export const SUGGESTED_LIMIT = 10;

export type CandidateFacts = {
  websiteId: string;
  domain: string;
  language: string | null;
  niche: string | null;
  /** The existing rules, as the review page computes them (lib/admin/network.ts Candidate). */
  relevant: boolean;
  reciprocal: boolean;
  linkedHere: boolean;
  meetsMinimum: boolean | null;
  available: number;
};

export type RankedCandidate = {
  websiteId: string;
  domain: string;
  /** 0-100. */
  score: number;
  parts: ScoreParts;
  /** "Why it fits" chips. */
  why: string[];
  blocks: BlockReason[];
  eligibilityReasons: EligibilityReason[];
  suggestion: Suggestion | null;
};

export type ArticleRankInput = {
  html: string;
  host: { websiteId: string; language: string | null; niche: string | null; profile: SiteProfile | null; hostedThisMonth: number };
  cap: number;
  /** Partner links already in the article (active statuses). */
  partnerLinks: number;
  credits: number;
  candidates: readonly CandidateFacts[];
  profiles: ReadonlyMap<string, SiteProfile>;
  receiving: ReadonlyMap<string, ReceivingSite>;
  edges: readonly LinkEdge[];
  anchors: ReadonlyMap<string, AnchorUse[]>;
};

const pct = (value: number) => Math.round(value * 100);
const compact = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.hostname.replace(/^www\./, "") : parsed.pathname;
  } catch {
    return url;
  }
}

function editorialFor(target: ReceivingTarget | undefined, profile: SiteProfile | null): number {
  if (target?.crawled) {
    return editorialScore({
      words: target.words,
      hasTitle: Boolean(target.title?.trim()),
      hasMeta: Boolean(target.meta?.trim()),
      hasH1: Boolean(target.h1?.trim()),
      headings: Array.isArray(target.headings) ? target.headings.length : null,
    });
  }
  return editorialScore(siteEditorialInput(profile?.quality ?? readQuality({})));
}

export function rankForArticle(input: ArticleRankInput, now: Date = new Date()): RankedCandidate[] {
  const hostProfile = input.host.profile;
  const hostBlocks: BlockReason[] = [];
  if (!hostProfile) hostBlocks.push("no_profile");
  else if (!hostProfile.eligible) hostBlocks.push("host_ineligible");

  const scored = input.candidates.map((candidate) => {
    const profile = input.profiles.get(candidate.websiteId) ?? null;
    const quality = profile?.quality ?? readQuality({});
    const site = input.receiving.get(candidate.websiteId);
    const blocks: BlockReason[] = [...hostBlocks];
    if (!profile) blocks.push("no_profile");
    else if (!profile.eligible) blocks.push("target_ineligible");
    if (candidate.linkedHere) blocks.push("already_linked");
    if (!candidate.relevant) blocks.push("not_related");
    if (languageScore(input.host.language, candidate.language) === 0) blocks.push("language");
    if (candidate.meetsMinimum === false) blocks.push("min_authority");
    if (candidate.available < input.credits) blocks.push("no_credits");
    if (candidate.reciprocal) blocks.push("swap");
    for (const block of graphBlocks(
      {
        edges: input.edges,
        host: input.host.websiteId,
        target: candidate.websiteId,
        hostedThisMonth: input.host.hostedThisMonth,
        cap: input.cap,
        partnerLinksInArticle: input.partnerLinks,
      },
      now,
    )) {
      if (!blocks.includes(block)) blocks.push(block);
    }

    const topic = topicScore(
      { topics: hostProfile?.topics ?? [], embedding: hostProfile?.embedding ?? null, niche: input.host.niche },
      { topics: profile?.topics ?? [], embedding: profile?.embedding ?? null, niche: candidate.niche },
    );
    const parts: ScoreParts = {
      topic,
      editorial: editorialFor(site?.targets[0], profile),
      siteQuality: siteQualityScore(quality, now),
      language: languageScore(input.host.language, candidate.language),
      placementFit: 0,
      reliability: reliabilityScore(quality, now),
    };
    return { candidate, profile, site, blocks, parts };
  });

  // Suggestions for the best unblocked candidates, by their score without placement fit.
  const order = [...scored].filter((s) => s.blocks.length === 0).sort((a, b) => totalScore(b.parts) - totalScore(a.parts));
  const suggestions = new Map<string, Suggestion | null>();
  for (const entry of order.slice(0, SUGGESTED_LIMIT)) {
    if (!entry.site) {
      suggestions.set(entry.candidate.websiteId, null);
      continue;
    }
    const suggestion = suggestPlacement(
      input.html,
      {
        brandName: entry.site.brandName,
        domain: entry.site.domain,
        topics: entry.profile?.topics ?? [],
        targets: entry.site.targets,
        anchorHistory: (url) => input.anchors.get(comparableLinkUrl(url)) ?? [],
      },
      now,
    );
    suggestions.set(entry.candidate.websiteId, suggestion);
  }

  const ranked: RankedCandidate[] = scored.map(({ candidate, profile, site, blocks, parts }) => {
    const suggestion = suggestions.get(candidate.websiteId) ?? null;
    if (suggestion) {
      parts.placementFit = placementFitScore({ anchorFound: true, paragraphRelevance: suggestion.paragraphRelevance });
      parts.editorial = editorialFor(site?.targets.find((t) => t.url === suggestion.targetUrl), profile);
    } else if (suggestions.has(candidate.websiteId)) {
      blocks.push("no_anchor");
    }
    const why: string[] = [];
    const shared = sharedTopics(input.host.profile?.topics ?? [], profile?.topics ?? []);
    if (shared.length) why.push(`Topics: ${shared.join(", ")}`);
    else if (parts.topic >= 0.4) why.push("Related field");
    if (parts.language === 1 && candidate.language) why.push(`Same language (${candidate.language})`);
    const quality = profile?.quality;
    if (quality?.authority != null) why.push(`DA ${quality.authority}`);
    if (quality?.traffic28d != null) why.push(`${compact(quality.traffic28d)} visits / 28 days`);
    if (quality?.liveArticles) why.push(`${quality.liveArticles} live article${quality.liveArticles === 1 ? "" : "s"}`);
    if (suggestion) why.push(`Paragraph ${suggestion.paragraphIndex + 1} fits ${pathOf(suggestion.targetUrl)}`);
    return {
      websiteId: candidate.websiteId,
      domain: candidate.domain,
      score: pct(totalScore(parts)),
      parts,
      why,
      blocks,
      eligibilityReasons: profile?.reasons ?? [],
      suggestion,
    };
  });

  return ranked.sort(
    (a, b) => Number(a.blocks.length > 0) - Number(b.blocks.length > 0) || b.score - a.score || a.domain.localeCompare(b.domain),
  );
}

/* ------------------------------------------------------------------------ */
/* Hosts for a target (replacement list)                                    */
/* ------------------------------------------------------------------------ */

export type HostFacts = {
  websiteId: string;
  domain: string;
  language: string | null;
  niche: string | null;
  /** Its articles waiting in the review queue (where a replacement could go). */
  waitingArticles: number;
  hostedThisMonth: number;
};

export type RankedHost = { websiteId: string; domain: string; score: number; parts: ScoreParts; why: string[]; blocks: BlockReason[]; waitingArticles: number };

/**
 * Ranking HOSTS for one receiving website - to replace a link that was
 * removed. The same six parts, with the host as the candidate (its editorial
 * and site quality, its reliability), placement fit from whether it has an
 * article waiting for review, and the score multiplied by spreadFactor so
 * links spread across hosts. The old host is not offered again.
 */
export function rankHostsForTarget(
  input: {
    target: { websiteId: string; language: string | null; niche: string | null; profile: SiteProfile | null };
    excludeHost: string | null;
    hosts: readonly HostFacts[];
    profiles: ReadonlyMap<string, SiteProfile>;
    edges: readonly LinkEdge[];
    cap: number;
    relevant: (hostNiche: string | null) => boolean;
  },
  now: Date = new Date(),
): RankedHost[] {
  const ranked = input.hosts
    .filter((host) => host.websiteId !== input.target.websiteId && host.websiteId !== input.excludeHost)
    .map((host) => {
      const profile = input.profiles.get(host.websiteId) ?? null;
      const quality = profile?.quality ?? readQuality({});
      const blocks: BlockReason[] = [];
      if (!profile) blocks.push("no_profile");
      else if (!profile.eligible) blocks.push("host_ineligible");
      if (!input.relevant(host.niche)) blocks.push("not_related");
      if (languageScore(host.language, input.target.language) === 0) blocks.push("language");
      for (const block of graphBlocks(
        { edges: input.edges, host: host.websiteId, target: input.target.websiteId, hostedThisMonth: host.hostedThisMonth, cap: input.cap },
        now,
      )) {
        blocks.push(block);
      }
      const parts: ScoreParts = {
        topic: topicScore(
          { topics: profile?.topics ?? [], embedding: profile?.embedding ?? null, niche: host.niche },
          { topics: input.target.profile?.topics ?? [], embedding: input.target.profile?.embedding ?? null, niche: input.target.niche },
        ),
        editorial: editorialScore(siteEditorialInput(quality)),
        siteQuality: siteQualityScore(quality, now),
        language: languageScore(host.language, input.target.language),
        placementFit: placementFitScore({ waitingArticles: host.waitingArticles }),
        reliability: reliabilityScore(quality, now),
      };
      const why: string[] = [];
      const shared = sharedTopics(profile?.topics ?? [], input.target.profile?.topics ?? []);
      if (shared.length) why.push(`Topics: ${shared.join(", ")}`);
      if (quality.authority !== null) why.push(`DA ${quality.authority}`);
      why.push(host.waitingArticles > 0 ? `${host.waitingArticles} article${host.waitingArticles === 1 ? "" : "s"} waiting for review` : "No article waiting yet");
      if (host.hostedThisMonth > 0) why.push(`${host.hostedThisMonth} link${host.hostedThisMonth === 1 ? "" : "s"} given this month`);
      return {
        websiteId: host.websiteId,
        domain: host.domain,
        score: pct(totalScore(parts) * spreadFactor(host.hostedThisMonth)),
        parts,
        why,
        blocks,
        waitingArticles: host.waitingArticles,
      };
    });
  return ranked.sort(
    (a, b) => Number(a.blocks.length > 0) - Number(b.blocks.length > 0) || b.score - a.score || a.domain.localeCompare(b.domain),
  );
}
