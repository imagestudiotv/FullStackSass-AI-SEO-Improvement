import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { waitingForReviewSql } from "@/lib/admin/review-queue-sql";
import { isRelevantPair } from "@/lib/backlinks/matching";
import { db } from "@/lib/db";
import { articles, backlinkRequests, networkSites, placements, websites } from "@/lib/db/schema";
import { websiteConnectedSql } from "@/lib/publishing/website-connection";

import { hostedThisMonth, linkEdges } from "./data";
import { readProfiles } from "./profiles";
import { rankHostsForTarget, type RankedHost } from "./rank";
import { hostMonthlyCap } from "./settings";

/**
 * Backlink matching v2: links the monthly re-check found removed
 * (lib/backlinks/v2/recheck.ts), each with the best hosts for a replacement.
 * Shown on the review queue page while the switch is on. The team places the
 * replacement in one of the suggested hosts' waiting articles with the
 * ranked "Place link" - the queue opens that article with ?replaces=<the old
 * placement>, and only a link placed for that same website from there marks
 * that one old link replaced (lib/backlinks/v2/admin-actions.ts).
 */

export const REPLACEMENTS_LISTED = 50;
export const HOSTS_SUGGESTED = 3;

export type Replacement = {
  placementId: string;
  targetUrl: string;
  beneficiaryWebsiteId: string;
  beneficiaryDomain: string;
  oldHostDomain: string | null;
  liveUrl: string | null;
  detectedAt: Date;
  /** Each with its oldest article waiting for review, where the replacement can go (null: none waiting). */
  hosts: (RankedHost & { articleId: string | null })[];
};

export async function openReplacements(): Promise<Replacement[]> {
  const oldHost = alias(websites, "old_host");
  const rows = await db
    .select({
      placementId: placements.id,
      targetUrl: backlinkRequests.targetUrl,
      beneficiaryWebsiteId: backlinkRequests.websiteId,
      beneficiaryDomain: websites.domain,
      beneficiaryOrgId: websites.organizationId,
      beneficiaryLanguage: websites.language,
      beneficiaryIndustry: websites.industry,
      oldHostId: placements.hostWebsiteId,
      oldHostDomain: oldHost.domain,
      liveUrl: placements.liveUrl,
      detectedAt: placements.replacementQueuedAt,
    })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .innerJoin(websites, eq(websites.id, backlinkRequests.websiteId))
    .leftJoin(oldHost, eq(oldHost.id, placements.hostWebsiteId))
    .where(and(isNotNull(placements.replacementQueuedAt), isNull(placements.replacedByPlacementId)))
    .orderBy(asc(placements.replacementQueuedAt))
    .limit(REPLACEMENTS_LISTED);
  if (rows.length === 0) return [];

  const hostRows = await db
    .select({
      websiteId: websites.id,
      domain: websites.domain,
      organizationId: websites.organizationId,
      language: sql<string | null>`coalesce(${networkSites.language}, ${websites.language})`,
      niche: sql<string | null>`coalesce(${networkSites.niche}, ${websites.industry})`,
    })
    .from(networkSites)
    .innerJoin(websites, eq(websites.id, networkSites.websiteId))
    .where(and(eq(networkSites.acceptingLinks, true), websiteConnectedSql(websites.id)));
  const hostIds = hostRows.map((row) => row.websiteId);
  const waiting = hostIds.length
    ? await db
        .select({ websiteId: articles.websiteId, n: sql<number>`count(*)::int` })
        .from(articles)
        .where(and(inArray(articles.websiteId, hostIds), waitingForReviewSql))
        .groupBy(articles.websiteId)
    : [];
  const waitingBy = new Map(waiting.map((row) => [row.websiteId, Number(row.n)]));
  const firstWaiting = new Map<string, string>();
  if (waiting.length) {
    const oldest = await db
      .selectDistinctOn([articles.websiteId], { websiteId: articles.websiteId, id: articles.id })
      .from(articles)
      .where(and(inArray(articles.websiteId, waiting.map((row) => row.websiteId)), waitingForReviewSql))
      .orderBy(articles.websiteId, asc(articles.createdAt), asc(articles.id));
    for (const row of oldest) firstWaiting.set(row.websiteId, row.id);
  }
  const beneficiaryIds = rows.map((row) => row.beneficiaryWebsiteId);
  const [profiles, edges, hosted, cap, networkRows] = await Promise.all([
    readProfiles([...hostIds, ...beneficiaryIds]),
    linkEdges(),
    hostedThisMonth(hostIds),
    hostMonthlyCap(),
    db
      .select({ websiteId: networkSites.websiteId, niche: networkSites.niche, language: networkSites.language })
      .from(networkSites)
      .where(inArray(networkSites.websiteId, beneficiaryIds)),
  ]);
  const network = new Map(networkRows.map((row) => [row.websiteId, row]));
  const now = new Date();

  return rows.map((row) => {
    const targetNiche = network.get(row.beneficiaryWebsiteId)?.niche ?? row.beneficiaryIndustry;
    const sameSite = (domain: string) => domain.toLowerCase().replace(/^www\./, "") === row.beneficiaryDomain.toLowerCase().replace(/^www\./, "");
    const hosts = rankHostsForTarget(
      {
        target: {
          websiteId: row.beneficiaryWebsiteId,
          language: network.get(row.beneficiaryWebsiteId)?.language ?? row.beneficiaryLanguage,
          niche: targetNiche,
          profile: profiles.get(row.beneficiaryWebsiteId) ?? null,
        },
        excludeHost: row.oldHostId,
        hosts: hostRows
          // Never the same workspace or the same site under another workspace (the rules of lib/backlinks/managed.ts).
          .filter((host) => host.organizationId !== row.beneficiaryOrgId && !sameSite(host.domain))
          .map((host) => ({
            websiteId: host.websiteId,
            domain: host.domain,
            language: host.language,
            niche: host.niche,
            waitingArticles: waitingBy.get(host.websiteId) ?? 0,
            hostedThisMonth: hosted.get(host.websiteId) ?? 0,
          })),
        profiles,
        edges,
        cap,
        relevant: (hostNiche) => isRelevantPair(targetNiche, hostNiche),
      },
      now,
    )
      .filter((host) => host.blocks.length === 0)
      .slice(0, HOSTS_SUGGESTED)
      .map((host) => ({ ...host, articleId: firstWaiting.get(host.websiteId) ?? null }));
    return {
      placementId: row.placementId,
      targetUrl: row.targetUrl,
      beneficiaryWebsiteId: row.beneficiaryWebsiteId,
      beneficiaryDomain: row.beneficiaryDomain,
      oldHostDomain: row.oldHostDomain,
      liveUrl: row.liveUrl,
      detectedAt: row.detectedAt ?? now,
      hosts,
    };
  });
}

