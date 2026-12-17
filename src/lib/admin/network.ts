"use server";

import { and, asc, desc, eq, inArray, isNull, ne, sql, type SQL } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/admin/guard";
import { approvedCurrentSql, approvedWaitingSql, waitingForReviewSql } from "@/lib/admin/review-queue-sql";
import { approverLabel, dueMarker, queueFacts, sequenceLabel, websitePlanLabel, type QueueFacts } from "@/lib/admin/review-facts";
import { queueFactColumns, reviewFactColumns, trialDeadlineSql } from "@/lib/admin/review-facts-sql";
import { AUTO_RELEASE_ACTOR } from "@/lib/articles/first-article-release";
import { checksView } from "@/lib/articles/approval-policy";
import { hasLinkablePhrase, linksTo, siteScope, type LinkVerdict } from "@/lib/articles/link-guard";
import { verifyUrl } from "@/lib/articles/link-verify";
import { notifyReady, releaseAfterApproval, type ReleaseOutcome } from "@/lib/articles/release";
import { reviewHash, reviewHashSql } from "@/lib/articles/review";
import {
  approveArticle,
  ChecksStandError,
  creditsFor,
  DEFAULT_PLACEMENT_CREDITS,
  editReviewedArticle,
  managedPlacementsFor,
  MAX_PER_ARTICLE,
  MAX_PLACEMENT_CREDITS,
  MIN_PLACEMENT_CREDITS,
  placeManagedLink,
  PlacementError,
  recheckArticle,
  removeManagedPlacement,
  reopenArticle,
  type ReviewEdit,
  setPlacementCredits,
} from "@/lib/backlinks/managed";
import { ensureMonthlyCredits } from "@/lib/backlinks/credits";
import { missingPlacements, removeMissingPlacement, type MissingPlacement } from "@/lib/backlinks/placements";
import { recordAdminAction } from "@/lib/admin/audit";
import { isRelevantPair } from "@/lib/backlinks/matching";
import { matchingV2ForReview } from "@/lib/backlinks/v2/review";
import { readOneAuthority } from "@/lib/authority/metric";
import { effectiveMinSourceRank, minRankCaps, STANDARD_MIN_RANK_CAP } from "@/lib/backlinks/authority-cap";
import { ownBlogConnectedSql } from "@/lib/blog/made-with/network-connection";
import { db } from "@/lib/db";
import {
  articles,
  backlinkRequests,
  backlinkTargets,
  calendarItems,
  integrationKeys,
  integrations,
  networkSites,
  organization,
  placements,
  user,
  websites,
} from "@/lib/db/schema";
import { isPublishingConnection } from "@/lib/publishing/kinds";
import { websiteConnectedSql } from "@/lib/publishing/website-connection";
import { checkTargetUrl } from "@/lib/websites/ownership";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * The RepGet team's side of the managed Partner Network: the review queue,
 * placing links in drafts, and approving articles for delivery.
 *
 * Every action checks admin access on the server (requireAdmin - a verified,
 * allowlisted address) and records the acting administrator. The work itself
 * is in lib/backlinks/managed.ts, which keeps money moving only through the
 * existing request/placement lifecycle and credit ledger.
 */

export type QueueSite = {
  websiteId: string;
  domain: string;
  organizationId: string;
  organizationName: string;
  industry: string | null;
  language: string | null;
  connected: "cms" | "plugin" | "none";
  targets: { url: string; priority: string }[];
  /** Network links this website has hosted - no cap applies, this is for pacing by hand. */
  hosted: HostUsage;
};

/** Links placed in a website's articles, today and this calendar month (UTC). */
export type HostUsage = { today: number; thisMonth: number };

/** A placement that is, or is on its way to being, a link on the host's page. */
const ACTIVE_PLACEMENT = ["pending", "drafted", "published", "live"] as const;

/**
 * What counts as hosted: the active ones, and "unverified" - published but
 * not yet seen by the checker, which may still be on the page and is revived
 * when a recheck finds it (lib/reporting/recheck.ts).
 */
const HOSTED_PLACEMENT = [...ACTIVE_PLACEMENT, "unverified"] as const;

/**
 * How many network links each website has hosted today and this month.
 *
 * There is no cap on this any more (lib/backlinks/managed.ts); the numbers
 * are shown so administrators pace link building by hand. Placements are
 * counted on the day they were placed, including published ones the checker
 * has not seen yet ("unverified"); withdrawn ("cancelled") and removed links
 * are not. The day and month boundaries come from the database's own clock,
 * the one that stamped created_at, so the two always agree (UTC in
 * production).
 */
