import "server-only";

import { eq } from "drizzle-orm";

import { comparableLinkUrl } from "@/lib/backlinks/follow";
import { linkPhrase, linksTo, siteScope } from "@/lib/articles/link-guard";
import { db } from "@/lib/db";
import { backlinkRequests, placements, websites } from "@/lib/db/schema";

import { anchorHistory, linkEdges, receivingSites } from "./data";
import { paragraphOfLink, suggestPlacement, type Suggestion } from "./placement";
import { readProfiles } from "./profiles";
import { rankHostsForTarget } from "./rank";
import { hostMonthlyCap, matchingV2Enabled } from "./settings";

/**
 * Backlink matching v2 on the AUTOMATIC Backlink Exchange path, for when it
 * runs (lib/backlinks/stalled.ts -> lib/backlinks/matching.ts findHost; the
 * article writer, inngest/functions/generate-article.ts). Both functions are
 * no-ops while the switch is off.
 */

/**
 * findHost's candidates (already relevant, in language, under their own cap,
 * no reciprocal link), filtered by v2's hard rules - eligibility, swaps,
 * loops, the v2 monthly cap, the same host twice in 180 days - and ordered by
 * v2 score (with the spread across hosts). Null while the switch is off: the
 * caller keeps its own order.
 */
export async function v2HostOrder(input: {
  requesterWebsiteId: string;
  language: string | null;
  niche: string | null;
  hosts: readonly { websiteId: string; domain: string; niche: string | null; linksGivenThisMonth: number }[];
}): Promise<string[] | null> {
  if (!(await matchingV2Enabled())) return null;
  if (input.hosts.length === 0) return [];
  const [profiles, edges, cap] = await Promise.all([
    readProfiles([input.requesterWebsiteId, ...input.hosts.map((h) => h.websiteId)]),
    linkEdges(),
    hostMonthlyCap(),
  ]);
  return rankHostsForTarget({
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
  })
    .filter((host) => host.blocks.length === 0)
    .map((host) => host.websiteId);
}

/**
 * For the article writer: puts an automatic partner link into the most
 * relevant paragraph of a generated article, on varied anchor words, when
 * the model did not already link it. Returns the article unchanged (placed
 * null) while the switch is off or when no paragraph fits - the placement
 * then stays pending for the next article, as today.
 *
 * THE HOOK (generate-article.ts is owned by another session): in the
 * "save-article" step, before the HTML is saved, one line:
 *   linkedHtml.html = (await placeAutomaticLinkV2({ html: linkedHtml.html, placementId: brief.placementId, targetUrl: brief.brief.backlink.url, hostWebsiteId: brief.websiteId })).html;
 * (inside `if (brief.placementId && brief.brief.backlink)`).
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

  const [sites, profiles] = await Promise.all([receivingSites([row.beneficiaryWebsiteId]), readProfiles([row.beneficiaryWebsiteId])]);
  const site = sites.get(row.beneficiaryWebsiteId);
  if (!site) return { html: input.html, placed: null };
  const target = site.targets.find((t) => comparableLinkUrl(t.url) === comparableLinkUrl(input.targetUrl)) ?? {
    url: input.targetUrl,
    priority: "medium",
    note: null,
    title: null,
    h1: null,
    headings: null,
  };
  const history = await anchorHistory([input.targetUrl]);
  const suggestion = suggestPlacement(input.html, {
    brandName: site.brandName,
    domain: site.domain,
    topics: profiles.get(row.beneficiaryWebsiteId)?.topics ?? [],
    targets: [{ ...target, url: input.targetUrl }],
    anchorHistory: () => history.get(comparableLinkUrl(input.targetUrl)) ?? [],
  });
  if (!suggestion) return { html: input.html, placed: null };
  const linked = linkPhrase(input.html, suggestion.anchor, input.targetUrl, siteScope(host).hosts);
  if (!linked.linked) return { html: input.html, placed: null };
  await db
    .update(placements)
    .set({ anchor: suggestion.anchor, anchorKind: suggestion.anchorKind, paragraphIndex: paragraphOfLink(linked.html, input.targetUrl) ?? suggestion.paragraphIndex })
    .where(eq(placements.id, input.placementId));
  return { html: linked.html, placed: suggestion };
}
