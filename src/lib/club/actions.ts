"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { getSession } from "@/lib/auth-guard";
import { onContribution, onContributionChanged, onPostVote, onSupport } from "@/lib/points/hooks";
import { readSelectedWebsite, writeSelectedWebsite } from "@/lib/websites/selected";

import { ACTING_COOKIE, ACTING_COOKIE_MAX_AGE, actingCookieValue } from "./acting-choice";

import { onMessageSent, onPostPublished, onPostUpvoteToggled, syncProfileMilestones } from "./engage-hooks";
import { createPost, deletePost, reportPost, togglePostUpvote, type PostError } from "./feed";
import { verifyHideToken } from "./hide-token";
import { reportMessage, sendMessage, type Quota, type SendError } from "./messages";
import { actingProfile, canActAs, ownedProfiles } from "./ownership";
import { hideOrganizationProfiles, setProfileVisibility, updateClubProfile, type EditError, type ProfileEdit } from "./profiles";
import { scheduleTeamComments } from "./team-comments";
import { toggleFollow, toggleProfileUpvote } from "./upvotes";

/**
 * Wave 2 (engagement): reputation, streak activity and notifications follow
 * an upvote, a post, a message and a profile edit (lib/club/engage-hooks.ts);
 * never allowed to fail the action itself.
 */
async function engage(label: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`[club] engagement after ${label} not recorded`, error);
  }
}

/**
 * The Network's calls from the browser (docs/network.md). Every one checks
 * the session and, where it acts as a profile, that the member may act as
 * it (lib/club/ownership.ts) - an action is a public endpoint whatever the
 * page shows. Errors are codes the page words in the reader's language
 * (lib/i18n/network.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function userId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

type Fail<E extends string> = { ok: false; error: E | "signin" | "generic" };

/**
 * After a follow or a profile upvote: the Network pages (public, and the
 * member view the proxy rewrites them to) are drawn again on the next visit
 * and the browser drops its cached copies, so a count never comes back
 * stale after a reload or a back navigation (Daniel, 2026-12-08: "follower
 * numbers stays on zero"). The pages are per request; this only clears
 * caches.
 */
function refreshNetworkPages(): void {
  revalidatePath("/network", "layout");
  revalidatePath("/network-in-app", "layout");
}

export async function upvoteProfileAction(profileId: string): Promise<{ ok: true; on: boolean; count: number } | Fail<"own" | "not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId))) return { ok: false, error: "not_found" };
  const result = await toggleProfileUpvote(id, profileId);
  if (result.ok) await onSupport({ userId: id, kind: "profile", objectId: profileId, targetProfileId: profileId, on: result.on });
  if (result.ok) refreshNetworkPages();
  return result;
}

export async function followProfileAction(profileId: string, asProfileId?: string | null): Promise<{ ok: true; on: boolean; followers: number } | Fail<"own" | "not_found" | "no_profile">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId))) return { ok: false, error: "not_found" };
  const acting = await actingProfile(id, asProfileId ?? null);
  const result = await toggleFollow(id, acting?.id ?? null, profileId);
  if (result.ok) await onSupport({ userId: id, actingProfileId: acting?.id, kind: "follow", objectId: profileId, targetProfileId: profileId, on: result.on });
  if (result.ok) refreshNetworkPages();
  return result;
}

export async function upvotePostAction(postId: string): Promise<{ ok: true; on: boolean; count: number } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const result = await togglePostUpvote(id, postId);
  if (result.ok) await engage("a post upvote", () => onPostUpvoteToggled({ voterUserId: id, postId, on: result.on, voterProfileId: result.voterProfileId, withdrawn: result.withdrawn }));
  if (result.ok) await onPostVote({ userId: id, actingProfileId: result.voterProfileId, postId, on: result.on });
  return result.ok ? { ok: true, on: result.on, count: result.count } : { ok: false, error: "not_found" };
}

