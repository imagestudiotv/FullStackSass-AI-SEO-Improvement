import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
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
 * ranked "Place link"; that marks the old link replaced
 * (lib/backlinks/v2/admin-actions.ts).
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
  hosts: RankedHost[];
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
      .slice(0, HOSTS_SUGGESTED);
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

/**
 * After a v2 placement for `beneficiaryWebsiteId`: the oldest open
 * replacement for that website (same target page first) is marked replaced
 * by it. Returns the replaced placement's id, or null.
 */
export async function markReplaced(input: { newPlacementId: string; beneficiaryWebsiteId: string; targetUrl: string }): Promise<string | null> {
  const [open] = await db
    .select({ id: placements.id })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(
      and(
        eq(backlinkRequests.websiteId, input.beneficiaryWebsiteId),
        isNotNull(placements.replacementQueuedAt),
        isNull(placements.replacedByPlacementId),
        ne(placements.id, input.newPlacementId),
      ),
    )
    .orderBy(sql`(${backlinkRequests.targetUrl} = ${input.targetUrl}) desc`, asc(placements.replacementQueuedAt))
    .limit(1);
  if (!open) return null;
  await db
    .update(placements)
    .set({ replacedByPlacementId: input.newPlacementId, updatedAt: new Date() })
    .where(and(eq(placements.id, open.id), isNull(placements.replacedByPlacementId)));
  return open.id;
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