/** One open replacement (removed, queued, not yet replaced), for the review page it was opened from. */
export async function openReplacement(
  placementId: string,
): Promise<{ placementId: string; beneficiaryWebsiteId: string; beneficiaryDomain: string; targetUrl: string } | null> {
  const [row] = await db
    .select({
      placementId: placements.id,
      beneficiaryWebsiteId: backlinkRequests.websiteId,
      beneficiaryDomain: websites.domain,
      targetUrl: backlinkRequests.targetUrl,
    })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .innerJoin(websites, eq(websites.id, backlinkRequests.websiteId))
    .where(and(eq(placements.id, placementId), isNotNull(placements.replacementQueuedAt), isNull(placements.replacedByPlacementId)))
    .limit(1);
  return row ?? null;
}

/**
 * After a v2 placement made FOR a queued replacement (the review page was
 * opened from the replacement queue): that one old placement is marked
 * replaced by the new one - only when it is still open and its receiving
 * website is the new link's. Returns the replaced placement's id, or null.
 */
export async function markReplaced(input: { newPlacementId: string; replacementPlacementId: string; beneficiaryWebsiteId: string }): Promise<string | null> {
  if (input.newPlacementId === input.replacementPlacementId) return null;
  const updated = await db
    .update(placements)
    .set({ replacedByPlacementId: input.newPlacementId, updatedAt: new Date() })
    .where(
      and(
        eq(placements.id, input.replacementPlacementId),
        isNotNull(placements.replacementQueuedAt),
        isNull(placements.replacedByPlacementId),
        inArray(placements.requestId, db.select({ id: backlinkRequests.id }).from(backlinkRequests).where(eq(backlinkRequests.websiteId, input.beneficiaryWebsiteId))),
      ),
    )
    .returning({ id: placements.id });
  return updated[0]?.id ?? null;
}

/** Drops a queued replacement the team decided against (the link stays marked removed). */
export async function dismissReplacement(placementId: string): Promise<boolean> {
  const updated = await db
    .update(placements)
    .set({ replacementQueuedAt: null, updatedAt: new Date() })
    .where(and(eq(placements.id, placementId), isNotNull(placements.replacementQueuedAt), isNull(placements.replacedByPlacementId)))
    .returning({ id: placements.id });
  return updated.length > 0;
}
