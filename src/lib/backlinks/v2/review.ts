import "server-only";

import { DEFAULT_PLACEMENT_CREDITS } from "@/lib/backlinks/managed";

import { anchorHistory, hostedThisMonth, linkEdges, receivingSites } from "./data";
import { readProfiles } from "./profiles";
import { rankForArticle, type RankedCandidate } from "./rank";
import { MAX_PARTNER_LINKS_PER_ARTICLE } from "./rules";
import { hostMonthlyCap, matchingV2Enabled } from "./settings";
import type { EligibilityReason } from "./quality";

/**
 * Backlink matching v2 on the admin review page (lib/admin/network.ts
 * getReviewArticle): with the switch on, the candidate list is RANKED rather
 * than alphabetical, and every candidate carries its score breakdown, the
 * rules it breaks and a suggested place for the link. With it off this
 * returns null and the page is exactly as before.
 */

export type ReviewMatching = {
  host: {
    profiled: boolean;
    eligible: boolean;
    reasons: EligibilityReason[];
    hostedThisMonth: number;
    cap: number;
  };
  partnerLinks: number;
  maxPartnerLinks: number;
  credits: number;
  ranked: RankedCandidate[];
};

/** The parts of the review page's own candidate rows this needs. */
type ReviewCandidate = {
  websiteId: string;
  domain: string;
  language: string | null;
  industry: string | null;
  relevant: boolean;
  reciprocal: boolean;
  linkedHere: boolean;
  meetsMinimum: boolean | null;
  available: number;
};

const ACTIVE = ["pending", "drafted", "published", "live"];

export async function matchingV2ForReview<C extends ReviewCandidate>(input: {
  article: { bodyHtml: string | null; websiteId: string; language: string | null; industry: string | null };
  hostNiche: string | null;
  candidates: C[];
  /** The candidates' network niches (network_sites.niche), when known. */
  niches?: ReadonlyMap<string, string | null>;
  placements: readonly { status: string }[];
}): Promise<{ ordered: C[]; matching: ReviewMatching } | null> {
  if (!(await matchingV2Enabled())) return null;

  const ids = input.candidates.map((c) => c.websiteId);
  const host = input.article.websiteId;
  const [profiles, receiving, edges, hosted, cap] = await Promise.all([
    readProfiles([host, ...ids]),
    receivingSites(ids),
    linkEdges(),
    hostedThisMonth([host]),
    hostMonthlyCap(),
  ]);
  const anchors = await anchorHistory([...receiving.values()].flatMap((site) => site.targets.map((t) => t.url)));
  const partnerLinks = input.placements.filter((p) => ACTIVE.includes(p.status)).length;
  const hostProfile = profiles.get(host) ?? null;

  const ranked = rankForArticle({
    html: input.article.bodyHtml ?? "",
    host: {
      websiteId: host,
      language: input.article.language,
      niche: input.hostNiche ?? input.article.industry,
      profile: hostProfile,
      hostedThisMonth: hosted.get(host) ?? 0,
    },
    cap,
    partnerLinks,
    credits: DEFAULT_PLACEMENT_CREDITS,
    candidates: input.candidates.map((c) => ({
      websiteId: c.websiteId,
      domain: c.domain,
      language: c.language,
      niche: input.niches?.get(c.websiteId) ?? c.industry,
      relevant: c.relevant,
      reciprocal: c.reciprocal,
      linkedHere: c.linkedHere,
      meetsMinimum: c.meetsMinimum,
      available: c.available,
    })),
    profiles,
    receiving,
    edges,
    anchors,
  });

  const position = new Map(ranked.map((r, i) => [r.websiteId, i]));
  const ordered = [...input.candidates].sort((a, b) => (position.get(a.websiteId) ?? 0) - (position.get(b.websiteId) ?? 0));
  return {
    ordered,
    matching: {
      host: {
        profiled: hostProfile !== null,
        eligible: hostProfile?.eligible ?? false,
        reasons: hostProfile?.reasons ?? [],
        hostedThisMonth: hosted.get(host) ?? 0,
        cap,
      },
      partnerLinks,
      maxPartnerLinks: MAX_PARTNER_LINKS_PER_ARTICLE,
      credits: DEFAULT_PLACEMENT_CREDITS,
      ranked,
    },
  };
}
