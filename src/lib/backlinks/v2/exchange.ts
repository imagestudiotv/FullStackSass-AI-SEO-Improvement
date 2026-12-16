import "server-only";

import { eq } from "drizzle-orm";

import { comparableLinkUrl } from "@/lib/backlinks/follow";
import { linkPhrase, linksTo, siteScope } from "@/lib/articles/link-guard";
import { db } from "@/lib/db";
import { backlinkRequests, placements, websites } from "@/lib/db/schema";

import { anchorHistory, linkEdges, receivingSites } from "./data";
import { paragraphOfLink, suggestPlacement, type Suggestion } from "./placement";
import { readProfiles, refreshProfile, type SiteProfile } from "./profiles";
import { rankHostsForTarget } from "./rank";
import { hostMonthlyCap, matchingV2Enabled } from "./settings";

/**
 * Backlink matching v2 on the AUTOMATIC Backlink Exchange path, for when it
 * runs (lib/backlinks/stalled.ts -> lib/backlinks/matching.ts findHost; the
 * article writer, inngest/functions/generate-article.ts). Both functions are
 * no-ops while the switch is off.
 */

/** Missing profiles computed on the spot per findHost call (each is a handful of reads). */
export const ON_DEMAND_PROFILES = 5;

/**
 * Stored profiles for these websites, with up to `limit` missing ones
 * computed and stored now (in the order given) - a website that joined
 * between two weekly runs, or the switch turned on before "Recompute
 * profiles". One that fails is left missing.
 */
async function profilesWithMissing(websiteIds: string[], limit: number): Promise<Map<string, SiteProfile>> {
  const profiles = await readProfiles(websiteIds);
  const missing = [...new Set(websiteIds)].filter((id) => !profiles.has(id)).slice(0, Math.max(0, limit));
  for (const id of missing) {
    try {
      const profile = await refreshProfile(id);
      if (profile) profiles.set(id, profile);
    } catch (error) {
      console.error("[backlinks v2] profile not computed on demand", id, error);
    }
  }
  return profiles;
}

/**
 * findHost's candidates (already relevant, in language, under their own cap,
 * no reciprocal link), filtered by v2's hard rules - eligibility, swaps,
 * loops, the v2 monthly cap, the same host twice in 180 days - and ordered by
 * v2 score (with the spread across hosts). Null while the switch is off: the
 * caller keeps its own order.
 *
 * A host with no profile yet (still none after ON_DEMAND_PROFILES are
 * computed now) is not shut out: the graph rules still apply to it, and it
 * comes after the scored hosts in findHost's own order - so automatic
 * matching never stops because profiles have not been computed.
 */
export async function v2HostOrder(
  input: {
    requesterWebsiteId: string;
    language: string | null;
    niche: string | null;
    hosts: readonly { websiteId: string; domain: string; niche: string | null; linksGivenThisMonth: number }[];
  },
  options: { computeLimit?: number } = {},
): Promise<string[] | null> {
  if (!(await matchingV2Enabled())) return null;
  if (input.hosts.length === 0) return [];
  const [profiles, edges, cap] = await Promise.all([
    profilesWithMissing([input.requesterWebsiteId, ...input.hosts.map((h) => h.websiteId)], options.computeLimit ?? ON_DEMAND_PROFILES),
    linkEdges(),
    hostMonthlyCap(),
  ]);
  const ranked = rankHostsForTarget({
    target: { websiteId: input.requesterWebsiteId, language: input.language, niche: input.niche, profile: profiles.get(input.requesterWebsiteId) ?? null },
    excludeHost: null,
    hosts: input.hosts.map((host) => ({
      websiteId: host.websiteId,
      domain: host.domain,
      // findHost already matched the language.
      language: input.language,
      niche: host.niche,
      // The host's next generated article carries the link.
      waitingArticles: 1,
      hostedThisMonth: host.linksGivenThisMonth,
    })),
    profiles,
    edges,
    cap,
    relevant: () => true,
  });
  const scored = ranked.filter((host) => host.blocks.length === 0).map((host) => host.websiteId);
  // Unprofiled hosts that break no other rule, in findHost's order (the input order).
  const unprofiled = new Set(ranked.filter((host) => host.blocks.length > 0 && host.blocks.every((block) => block === "no_profile")).map((host) => host.websiteId));
  return [...scored, ...input.hosts.map((host) => host.websiteId).filter((id) => unprofiled.has(id))];
}

