"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";
import { onContribution, onContributionChanged } from "@/lib/points/hooks";

import { setChallenge } from "./challenges";
import { addComment, deleteComment, reportComment, toggleCommentUpvote, type CommentError } from "./comments";
import { onPostPublished } from "./engage-hooks";
import { markNotificationsRead } from "./notifications";
import { actingProfile, ownedProfiles } from "./ownership";
import { createPollPost, votePoll, type PollError, type PollView, type VoteError } from "./polls";
import { claimMilestone, type ClaimError } from "./rewards";
import { toggleSave } from "./saves";
import { checkBadgeNow, verifyProfileDomain, VERIFY_METHODS, type BadgeCheckError, type VerifyError, type VerifyMethod } from "./verification";

/**
 * The engagement wave's calls from the browser (docs/network.md, "Wave 2").
 * Like lib/club/actions.ts: every one checks the session and acts only as a
 * profile the member may act as; errors are codes the page words in the
 * reader's language (lib/i18n/network-engage.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function userId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

type Fail<E extends string> = { ok: false; error: E | "signin" | "generic" };

const uuidOrNull = (value: unknown) => (UUID.test(String(value ?? "")) ? String(value) : null);

export async function addCommentAction(input: { postId: string; body: string; parentId?: string | null; asProfileId?: string | null }): Promise<{ ok: true; id: string } | Fail<CommentError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(input.postId))) return { ok: false, error: "not_found" };
  // The profile chosen in the comment box ("Commenting as"): one that is not the member's is refused, never replaced by another.
  const wanted = uuidOrNull(input.asProfileId);
  const acting = await actingProfile(id, wanted);
  if (!acting || (input.asProfileId && acting.id !== wanted)) return { ok: false, error: "no_profile" };
  const result = await addComment({ userId: id, profileId: acting.id, postId: input.postId, parentId: uuidOrNull(input.parentId), body: String(input.body ?? "") });
  if (result.ok) await onContribution(id);
  if (result.ok) revalidatePath("/network");
  return result;
}

export async function deleteCommentAction(commentId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(commentId))) return { ok: false, error: "not_found" };
  const deleted = await deleteComment(id, commentId);
  if (deleted) await onContributionChanged("comment", commentId);
  return deleted ? { ok: true } : { ok: false, error: "not_found" };
}

export async function reportCommentAction(commentId: string): Promise<{ ok: true; state: "reported" | "already" } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(commentId))) return { ok: false, error: "not_found" };
  const state = await reportComment(id, commentId);
  return state === "not_found" ? { ok: false, error: "not_found" } : { ok: true, state };
}

export async function upvoteCommentAction(commentId: string): Promise<{ ok: true; on: boolean; count: number } | Fail<"not_found" | "own">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(commentId))) return { ok: false, error: "not_found" };
  return toggleCommentUpvote(id, commentId);
}

export async function toggleSaveAction(targetType: "post" | "profile", targetId: string): Promise<{ ok: true; on: boolean } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if ((targetType !== "post" && targetType !== "profile") || !UUID.test(String(targetId))) return { ok: false, error: "not_found" };
  const result = await toggleSave(id, targetType, targetId);
  if (result.ok) revalidatePath("/network/saved");
  return result.ok ? result : { ok: false, error: "not_found" };
}

export async function votePollAction(postId: string, option: number, asProfileId?: string | null): Promise<{ ok: true; poll: PollView } | (Fail<VoteError> & { poll?: PollView })> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const acting = await actingProfile(id, uuidOrNull(asProfileId));
  if (!acting) return { ok: false, error: "no_profile" };
  return votePoll({ userId: id, profileId: acting.id, postId, option: Number(option) });
}

export async function publishPollAction(input: { question: string; options: string[]; asProfileId?: string | null }): Promise<{ ok: true; id: string } | Fail<PollError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(input.asProfileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await createPollPost({ userId: id, profileId: acting.id, question: String(input.question ?? ""), options: Array.isArray(input.options) ? input.options.slice(0, 12) : [] });
  if (result.ok) {
    try {
      await onPostPublished({ profileId: acting.id, postId: result.id });
    } catch (error) {
      console.error("[club] poll reward not recorded", error);
    }
    await onContribution(id);
    revalidatePath("/network");
  }
  return result;
}

export async function markNotificationsReadAction(notificationId?: string | null): Promise<{ ok: true; marked: number } | Fail<never>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const owned = await ownedProfiles(id);
  const marked = await markNotificationsRead(owned.map((profile) => profile.id), uuidOrNull(notificationId));
  revalidatePath("/network/notifications");
  return { ok: true, marked };
}

export async function claimRewardAction(milestone: string, profileId?: string | null): Promise<{ ok: true } | Fail<ClaimError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(profileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await claimMilestone({ userId: id, profileId: acting.id, milestone: String(milestone ?? "") });
  if (result.ok) revalidatePath("/network/reputation");
  return result.ok ? { ok: true } : result;
}

export async function challengeAction(challengeId: string, complete: boolean, profileId?: string | null): Promise<{ ok: true; status: "joined" | "complete" } | Fail<"no_profile" | "unknown" | "not_joined">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(profileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await setChallenge({ userId: id, profileId: acting.id, challengeId: String(challengeId ?? ""), complete: complete === true });
  if (result.ok) revalidatePath("/network/challenges");
  return result;
}

export async function verifyDomainAction(method: string, profileId?: string | null): Promise<{ ok: true; verified: boolean } | Fail<VerifyError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!VERIFY_METHODS.includes(method as VerifyMethod)) return { ok: false, error: "generic" };
  const acting = await actingProfile(id, uuidOrNull(profileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await verifyProfileDomain({ userId: id, profileId: acting.id, method: method as VerifyMethod });
  if (result.ok) revalidatePath("/network/verify");
  return result.ok ? { ok: true, verified: result.verified } : result;
}

export async function checkBadgeAction(profileId?: string | null): Promise<{ ok: true; found: boolean } | Fail<BadgeCheckError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(profileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await checkBadgeNow({ userId: id, profileId: acting.id });
  if (result.ok) revalidatePath("/network/verify");
  return result;
}
