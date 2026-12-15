import "server-only";

import { and, asc, desc, eq, gt, lt, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubFollows, clubPosts, clubPostUpvotes, clubProfiles, clubProfileStats, clubProfileUpvotes, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { siteUrl } from "@/lib/site-url";

import { loadCompletion } from "./completion";
import { invitePath } from "./engage-config";
import { forceNofollowEnabled } from "./dofollow";
import { profileStats } from "./engage-data";
import { achievementsFor, type Achievement } from "./engage-rules";
import { currentMembership } from "./memberships";
import { profileLinkFollowed, type DofollowSource } from "./links";
import { listedProfileSql } from "./listing";
import { allPayMethods, type PayMethods } from "./pay-prices";
import { card, cardColumns, isMissingClubSchema, type ClubCard } from "./profiles";
import { proState } from "./pro";
import { referralCounts } from "./referrals";
import { brandRankingRows, proPanelState, type ProPanelState, type RankedBrand } from "./shell-rules";
import { isProfileVerified } from "./verification";
import type { ClubViewer } from "./viewer";

/**
 * The member's right rail on every Network page (design rightSidebar,
 * rpSummary, brandRankingPanel, inviteFriendsPanel, memberProPanel) and the
 * visitor's "Explore people & businesses" ranking, from real data. Each
 * part is tolerant: before migration 0110, or on a database hiccup, the
 * rail renders without it rather than failing the page.
 */

export type MemberRail = {
  /** linkFollowed: its website link is dofollow, as its "Your website link" box says (the ranking card then hides its dofollow offer). */
  profile: { id: string; handle: string; businessName: string; logoUrl: string | null; verified: boolean; linkFollowed: boolean };
  visibility: { views: number; clicks: number; followers: number; strength: number | null; pro: boolean };
  rp: { total: number; achievements: Achievement[] };
  ranking: { brand: RankedBrand; position: number | null; mine: boolean }[];
  invite: { link: string; validated: number; pending: number };
  pro: ProPanelState;
  /** The Pro offer's buy buttons (pay-prices.ts: hidden until the price ids exist). */
  proMethods: { month: PayMethods; year: PayMethods };
};

async function tolerant<T>(label: string, work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error(`[club] rail: ${label} could not be read`, error);
    return fallback;
  }
}

const rpOf = sql<number>`coalesce((select sum(e.amount) from ${clubRpEvents} e where e.profile_id = "club_profiles"."id"), 0)::int`;
const profileUpvotesOf = sql<number>`(select count(*)::int from ${clubProfileUpvotes} u where u.profile_id = "club_profiles"."id")`;

const brandColumns = { id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, rp: rpOf, upvotes: profileUpvotesOf };

function brand(row: { id: string; handle: string; businessName: string; logoUrl: string | null; rp: number; upvotes: number }): RankedBrand {
  return { ...row, rp: Number(row.rp), upvotes: Number(row.upvotes) };
}

/**
 * The all-time reputation ranking's top 3 and the member's own row with its
 * position (design rankingProfiles: reputation, then profile upvotes, then
 * name), over visible profiles.
 */
export async function brandRanking(mineId: string, executor: Executor = db): Promise<MemberRail["ranking"]> {
  const visible = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);
  const top = (await executor.select(brandColumns).from(clubProfiles).where(visible).orderBy(desc(rpOf), desc(profileUpvotesOf), asc(clubProfiles.businessName), asc(clubProfiles.id)).limit(3)).map(brand);
  const [mineRow] = await executor.select({ ...brandColumns, visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, mineId)).limit(1);
  if (!mineRow) return brandRankingRows(top, null, null);
  const mine = brand(mineRow);
  let position: number | null = null;
  if (mineRow.visibility === "visible" && !top.some((row) => row.id === mine.id)) {
    const ahead = or(
      gt(rpOf, mine.rp),
      and(eq(rpOf, mine.rp), gt(profileUpvotesOf, mine.upvotes)),
      and(eq(rpOf, mine.rp), eq(profileUpvotesOf, mine.upvotes), lt(clubProfiles.businessName, mine.businessName)),
      and(eq(rpOf, mine.rp), eq(profileUpvotesOf, mine.upvotes), eq(clubProfiles.businessName, mine.businessName), lt(clubProfiles.id, mine.id)),
    );
    const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfiles).where(and(visible, ahead));
    position = Number(row?.n ?? 0) + 1;
  }
  return brandRankingRows(top, mine, position);
}