async function hostedCounts(websiteIds: string[]): Promise<Map<string, HostUsage>> {
  const out = new Map<string, HostUsage>(websiteIds.map((id) => [id, { today: 0, thisMonth: 0 }]));
  if (websiteIds.length === 0) return out;
  const rows = await db
    .select({
      websiteId: placements.hostWebsiteId,
      today: sql<number>`count(*) filter (where ${placements.createdAt} >= date_trunc('day', localtimestamp))::int`,
      thisMonth: sql<number>`count(*)::int`,
    })
    .from(placements)
    .where(
      and(
        inArray(placements.hostWebsiteId, websiteIds),
        inArray(placements.status, [...HOSTED_PLACEMENT]),
        sql`${placements.createdAt} >= date_trunc('month', localtimestamp)`,
      ),
    )
    .groupBy(placements.hostWebsiteId);
  for (const row of rows) {
    if (row.websiteId) out.set(row.websiteId, { today: Number(row.today), thisMonth: Number(row.thisMonth) });
  }
  return out;
}

export type QueueArticle = QueueFacts & {
  id: string;
  title: string;
  websiteId: string;
  domain: string;
  organizationName: string;
  language: string | null;
  plannedFor: Date | null;
  reviewStatus: string;
  /** Approved AND still exactly what was approved. */
  approvedCurrent: boolean;
  placements: number;
  connected: "cms" | "plugin" | "none";
  /** Waiting, and nothing of this website's published or approved yet: a new customer's first article. */
  firstArticle: boolean;
  /** Its sources are flagged for a check (the team's approval covers them under the two-step flow). */
  researchHeld: boolean;
  /** "3rd article · 2 published" (lib/admin/review-facts.ts). */
  sequenceLabel: string;
  /** The website's plan: Free, Trial · Grow, Grow, Grow + Visibility... */
  planLabel: string;
  /** Waiting and delivered within 6 hours, or overdue: "due in 3h", "due now", "overdue 2h". */
  dueMarker: string | null;
};

export type OrgCredits = {
  organizationId: string;
  organizationName: string;
  balance: number;
  reserved: number;
  available: number;
};

async function connectionOf(websiteIds: string[]): Promise<Map<string, "cms" | "plugin" | "none">> {
  const out = new Map<string, "cms" | "plugin" | "none">(websiteIds.map((id) => [id, "none"]));
  if (websiteIds.length === 0) return out;
  const plugin = await db
    .select({ websiteId: integrationKeys.websiteId })
    .from(integrationKeys)
    .where(and(inArray(integrationKeys.websiteId, websiteIds), isNull(integrationKeys.revokedAt), sql`${integrationKeys.lastUsedAt} is not null`));
  for (const row of plugin) out.set(row.websiteId, "plugin");
  const cms = await db
    .select({ websiteId: integrations.websiteId })
    .from(integrations)
    .where(and(inArray(integrations.websiteId, websiteIds), isPublishingConnection()));
  for (const row of cms) out.set(row.websiteId, "cms");
  // RepGet's own website, whose articles are posted to its blog (lib/blog/made-with/network-connection.ts).
  const own = await db.select({ id: websites.id }).from(websites).where(and(inArray(websites.id, websiteIds), ownBlogConnectedSql(websites.id)));
  for (const row of own) out.set(row.id, "cms");
  return out;
}

// Nothing of this website's published or approved yet: a new customer waiting for their first article.
const firstArticleSql = sql<boolean>`${articles.publishedUrl} is null and not exists (
      select 1 from ${articles} other
      where other.website_id = ${articles.websiteId} and other.id <> ${articles.id}
        and (other.published_url is not null or other.status = 'published' or other.review_status = 'approved')
    )`;

/**
 * The review queue's order, shared by the queue and "Approve & next" so the
 * next article opened is the one listed first. For selects of `articles`
 * left-joined to `calendar_items`.
 *
 * Soonest delivery first, IN THE QUERY, so nothing due is cut off a page
 * (ticket 2026-11-19, item 4: a new client's first article was). With every
 * article reviewed by hand (client, 2026-12-12: 30-70 a day), the one due
 * next is the one to review next. An article with no planned moment is due
 * from when it was written, so a first article (written to go out at once)
 * is at the top; a first article breaks a tie.
 *
 * Before all of them, the articles of a free trial about to end (16 Dec 2026):
 * a trial that ends before the customer sees an article is a lost customer.
 */