/**
 * For the article writer: puts an automatic partner link into the most
 * relevant paragraph of a generated article, on varied anchor words, when
 * the model did not already link it. Returns the article unchanged (placed
 * null) while the switch is off or when no paragraph fits - the placement
 * then stays pending for the next article, as today.
 *
 * Called by the article writer (inngest/functions/generate-article.ts, its
 * own "place-partner-link" step right after "add-internal-links", owner OK
 * 14 Dec 2026), so the saved article and its banners/blocks carry the link.
 */
export async function placeAutomaticLinkV2(input: {
  html: string;
  placementId: string;
  targetUrl: string;
  hostWebsiteId: string;
}): Promise<{ html: string; placed: Suggestion | null }> {
  if (!(await matchingV2Enabled())) return { html: input.html, placed: null };
  const [row] = await db
    .select({ beneficiaryWebsiteId: backlinkRequests.websiteId })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(eq(placements.id, input.placementId))
    .limit(1);
  const [host] = await db.select({ url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, input.hostWebsiteId)).limit(1);
  if (!row || !host) return { html: input.html, placed: null };

  if (linksTo(input.html, input.targetUrl)) {
    const paragraphIndex = paragraphOfLink(input.html, input.targetUrl);
    if (paragraphIndex !== null) await db.update(placements).set({ paragraphIndex }).where(eq(placements.id, input.placementId));
    return { html: input.html, placed: null };
  }

  const suggestion = await suggestForTarget(input.html, { placementId: input.placementId, targetUrl: input.targetUrl });
  if (!suggestion) return { html: input.html, placed: null };
  const linked = linkPhrase(input.html, suggestion.anchor, input.targetUrl, siteScope(host).hosts);
  if (!linked.linked) return { html: input.html, placed: null };
  await db
    .update(placements)
    .set({ anchor: suggestion.anchor, anchorKind: suggestion.anchorKind, paragraphIndex: paragraphOfLink(linked.html, input.targetUrl) ?? suggestion.paragraphIndex })
    .where(eq(placements.id, input.placementId));
  return { html: linked.html, placed: suggestion };
}

/**
 * Where in this article a link of the placement fits best, and on which of
 * its words; null when no paragraph fits. Reads only, whatever the switch
 * says: a rewrite puts a link it lost back with it (../rewrite-links.ts).
 */
export async function suggestForTarget(html: string, input: { placementId: string; targetUrl: string }): Promise<Suggestion | null> {
  const [row] = await db
    .select({ beneficiaryWebsiteId: backlinkRequests.websiteId })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(eq(placements.id, input.placementId))
    .limit(1);
  if (!row) return null;
  const [sites, profiles] = await Promise.all([receivingSites([row.beneficiaryWebsiteId]), readProfiles([row.beneficiaryWebsiteId])]);
  const site = sites.get(row.beneficiaryWebsiteId);
  if (!site) return null;
  const target = site.targets.find((t) => comparableLinkUrl(t.url) === comparableLinkUrl(input.targetUrl)) ?? {
    url: input.targetUrl,
    priority: "medium",
    note: null,
    title: null,
    h1: null,
    headings: null,
  };
  const history = await anchorHistory([input.targetUrl]);
  return suggestPlacement(html, {
    brandName: site.brandName,
    domain: site.domain,
    topics: profiles.get(row.beneficiaryWebsiteId)?.topics ?? [],
    targets: [{ ...target, url: input.targetUrl }],
    anchorHistory: () => history.get(comparableLinkUrl(input.targetUrl)) ?? [],
  });
}