/** Profile views and website clicks since the profile began (club_profile_stats), and its followers. */
async function visibilityTotals(profileId: string, executor: Executor = db): Promise<{ views: number; clicks: number; followers: number }> {
  const [[stats], [follows]] = await Promise.all([
    executor
      .select({ views: sql<number>`coalesce(sum(${clubProfileStats.views}), 0)::int`, clicks: sql<number>`coalesce(sum(${clubProfileStats.clicks}), 0)::int` })
      .from(clubProfileStats)
      .where(eq(clubProfileStats.profileId, profileId)),
    executor.select({ n: sql<number>`count(*)::int` }).from(clubFollows).where(eq(clubFollows.followedProfileId, profileId)),
  ]);
  return { views: Number(stats?.views ?? 0), clicks: Number(stats?.clicks ?? 0), followers: Number(follows?.n ?? 0) };
}

/** Whether the profile's website link is followed (lib/club/links.ts profileLinkFollowed, Force nofollow included). */
export async function linkFollowedFor(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  const [[row], forced] = await Promise.all([
    executor
      .select({ dofollowSource: clubProfiles.dofollowSource, dofollowUntil: clubProfiles.dofollowUntil, websiteUrl: clubProfiles.websiteUrl, blogProfileId: clubProfiles.blogProfileId })
      .from(clubProfiles)
      .where(eq(clubProfiles.id, profileId))
      .limit(1),
    forceNofollowEnabled(executor),
  ]);
  if (!row) return false;
  const source = (["plan", "purchase", "badge"].includes(row.dofollowSource) ? row.dofollowSource : "none") as DofollowSource;
  return profileLinkFollowed({ dofollowSource: source, dofollowUntil: row.dofollowUntil, websiteUrl: row.websiteUrl, team: row.blogProfileId !== null }, forced, now);
}

const NO_METHODS: PayMethods = { card: false, paypal: false, credits: false };

/** Everything the member's rail and menu show, for their acting profile; null for a visitor or a member with no profile. */
export async function loadMemberRail(viewer: ClubViewer, now: Date = new Date()): Promise<MemberRail | null> {
  const acting = viewer.acting;
  if (!viewer.signedIn || !acting) return null;
  const id = acting.id;
  const [verified, linkFollowed, totals, strength, stats, ranking, referrals, pro, membership] = await Promise.all([
    tolerant("verification", () => isProfileVerified(id), false),
    tolerant("link", () => linkFollowedFor(id, db, now), false),
    tolerant("visibility", () => visibilityTotals(id), { views: 0, clicks: 0, followers: 0 }),
    tolerant("completion", async () => (await loadCompletion(id))?.percent ?? null, null as number | null),
    tolerant("reputation", () => profileStats(id), null),
    tolerant("ranking", () => brandRanking(id), [] as MemberRail["ranking"]),
    tolerant("referrals", () => referralCounts(id), { validated: 0, pending: 0 }),
    tolerant("pro", () => proState(id, db, now), { pro: false, source: null, until: null } as Awaited<ReturnType<typeof proState>>),
    tolerant("membership", () => currentMembership(id, "pro"), null),
  ]);
  const methods = allPayMethods();
  return {
    profile: { id, handle: acting.handle, businessName: acting.businessName, logoUrl: acting.logoUrl, verified, linkFollowed },
    visibility: { ...totals, strength, pro: pro.pro },
    rp: { total: stats?.rp ?? 0, achievements: stats ? achievementsFor(stats) : [] },
    ranking,
    invite: { link: `${siteUrl()}${invitePath(acting.handle)}`, ...referrals },
    pro: proPanelState(pro, membership, now),
    proMethods: { month: methods.pro_month ?? NO_METHODS, year: methods.pro_year ?? NO_METHODS },
  };
}

/** Rail loading that never throws (a page renders without the rail rather than failing). */
export async function safeMemberRail(viewer: ClubViewer): Promise<MemberRail | null> {
  try {
    return await loadMemberRail(viewer);
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] the member rail could not be read", error);
    return null;
  }
}

const postUpvotesOf = sql<number>`(select count(*)::int from ${clubPostUpvotes} u inner join ${clubPosts} p on p.id = u.post_id where p.profile_id = "club_profiles"."id" and p.removed_at is null and p.deleted_at is null)`;

/**
 * "Explore people & businesses" for visitors (design explorePeoplePanel,
 * communityVotes): the visible profiles with the most upvotes received on
 * their posts. `upvotes` on each card is that count.
 */
export async function explorePeopleRanking(limit = 3, executor: Executor = db): Promise<ClubCard[]> {
  try {
    const rows = await executor
      .select({ ...cardColumns, postUpvotes: postUpvotesOf })
      .from(clubProfiles)
      .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql))
      .orderBy(desc(postUpvotesOf), desc(clubProfiles.createdAt))
      .limit(limit);
    return rows.map(({ postUpvotes, ...row }) => ({ ...card(row), upvotes: Number(postUpvotes) }));
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] the explore ranking could not be read", error);
    return [];
  }
}