function reviewQueueOrder() {
  return [
    asc(trialDeadlineSql),
    asc(sql`coalesce(${calendarItems.scheduledFor}, ${articles.createdAt})`),
    desc(firstArticleSql),
    asc(articles.createdAt),
    asc(articles.id),
  ];
}

/** Waiting articles on one page of the queue. */
const QUEUE_PAGE_SIZE = 100;
/** Approved articles listed; the count is always the true one. */
const APPROVED_LIMIT = 200;

/**
 * The review queue: participating websites, articles awaiting review, and
 * credits per workspace. `articles` is one page of what waits (of one website
 * when asked) and what is approved and on its way; the totals are the real
 * ones, whatever is listed. It used to load 200 articles of both kinds and
 * call it "199+", with no way to reach the rest (ticket 2026-11-24).
 */
export async function getReviewQueue(options: { page?: number; websiteId?: string } = {}): Promise<{
  sites: QueueSite[];
  articles: QueueArticle[];
  pending: { total: number; matching: number; changed: number; page: number; pageSize: number; websites: { websiteId: string; domain: string; count: number }[] };
  approved: { total: number; limit: number };
  credits: OrgCredits[];
  limits: { maxPerArticle: number; defaultCredits: number; minCredits: number; maxCredits: number };
}> {
  await requireAdmin();

  const siteRows = await db
    .select({
      websiteId: websites.id,
      domain: websites.domain,
      organizationId: websites.organizationId,
      organizationName: organization.name,
      industry: websites.industry,
      language: websites.language,
    })
    .from(networkSites)
    .innerJoin(websites, eq(websites.id, networkSites.websiteId))
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .where(eq(networkSites.acceptingLinks, true))
    .orderBy(asc(websites.domain));

  const columns = {
    id: articles.id,
    title: articles.title,
    websiteId: articles.websiteId,
    domain: websites.domain,
    organizationName: organization.name,
    language: websites.language,
    plannedFor: calendarItems.scheduledFor,
    reviewStatus: articles.reviewStatus,
    // Compared in the database: the list needs no article's text.
    approvedCurrent: approvedCurrentSql,
    // The same statuses the per-article maximum counts (lib/backlinks/managed.ts).
    placements: sql<number>`(
      select count(*)::int from ${placements} p
      where p.article_id = ${articles.id} and p.status in ('pending', 'drafted', 'published', 'live')
    )`,
    firstArticle: firstArticleSql,
    researchHeld: sql<boolean>`${articles.researchReviewRequired} and ${articles.researchApprovedHash} is distinct from ${reviewHashSql}`,
    // Which of its website's articles it is, how many are published, and the website's plan (client, 2026-12-12).
    ...reviewFactColumns(),
    ...queueFactColumns(),
    createdAt: articles.createdAt,
  };
  const listed = (where: SQL | undefined) =>
    db
      .select(columns)
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .innerJoin(organization, eq(organization.id, websites.organizationId))
      .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
      .where(where)
      .orderBy(...reviewQueueOrder());

  // What waits, per website: the filter, its total and the true count, in one read.
  const waitingBySite = await db
    .select({
      websiteId: articles.websiteId,
      domain: websites.domain,
      count: sql<number>`count(*)::int`,
      changed: sql<number>`count(*) filter (where ${articles.reviewStatus} = 'approved')::int`,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(waitingForReviewSql)
    .groupBy(articles.websiteId, websites.domain)
    .orderBy(asc(websites.domain));
  const [approvedCount] = await db.select({ n: sql<number>`count(*)::int` }).from(articles).where(approvedWaitingSql);
  const sum = (rows: { count: number }[]) => rows.reduce((all, row) => all + Number(row.count), 0);
  // A website with nothing waiting is an empty list, never everybody's.
  const onlySite = options.websiteId && /^[0-9a-f-]{36}$/i.test(options.websiteId) ? options.websiteId : undefined;
  const matching = onlySite ? sum(waitingBySite.filter((row) => row.websiteId === onlySite)) : sum(waitingBySite);
  const page = Math.min(Math.max(1, Math.trunc(options.page ?? 1) || 1), Math.max(1, Math.ceil(matching / QUEUE_PAGE_SIZE)));
  const pendingRows = await listed(and(waitingForReviewSql, onlySite ? eq(articles.websiteId, onlySite) : undefined))
    .limit(QUEUE_PAGE_SIZE)
    .offset((page - 1) * QUEUE_PAGE_SIZE);
  const approvedRows = await listed(approvedWaitingSql).limit(APPROVED_LIMIT);
  const articleRows = [...pendingRows, ...approvedRows];

  const ids = [...new Set([...siteRows.map((s) => s.websiteId), ...articleRows.map((a) => a.websiteId)])];
  const connection = await connectionOf(ids);
  const hosted = await hostedCounts(siteRows.map((s) => s.websiteId));
  const targets = ids.length
    ? await db
        .select({ websiteId: backlinkTargets.websiteId, url: backlinkTargets.url, priority: backlinkTargets.priority })
        .from(backlinkTargets)
        .where(inArray(backlinkTargets.websiteId, ids))
        .orderBy(asc(backlinkTargets.position))
    : [];

  // Credits are per WORKSPACE: shown once per workspace, never per website.
  const orgs = new Map<string, string>();
  for (const row of siteRows) orgs.set(row.organizationId, row.organizationName);
  const credits: OrgCredits[] = [];
  for (const [organizationId, organizationName] of orgs) {
    await ensureMonthlyCredits(organizationId);
    credits.push({ organizationId, organizationName, ...(await creditsFor(db, organizationId)) });
  }

  return {
    sites: siteRows.map((site) => ({
      ...site,
      connected: connection.get(site.websiteId) ?? "none",
      targets: targets.filter((t) => t.websiteId === site.websiteId).map(({ url, priority }) => ({ url, priority })),
      hosted: hosted.get(site.websiteId) ?? { today: 0, thisMonth: 0 },
    })),
    /*
      In the query's order: soonest delivery first (a first article, due from
      when it was written, is among the first). Each waiting one carries a red
      "due in Xh" marker within 6 hours of its delivery (client, 2026-12-12).
    */
    articles: articleRows
      .map((row) => ({
        id: row.id,
        title: row.title,
        websiteId: row.websiteId,
        domain: row.domain,
        organizationName: row.organizationName,
        language: row.language,
        plannedFor: row.plannedFor,
        reviewStatus: row.reviewStatus ?? "pending",
        approvedCurrent: Boolean(row.approvedCurrent),
        placements: row.placements,
        connected: connection.get(row.websiteId) ?? "none",
        firstArticle: Boolean(row.firstArticle) && row.reviewStatus !== "approved",
        researchHeld: Boolean(row.researchHeld),
        sequenceLabel: sequenceLabel(Number(row.sequence), Number(row.sitePublished)),
        planLabel: websitePlanLabel({ subscriptionStatus: row.subscriptionStatus, planName: row.planName, onFree: Boolean(row.onFree) }),
        dueMarker: row.reviewStatus === "approved" && row.approvedCurrent ? null : dueMarker(row.dueAt ?? row.createdAt),
        ...queueFacts(row),
      })),
    pending: {
      total: sum(waitingBySite),
      matching,
      changed: waitingBySite.reduce((all, row) => all + Number(row.changed), 0),
      page,
      pageSize: QUEUE_PAGE_SIZE,
      websites: waitingBySite.map((row) => ({ websiteId: row.websiteId, domain: row.domain, count: Number(row.count) })),
    },
    approved: { total: Number(approvedCount?.n ?? 0), limit: APPROVED_LIMIT },
    credits,
    limits: {
      maxPerArticle: MAX_PER_ARTICLE,
      defaultCredits: DEFAULT_PLACEMENT_CREDITS,
      minCredits: MIN_PLACEMENT_CREDITS,
      maxCredits: MAX_PLACEMENT_CREDITS,
    },
  };
}

export type Candidate = {
  websiteId: string;
  domain: string;
  organizationId: string;
  organizationName: string;
  language: string | null;
  industry: string | null;
  relevant: boolean;
  reciprocal: boolean;
  available: number;
  reserved: number;
  targets: { url: string; note: string | null; priority: string }[];
  /** The beneficiary's minimum DataForSEO Rank for linking sites, or null. */
  minSourceRank: number | null;
  /** Whether THIS article's website meets it (null: no minimum). */
  meetsMinimum: boolean | null;
  /** Already linked in this article - one link per website per article. */
  linkedHere: boolean;
};

/** Everything the review workspace for one article needs. */
export async function getReviewArticle(articleId: string) {
  await requireAdmin();
  const [article] = await db
    .select({
      id: articles.id,
      title: articles.title,
      bodyHtml: articles.bodyHtml,
      status: articles.status,
      publishedUrl: articles.publishedUrl,
      reviewStatus: articles.reviewStatus,
      reviewVersion: articles.reviewVersion,
      reviewApprovedAt: articles.reviewApprovedAt,
      reviewApprovedBy: articles.reviewApprovedBy,
      reviewApprovedHash: articles.reviewApprovedHash,
      teamLinks: articles.teamLinks,
      slug: articles.slug,
      metaDescription: articles.metaDescription,
      imageUrl: articles.imageUrl,
      imageAlt: articles.imageAlt,
      plannedFor: calendarItems.scheduledFor,
      websiteId: websites.id,
      domain: websites.domain,
      organizationId: websites.organizationId,
      organizationName: organization.name,
      industry: websites.industry,
      language: websites.language,
      autoPublish: websites.autoPublish,
      publishAs: websites.publishAs,
      createdAt: articles.createdAt,
      // Read here for `checks` below; neither goes to the browser as stored.
      research: articles.research,
      assessment: articles.assessment,
      // Which of its website's articles it is, how many are published, and the website's plan (client, 2026-12-12).
      ...reviewFactColumns(),
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!article) return null;

  // An administrator's approval by name (client, 2026-12-12); the first-article rule's stay "RepGet (automatic checks)".
  const approver = article.reviewApprovedBy
    ? await db.select({ email: user.email, name: user.name }).from(user).where(sql`lower(${user.email}) = lower(${article.reviewApprovedBy})`).limit(1)
    : [];
  const approvedByLabel = approverLabel(article.reviewApprovedBy, new Map(approver.map((row) => [row.email.toLowerCase(), row.name])), AUTO_RELEASE_ACTOR);

  const placed = await managedPlacementsFor(article.id);

  const [hostNetwork] = await db
    .select({ niche: networkSites.niche })
    .from(networkSites)
    .where(eq(networkSites.websiteId, article.websiteId))
    .limit(1);

  const others = await db
    .select({
      websiteId: websites.id,
      domain: websites.domain,
      organizationId: websites.organizationId,
      organizationName: organization.name,
      language: websites.language,
      industry: websites.industry,
      niche: networkSites.niche,
      minSourceRank: networkSites.minSourceRank,
    })
    .from(networkSites)
    .innerJoin(websites, eq(websites.id, networkSites.websiteId))
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .where(
      and(
        eq(networkSites.acceptingLinks, true),
        // Not in the network until it is connected (placeManagedLink refuses it too).
        websiteConnectedSql(websites.id),
        ne(websites.id, article.websiteId),
        ne(websites.organizationId, article.organizationId),
        // The same site in another workspace is not a partner (see placeManagedLink).
        sql`regexp_replace(lower(${websites.domain}), '^www\\.', '') <> regexp_replace(lower(${article.domain}), '^www\\.', '')`,
        // Free plan websites are listed too: they receive links since 2026-12-04 (see placeManagedLink).
      ),
    )
    .orderBy(asc(websites.domain));

  const ids = others.map((o) => o.websiteId);
  const targetRows = ids.length
    ? await db
        .select({
          websiteId: backlinkTargets.websiteId,
          url: backlinkTargets.url,
          note: backlinkTargets.note,
          priority: backlinkTargets.priority,
        })
        .from(backlinkTargets)
        .where(inArray(backlinkTargets.websiteId, ids))
        .orderBy(asc(backlinkTargets.position))
    : [];
  const reciprocalRows = ids.length
    ? await db
        .select({ websiteId: placements.hostWebsiteId })
        .from(placements)
        .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
        .where(and(inArray(placements.hostWebsiteId, ids), eq(backlinkRequests.websiteId, article.websiteId)))
    : [];
  const reciprocal = new Set(reciprocalRows.map((r) => r.websiteId));
  const linkedHere = new Set(
    placed.filter((p) => (ACTIVE_PLACEMENT as readonly string[]).includes(p.status)).map((p) => p.beneficiaryWebsiteId),
  );
  // How many links this article's website has hosted - for pacing; no cap applies.
  const hostUsage = (await hostedCounts([article.websiteId])).get(article.websiteId) ?? { today: 0, thisMonth: 0 };

  // The host's authority, on the metric the beneficiaries' minimums use.
  const hostAuthority = await readOneAuthority(article.domain);
  const hostRank = hostAuthority?.status === "ok" ? hostAuthority.value : null;
  // Each website's minimum held to its plan's cap (lib/backlinks/authority-cap.ts), as placement enforces it.
  const caps = await minRankCaps(others.map((other) => other.websiteId));
  const creditCache = new Map<string, Awaited<ReturnType<typeof creditsFor>>>();
  const candidates: Candidate[] = [];
  for (const other of others) {
    if (!creditCache.has(other.organizationId)) {
      await ensureMonthlyCredits(other.organizationId);
      creditCache.set(other.organizationId, await creditsFor(db, other.organizationId));
    }
    const credits = creditCache.get(other.organizationId)!;
    candidates.push({
      websiteId: other.websiteId,
      domain: other.domain,
      organizationId: other.organizationId,
      organizationName: other.organizationName,
      language: other.language,
      industry: other.industry,
      relevant: isRelevantPair(other.niche ?? other.industry, hostNetwork?.niche ?? article.industry),
      reciprocal: reciprocal.has(other.websiteId),
      available: credits.available,
      reserved: credits.reserved,
      targets: targetRows.filter((t) => t.websiteId === other.websiteId).map(({ url, note, priority }) => ({ url, note, priority })),
      // Held to the website's plan cap, as placement enforces it.
      minSourceRank: effectiveMinSourceRank(other.minSourceRank, caps.get(other.websiteId) ?? STANDARD_MIN_RANK_CAP),
      meetsMinimum: (() => {
        const minimum = effectiveMinSourceRank(other.minSourceRank, caps.get(other.websiteId) ?? STANDARD_MIN_RANK_CAP);
        return minimum === null ? null : hostRank !== null && hostRank >= minimum;
      })(),
      linkedHere: linkedHere.has(other.websiteId),
    });
  }

  // Backlink matching v2 (switch in Operations): ranked candidates with their scores; null while it is off.
  const v2 = await matchingV2ForReview({
    article,
    hostNiche: hostNetwork?.niche ?? null,
    candidates,
    niches: new Map(others.map((other) => [other.websiteId, other.niche])),
    placements: placed,
  });

  const contentHash = reviewHash(article);
  const { sequence, sitePublished, subscriptionStatus, planName, onFree, dueAt, research, assessment, ...fields } = article;
  return {
    // What the automatic checks found, in words; null for an article written without them.
    checks: checksView({ ...fields, research, assessment }),
    article: {
      ...fields,
      approvedByLabel,
      sequenceLabel: sequenceLabel(Number(sequence), Number(sitePublished)),
      planLabel: websitePlanLabel({ subscriptionStatus, planName, onFree: Boolean(onFree) }),
      dueMarker: article.reviewStatus === "approved" && article.reviewApprovedHash === contentHash ? null : dueMarker(dueAt ?? article.createdAt),
      approvedCurrent: article.reviewStatus === "approved" && article.reviewApprovedHash === contentHash,
      /** What this screen shows; an edit is refused if the article no longer matches it. */
      contentHash,
    },
    // inText: the link is in the article (a customer's edit can remove one; approval then refuses).
    placements: placed.map((p) => ({ ...p, inText: article.bodyHtml ? linksTo(article.bodyHtml, p.targetUrl) : false })),
    candidates: v2?.ordered ?? candidates,
    matching: v2?.matching ?? null,
    hostAuthority,
    hostUsage,
    limits: {
      maxPerArticle: MAX_PER_ARTICLE,
      defaultCredits: DEFAULT_PLACEMENT_CREDITS,
      minCredits: MIN_PLACEMENT_CREDITS,
      maxCredits: MAX_PLACEMENT_CREDITS,
    },
  };
}

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof PlacementError) return { ok: false, error: error.message };
  throw error;
}

function refresh(articleId: string) {
  revalidatePath("/admin/network");
  revalidatePath(`/admin/network/${articleId}`);
}

/**
 * After a change of the text: its free checks again, so the page shows findings
 * of the text it shows. The change is already saved, so a failure here only
 * leaves the checks marked as older than the text ("Check again").
 */
async function recheckAfterChange(articleId: string): Promise<void> {
  try {
    await recheckArticle(articleId);
  } catch (error) {
    console.warn("[review] automatic checks not run again", articleId, error instanceof Error ? error.message : error);
  }
}

/** Checks a page on the beneficiary's site right now, over the SSRF-safe layer. */
async function verifiedTarget(beneficiaryWebsiteId: string, url: string): Promise<{ ok: true; url: string; verdict: LinkVerdict } | { ok: false; error: string }> {
  const [site] = await db
    .select({ url: websites.url, domain: websites.domain })
    .from(websites)
    .where(eq(websites.id, beneficiaryWebsiteId))
    .limit(1);
  if (!site) return { ok: false, error: "Website not found" };
  const typed = url.trim();
  const checked = checkTargetUrl(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`, site.domain);
  if (!checked.ok) return { ok: false, error: `The page must be a valid address on ${site.domain}` };
  const verdict = await verifyUrl(checked.url, siteScope(site));
  if (verdict.status !== "ok") {
    return { ok: false, error: `That page could not be confirmed: ${verdict.reason}` };
  }
  return { ok: true, url: verdict.finalUrl ?? checked.url, verdict };
}

/** Lets the administrator check a target before committing to it. */
export async function checkTarget(beneficiaryWebsiteId: string, url: string): Promise<ActionResult<{ url: string; title: string | null }>> {
  await requireAdmin();
  const result = await verifiedTarget(beneficiaryWebsiteId, url);
  return result.ok ? { ok: true, data: { url: result.url, title: result.verdict.title } } : result;
}

/**
 * Whether the anchor words are where "Place link" can link them: in a
 * paragraph or list item, outside headings, existing links and designed
 * blocks - the server's own rule (linkPhrase). `bodyHtml` is the open edit's
 * text, so the answer matches what "Save and place link" will place into;
 * without it, the saved article.
 */
export async function checkAnchorWords(input: {
  articleId: string;
  anchor: string;
  bodyHtml?: string;
}): Promise<ActionResult<{ found: boolean }>> {
  await requireAdmin();
  const anchor = input.anchor.trim();
  if (anchor.length < 2 || anchor.length > 120) return { ok: true, data: { found: false } };
  let html = input.bodyHtml;
  if (html === undefined) {
    const [row] = await db.select({ bodyHtml: articles.bodyHtml }).from(articles).where(eq(articles.id, input.articleId)).limit(1);
    html = row?.bodyHtml ?? "";
  }
  return { ok: true, data: { found: hasLinkablePhrase(html, anchor) } };
}

export async function placeLink(input: {
  articleId: string;
  expectedVersion: number;
  beneficiaryWebsiteId: string;
  targetUrl: string;
  anchor: string;
  credits: number;
  reason: string;
}): Promise<ActionResult<{ reviewVersion: number }>> {
  const admin = await requireAdmin();
  // Verified again at the moment of placing: never a URL taken on trust.
  const target = await verifiedTarget(input.beneficiaryWebsiteId, input.targetUrl);
  if (!target.ok) return target;
  try {
    const placed = await placeManagedLink({ ...input, targetUrl: target.url, actorEmail: admin.email });
    await recheckAfterChange(input.articleId);
    refresh(input.articleId);
    return { ok: true, data: { reviewVersion: placed.reviewVersion } };
  } catch (error) {
    return fail(error);
  }
}

export async function removePlacement(input: {
  articleId: string;
  placementId: string;
  expectedVersion: number;
  reason: string;
}): Promise<ActionResult<{ reviewVersion: number }>> {
  const admin = await requireAdmin();
  try {
    const result = await removeManagedPlacement({ ...input, actorEmail: admin.email });
    await recheckAfterChange(input.articleId);
    refresh(input.articleId);
    return { ok: true, data: result };
  } catch (error) {
    return fail(error);
  }
}

export async function changePlacementCredits(input: {
  articleId: string;
  placementId: string;
  expectedVersion: number;
  credits: number;
  reason: string;
}): Promise<ActionResult<{ reviewVersion: number }>> {
  const admin = await requireAdmin();
  try {
    const result = await setPlacementCredits({ ...input, actorEmail: admin.email });
    refresh(input.articleId);
    return { ok: true, data: result };
  } catch (error) {
    return fail(error);
  }
}

/** An administrator's edit of the article's title, slug, excerpt and text while it is in review. */
export async function saveReviewEdit(input: Omit<ReviewEdit, "actorEmail">): Promise<ActionResult<{ reviewVersion: number; changed: boolean }>> {
  const admin = await requireAdmin();
  try {
    const result = await editReviewedArticle({ ...input, actorEmail: admin.email });
    if (result.changed) await recheckAfterChange(input.articleId);
    refresh(input.articleId);
    return { ok: true, data: result };
  } catch (error) {
    return fail(error);
  }
}

/**
 * "Check again" on the review page: the free automatic checks on the text as
 * it is saved now. Uses no article of the customer's plan and no AI.
 */
export async function checkArticleAgain(articleId: string): Promise<ActionResult<null>> {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(articleId)) return { ok: false, error: "Article not found" };
  if (!(await recheckArticle(articleId))) return { ok: false, error: "This article has no saved checks to run again." };
  refresh(articleId);
  return { ok: true, data: null };
}

export async function approveForRelease(input: {
  articleId: string;
  expectedVersion: number;
  /** The review page's contentHash: approval covers exactly the text shown. */
  expectedHash: string;
  note: string;
  /** The administrator accepts the serious findings the page showed, and why. */
  acceptFindings?: boolean;
  acceptReason?: string;
}): Promise<ActionResult<{ placements: number; release: ReleaseOutcome }>> {
  const admin = await requireAdmin();
  let approved;
  try {
    // Field by field: `automatic` is never the browser's to say.
    approved = await approveArticle({
      articleId: input.articleId,
      expectedVersion: input.expectedVersion,
      expectedHash: input.expectedHash,
      note: input.note,
      acceptFindings: input.acceptFindings === true,
      acceptReason: typeof input.acceptReason === "string" ? input.acceptReason : null,
      actorEmail: admin.email,
    });
  } catch (error) {
    if (error instanceof ChecksStandError) {
      // Keep what the approval just found, so the page shows every finding that refused it.
      await recheckAfterChange(input.articleId);
      refresh(input.articleId);
    }
    return fail(error);
  }
  // After the commit: delivery follows the customer's mode and planned day.
  const release = await releaseAfterApproval(input.articleId);
  // The customer is told their article is ready, with the two-step flow on or off.
  await notifyReady(input.articleId, release);
  refresh(input.articleId);
  return { ok: true, data: { placements: approved.placements, release } };
}

/**
 * The article to review after this one (client, 2026-12-12: "Approve &
 * next", for 30-70 articles a day): the first still waiting, in the queue's
 * order - soonest delivery first - other than `currentId`. Null when the
 * queue is empty.
 */
export async function nextArticleToReview(currentId: string): Promise<string | null> {
  await requireAdmin();
  const [row] = await db
    .select({ id: articles.id })
    .from(articles)
    .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
    .where(and(waitingForReviewSql, /^[0-9a-f-]{36}$/i.test(currentId) ? ne(articles.id, currentId) : undefined))
    .orderBy(...reviewQueueOrder())
    .limit(1);
  return row?.id ?? null;
}

export async function reopenForReview(input: { articleId: string; expectedVersion: number }): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  try {
    await reopenArticle({ ...input, actorEmail: admin.email });
    refresh(input.articleId);
    return { ok: true, data: null };
  } catch (error) {
    return fail(error);
  }
}

/** Recent network placements across the platform, newest first, for the queue page. */
export async function recentPlacements() {
  await requireAdmin();
  return db
    .select({
      id: placements.id,
      status: placements.status,
      credits: placements.credits,
      managed: placements.managed,
      createdBy: placements.createdBy,
      createdAt: placements.createdAt,
      targetUrl: backlinkRequests.targetUrl,
      articleId: placements.articleId,
    })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(eq(placements.managed, true))
    .orderBy(desc(placements.createdAt))
    .limit(50);
}

/**
 * Live network links that every recent check found missing. Nothing was
 * refunded for them (lib/backlinks/placements.ts, "MISSING LINKS"): a site
 * in maintenance comes back with its links, so an administrator decides.
 */
export async function listMissingLinks(): Promise<MissingPlacement[]> {
  await requireAdmin();
  return missingPlacements();
}

/**
 * Removes a missing link and refunds it - the buyer gets the credits back,
 * the host's reward is reversed - when an administrator has confirmed it is
 * really gone (usually after the customer reported it). Logged.
 */
export async function removeMissingLink(input: { placementId: string; reason: string }): Promise<ActionResult<{ credits: number }>> {
  const admin = await requireAdmin();
  const reason = input.reason.trim();
  if (reason.length < 3) return { ok: false, error: "Say why this link is being removed." };
  if (!/^[0-9a-f-]{36}$/i.test(input.placementId)) return { ok: false, error: "Link not found." };
  const result = await removeMissingPlacement(input.placementId);
  if (!result.removed) return { ok: false, error: "That link is no longer live, so nothing was changed." };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "network.placement_removed",
    targetType: "placement",
    targetId: input.placementId,
    organizationId: result.requesterOrgId,
    summary: `Removed a missing link and refunded ${result.credits} credit${result.credits === 1 ? "" : "s"}`,
    detail: { reason, credits: result.credits, hostOrganizationId: result.hostOrgId },
  });
  revalidatePath("/admin/network");
  return { ok: true, data: { credits: result.credits } };
}
