import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { publishFromSocial, websiteNetworkProfile, type SocialMedia } from "@/lib/club/publish-from-social";
import { multiPhotoEnabled } from "@/lib/club/post-images";
import { POST_TEXT_MAX } from "@/lib/club/post-rules";
import { db } from "@/lib/db";
import { clubPosts, networkShares, socialSuggestions, videoIdeas } from "@/lib/db/schema";

/**
 * "RepGet Network" as a place to publish (client, 22 Dec 2026: "enable
 * RepGet Network on each type of posts, video, carousel etc."). One click
 * puts the video, the slides or the Story (Videos -> Review & publish), or an
 * own social post - its text and picture (Social -> the review drawer) - on
 * the website's own Network profile through lib/club/publish-from-social.ts,
 * and it is recorded like a platform it was posted on (network_shares): a
 * second click, or two at once, never makes a second Network post.
 */

export const VIDEO_SOURCE = "video_idea";
export const SOCIAL_SOURCE = "social_suggestion";
export type NetworkSource = typeof VIDEO_SOURCE | typeof SOCIAL_SOURCE;

export type NetworkShareState = {
  /** The website's Network profile, or null: then "Join RepGet Network". */
  profile: { name: string; handle: string } | null;
  /** Already on the Network: the post's id (null if it was deleted there since). */
  shared: { postId: string | null } | null;
  /** Several photos a post (Admin switch network_multi_photo); off, slides go as their first one. */
  multiPhoto: boolean;
};

export type NetworkShareError = "not_found" | "not_ready" | "no_profile" | "already_shared" | "rate" | "hidden" | "too_long" | "failed";

/** What the window shows for one video or social post. */
export async function networkShareState(websiteId: string, sourceId: string, sourceType: NetworkSource = VIDEO_SOURCE): Promise<NetworkShareState> {
  const [profile, shared, multiPhoto] = await Promise.all([
    websiteNetworkProfile(websiteId),
    db
      .select({ postId: networkShares.clubPostId, deletedAt: clubPosts.deletedAt })
      .from(networkShares)
      .leftJoin(clubPosts, eq(clubPosts.id, networkShares.clubPostId))
      .where(and(eq(networkShares.sourceType, sourceType), eq(networkShares.sourceId, sourceId), eq(networkShares.websiteId, websiteId)))
      .limit(1),
    multiPhotoEnabled(),
  ]);
  const row = shared[0];
  return {
    profile: profile ? { name: profile.businessName, handle: profile.handle } : null,
    shared: row ? { postId: row.postId && !row.deletedAt ? row.postId : null } : null,
    multiPhoto,
  };
}

/** What a video idea becomes on the Network: its slides as photos, else its video, with its caption as the text. */
export function ideaMedia(idea: { format: string; videoUrl: string | null; slideUrls: string[] | null; coverUrl: string | null; title: string }): SocialMedia | null {
  if (idea.format === "carousel") {
    const urls = (idea.slideUrls ?? []).filter(Boolean);
    return urls.length ? { kind: "photos", urls, alt: idea.title } : null;
  }
  return idea.videoUrl ? { kind: "video", url: idea.videoUrl, coverUrl: idea.coverUrl, name: idea.title } : null;
}

/** What an own social post becomes on the Network: its title, text and link as the text, its picture as the photo. */
export function suggestionPost(row: { title: string | null; body: string; link: string | null; imageUrl: string | null; altText: string | null }): { body: string; media: SocialMedia } {
  const body = row.body.trim();
  const link = row.link?.trim() || null;
  const text = [row.title?.trim() || null, body, link && !body.includes(link) ? link : null].filter(Boolean).join("\n\n");
  const media: SocialMedia = row.imageUrl ? { kind: "photos", urls: [row.imageUrl], alt: row.altText } : { kind: "text" };
  return { body: text, media };
}

/** Puts one video idea on the website's Network profile, once. */
export async function shareIdeaToNetwork(input: { websiteId: string; ideaId: string; userId: string; now?: Date }): Promise<ShareResult> {
  const [idea] = await db.select().from(videoIdeas).where(and(eq(videoIdeas.id, input.ideaId), eq(videoIdeas.websiteId, input.websiteId))).limit(1);
  if (!idea) return { ok: false, error: "not_found" };
  const media = ideaMedia(idea);
  if (!media) return { ok: false, error: "not_ready" };
  return shareOnce({ websiteId: input.websiteId, userId: input.userId, now: input.now, sourceType: VIDEO_SOURCE, sourceId: idea.id, body: idea.caption.trim(), media });
}

/**
 * Puts one own social post (not a reply in someone's discussion) on the
 * website's Network profile, once; `body` is the text as it stands in the
 * drawer, edited or not.
 */
export async function shareSuggestionToNetwork(input: { websiteId: string; suggestionId: string; userId: string; body?: string; now?: Date }): Promise<ShareResult> {
  const [row] = await db
    .select()
    .from(socialSuggestions)
    .where(and(eq(socialSuggestions.id, input.suggestionId), eq(socialSuggestions.websiteId, input.websiteId)))
    .limit(1);
  if (!row || row.kind !== "post") return { ok: false, error: "not_found" };
  const edited = typeof input.body === "string" && input.body.trim() ? input.body : row.body;
  const post = suggestionPost({ ...row, body: edited });
  if (post.body.length > POST_TEXT_MAX) return { ok: false, error: "too_long" };
  return shareOnce({ websiteId: input.websiteId, userId: input.userId, now: input.now, sourceType: SOCIAL_SOURCE, sourceId: row.id, ...post });
}

type ShareResult = { ok: true; postId: string; trimmed: number } | { ok: false; error: NetworkShareError };

/**
 * The claim (the unique source row) and the Network post are one
 * transaction: a refused post leaves nothing recorded, and of two clicks at
 * once one posts.
 */
async function shareOnce(input: { websiteId: string; userId: string; now?: Date; sourceType: NetworkSource; sourceId: string; body: string; media: SocialMedia }): Promise<ShareResult> {
  try {
    return await db.transaction(async (tx) => {
      const [claim] = await tx
        .insert(networkShares)
        .values({ websiteId: input.websiteId, sourceType: input.sourceType, sourceId: input.sourceId, createdBy: input.userId })
        .onConflictDoNothing()
        .returning({ id: networkShares.id });
      if (!claim) return { ok: false as const, error: "already_shared" as const };
      const posted = await publishFromSocial({ userId: input.userId, websiteId: input.websiteId, body: input.body, media: input.media, now: input.now }, tx);
      if (!posted.ok) throw new ShareRefused(posted.error);
      await tx.update(networkShares).set({ clubPostId: posted.postId }).where(and(eq(networkShares.id, claim.id), isNull(networkShares.clubPostId)));
      return { ok: true as const, postId: posted.postId, trimmed: posted.trimmed };
    });
  } catch (error) {
    if (error instanceof ShareRefused) {
      const code = error.code;
      if (code === "no_profile" || code === "rate" || code === "hidden" || code === "too_long") return { ok: false, error: code };
      return { ok: false, error: "failed" };
    }
    throw error;
  }
}

class ShareRefused extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
