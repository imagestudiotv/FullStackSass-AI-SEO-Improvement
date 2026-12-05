import "server-only";

import { siteUrl } from "@/lib/site-url";

import { challengeProgress, type ChallengeStatus } from "./challenges";
import { waitingCollaborations } from "./collaborations";
import { invitePath, type ChallengeId } from "./engage-config";
import { postExtras, profileStats, type PostExtras } from "./engage-data";
import { syncProfileMilestones } from "./engage-hooks";
import { achievementsFor } from "./engage-rules";
import type { FeedPost } from "./feed";
import { listNotifications, unreadNotificationCount, type NotificationView } from "./notifications";
import { actingProfile, ownedProfiles, type OwnedProfile } from "./ownership";
import { getProfileByHandle, isMissingClubSchema } from "./profiles";
import { promoBalance } from "./promo-credits";
import { referralCounts } from "./referrals";
import { earnedKeys, rpActivity, rpThisMonth, rpTotal } from "./reputation";
import { rewardsSummary } from "./rewards";
import { listSavedPosts, listSavedProfiles, type SavedProfile } from "./saves";
import { ensureVerification, type VerificationState } from "./verification";
import type { ClubViewer } from "./viewer";

/**
 * The data of the engagement wave's signed-in pages (docs/network.md,
 * "Wave 2"), for the acting profile (?as=<profile id>, else the member's
 * first visible one). The routes stay thin; the views take this data.
 */

async function acting(userId: string, as: string | null | undefined): Promise<{ owned: OwnedProfile[]; profile: OwnedProfile } | null> {
  const owned = await ownedProfiles(userId);
  const profile = await actingProfile(userId, as ?? null);
  return profile ? { owned, profile } : null;
}

export async function loadReputation(userId: string, as?: string | null, now: Date = new Date()) {
  const who = await acting(userId, as);
  if (!who) return null;
  const id = who.profile.id;
  // The one-time profile awards are checked here too (a profile completed before this wave, a domain verified).
  await syncProfileMilestones(id).catch((error) => console.error("[club] profile milestones not synced", error));
  // The growth gap build: the credits wallet card and the collaboration requests waiting (tolerant of their tables not existing yet).
  const soft = <T,>(work: Promise<T>, fallback: T) =>
    work.catch((error) => {
      if (!isMissingClubSchema(error)) console.error("[club] reputation extras not read", error);
      return fallback;
    });
  const [total, month, activity, rewards, stats, done, referrals, credits, collabWaiting] = await Promise.all([
    rpTotal(id),
    rpThisMonth(id, now),
    rpActivity(id, 25),
    rewardsSummary(id, now),
    profileStats(id),
    earnedKeys(id, ["profile_complete", "domain_verified", "first_post"]),
    referralCounts(id),
    soft(promoBalance(id), 0),
    soft(waitingCollaborations(id), 0),
  ]);
  return {
    profile: { id, handle: who.profile.handle, businessName: who.profile.businessName, logoUrl: who.profile.logoUrl },
    owned: who.owned,
    total,
    month,
    activity,
    rewards,
    achievements: stats ? achievementsFor(stats) : [],
    done: [...done],
    referrals,
    inviteLink: `${siteUrl()}${invitePath(who.profile.handle)}`,
    credits,
    collabWaiting,
  };
}

export async function loadChallenges(userId: string, as?: string | null): Promise<{ owned: OwnedProfile[]; profile: OwnedProfile; progress: Partial<Record<ChallengeId, ChallengeStatus>> } | null> {
  const who = await acting(userId, as);
  if (!who) return null;
  const progress = await challengeProgress(who.profile.id);
  return { ...who, progress: Object.fromEntries(progress) };
}

export type VerifyData = {
  owned: OwnedProfile[];
  profile: OwnedProfile;
  websiteUrl: string | null;
  verification: VerificationState;
  badge: { ok: boolean; checkedAt: Date | null; code: string };
};

export async function loadVerify(userId: string, as?: string | null): Promise<VerifyData | null> {
  const who = await acting(userId, as);
  if (!who) return null;
  const [page, verification] = await Promise.all([getProfileByHandle(who.profile.handle), ensureVerification(who.profile.id)]);
  const badgeCode = `<a href="${siteUrl()}/@${who.profile.handle}">RepGet Network: ${who.profile.businessName.replace(/[<>&"]/g, "")}</a>`;
  return { ...who, websiteUrl: page?.websiteUrl ?? null, verification, badge: { ok: page?.badgeOk ?? false, checkedAt: page?.badgeCheckedAt ?? null, code: badgeCode } };
}

export async function loadNotifications(userId: string, unreadOnly: boolean): Promise<{ items: NotificationView[]; unread: number; hasProfile: boolean }> {
  const owned = await ownedProfiles(userId);
  const ids = owned.map((profile) => profile.id);
  const [items, unread] = await Promise.all([listNotifications(ids, { unreadOnly }), unreadNotificationCount(ids)]);
  return { items, unread, hasProfile: owned.length > 0 };
}

export async function loadSaved(userId: string, tab: "posts" | "profiles", viewer: ClubViewer): Promise<{ posts: FeedPost[]; profiles: SavedProfile[]; extras: PostExtras | null }> {
  if (tab === "profiles") return { posts: [], profiles: await listSavedProfiles(userId), extras: null };
  const posts = await listSavedPosts(userId);
  return { posts, profiles: [], extras: await postExtras(posts, viewer) };
}