export async function publishPostAction(input: { body: string; linkUrl?: string | null; asProfileId?: string | null }): Promise<{ ok: true; id: string } | Fail<PostError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, input.asProfileId ?? null);
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await createPost({ userId: id, profileId: acting.id, body: String(input.body ?? ""), linkUrl: input.linkUrl ?? null });
  if (result.ok) await engage("a post", () => onPostPublished({ profileId: acting.id, postId: result.id }));
  // The team profiles' automatic comments (22 Dec 2026), while Admin's switch is on.
  if (result.ok) await scheduleTeamComments(result.id);
  if (result.ok) await onContribution(id);
  if (result.ok) revalidatePath("/network");
  return result;
}

export async function reportPostAction(postId: string): Promise<{ ok: true; state: "reported" | "already" } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const state = await reportPost(id, postId, null);
  return state === "not_found" ? { ok: false, error: "not_found" } : { ok: true, state };
}

export async function deletePostAction(postId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const deleted = await deletePost(id, postId);
  if (deleted) await onContributionChanged("post", postId);
  return deleted ? { ok: true } : { ok: false, error: "not_found" };
}

export async function sendMessageAction(input: { toProfileId: string; body: string; asProfileId?: string | null }): Promise<{ ok: true; id: string; quota: Quota } | (Fail<SendError> & { quota?: Quota })> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(input.toProfileId))) return { ok: false, error: "recipient" };
  const acting = await actingProfile(id, input.asProfileId ?? null);
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await sendMessage({ userId: id, fromProfileId: acting.id, toProfileId: input.toProfileId, body: String(input.body ?? "") });
  if (result.ok) await engage("a message", () => onMessageSent({ fromProfileId: acting.id, toProfileId: input.toProfileId }));
  if (result.ok) revalidatePath("/network/messages");
  return result;
}

export async function reportMessageAction(messageId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(messageId))) return { ok: false, error: "not_found" };
  return (await reportMessage(id, messageId)) === "not_found" ? { ok: false, error: "not_found" } : { ok: true };
}

export async function saveProfileAction(profileId: string, input: ProfileEdit): Promise<{ ok: true; handle: string } | Fail<EditError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId)) || !(await canActAs(id, profileId))) return { ok: false, error: "not_found" };
  const result = await updateClubProfile(profileId, input);
  if (result.ok) await engage("a profile edit", () => syncProfileMilestones(profileId));
  if (result.ok) revalidatePath("/network/profile");
  return result;
}

export async function setProfileVisibilityAction(profileId: string, visible: boolean): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId)) || !(await canActAs(id, profileId))) return { ok: false, error: "not_found" };
  await setProfileVisibility(profileId, visible === true);
  revalidatePath("/network/profile");
  return { ok: true };
}

/** The one-click hide page's button: the signed token names the workspace; no sign-in needed. */
export async function hideByTokenAction(token: string): Promise<{ ok: true; hidden: number } | { ok: false }> {
  const organizationId = verifyHideToken(String(token ?? ""));
  if (!organizationId) return { ok: false };
  return { ok: true, hidden: await hideOrganizationProfiles(organizationId) };
}

/**
 * The Network menu's profile switcher (Daniel, 2026-12-08: "how I can
 * interact with other businesses from the website I want?"): a profile with
 * a website of its own becomes the dashboard's selected website too (the
 * "site" cookie), so the dashboard and the Network agree; one without (a
 * RepGet team profile) is remembered for the website selected now
 * (lib/club/acting-choice.ts).
 */
export async function switchActingProfileAction(profileId: string): Promise<{ ok: true; handle: string } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId))) return { ok: false, error: "not_found" };
  const profile = (await ownedProfiles(id)).find((item) => item.id === profileId);
  if (!profile) return { ok: false, error: "not_found" };
  const jar = await cookies();
  if (profile.websiteId) {
    await writeSelectedWebsite(profile.websiteId);
    jar.delete(ACTING_COOKIE);
  } else {
    jar.set(ACTING_COOKIE, actingCookieValue(profile.id, await readSelectedWebsite()), {
      path: "/",
      maxAge: ACTING_COOKIE_MAX_AGE,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }
  refreshNetworkPages();
  return { ok: true, handle: profile.handle };
}
