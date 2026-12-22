import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { createPost, type PostError } from "./feed";
import { postImageLimit } from "./post-images";

/**
 * THE ONE WAY Social and Videos put a post on RepGet Network (client, 22 Dec
 * 2026: "enable RepGet Network on each type of posts, video, carousel etc.").
 * Written by the Social side; it only reads the Network's tables and calls
 * the Network's own createPost (lib/club/feed.ts), so every rule of a
 * Network post holds: the member must be able to act as the profile, the
 * profile must be visible, the text and media are checked, and the daily
 * limit counts it.
 *
 * Posted as the WEBSITE'S OWN business profile (club_profiles.website_id);
 * without one there is nothing to post as, and the caller shows "Join
 * RepGet Network" instead.
 *
 * Slides become a post of several photos - as many as the Network allows
 * now (Admin switch network_multi_photo: off, one photo, the first slide;
 * `trimmed` says how many were left out). A video is a video post, with its
 * cover as the still. Text alone is a text post.
 */

export type SocialMedia =
  | { kind: "photos"; urls: string[]; alt?: string | null }
  | { kind: "video"; url: string; coverUrl?: string | null; name?: string | null }
  | { kind: "text" };

export type NetworkProfileRef = { id: string; handle: string; businessName: string };

/** The website's own Network profile that can post now (visible), or null. */
export async function websiteNetworkProfile(websiteId: string, executor: Executor = db): Promise<NetworkProfileRef | null> {
  const [row] = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.websiteId, websiteId), eq(clubProfiles.visibility, "visible")))
    .orderBy(asc(clubProfiles.createdAt))
    .limit(1);
  return row ?? null;
}

export type PublishFromSocialResult =
  | { ok: true; postId: string; profile: NetworkProfileRef; trimmed: number }
  | { ok: false; error: "no_profile" | PostError };

/** Publishes one post on the website's Network profile as `userId` (a member of its workspace). */
export async function publishFromSocial(
  input: { userId: string; websiteId: string; body: string; media: SocialMedia; now?: Date },
  executor: Executor = db,
): Promise<PublishFromSocialResult> {
  const profile = await websiteNetworkProfile(input.websiteId, executor);
  if (!profile) return { ok: false, error: "no_profile" };
  const body = input.body.trim().slice(0, 3000);
  let trimmed = 0;
  let media: Parameters<typeof createPost>[0] = { userId: input.userId, profileId: profile.id, body, now: input.now };
  if (input.media.kind === "photos") {
    const limit = await postImageLimit(executor);
    const urls = input.media.urls.filter(Boolean);
    const kept = urls.slice(0, limit);
    trimmed = urls.length - kept.length;
    const alt = input.media.alt?.trim() || null;
    media = { ...media, images: kept.map((url) => ({ url, thumbUrl: null, width: null, height: null, alt })) };
  } else if (input.media.kind === "video") {
    media = { ...media, videoUrl: input.media.url, videoCoverUrl: input.media.coverUrl ?? null, videoName: input.media.name ?? null };
  }
  const created = await createPost(media, executor);
  if (!created.ok) return created;
  return { ok: true, postId: created.id, profile, trimmed };
}
