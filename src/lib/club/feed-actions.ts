"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { onContribution, onContributionChanged } from "@/lib/points/hooks";
import { storedImagePath } from "@/lib/images/storage";
import { isVideoStorageConfigured, signedPostVideo, videoFilePath } from "@/lib/video/storage";

import { onPostPublished } from "./engage-hooks";
import { createPost, hidePost, postImageUrls, reportPost, updatePost, type EditError, type PostError } from "./feed";
import { createKindPost, updateKindPost, type KindPostError } from "./kind-posts";
import { actingProfile, ownedProfiles } from "./ownership";
import { createPollPost, type PollError } from "./polls";
import { videoFolder } from "./post-files";
import { postImageLimit } from "./post-images";
import { removeOwnTag, setPostTags } from "./post-tags";
import { scheduleTeamComments } from "./team-comments";
import type { KindInput } from "./post-kinds";
import { cleanPostImages, editedImagesAllowed, firstPhoto, isVideoItem, mediaProblem, NETWORK_POST_MAX_IMAGES, pollDraftValid, REPORT_REASONS, type ComposeMode, type PostImage } from "./post-rules";
import { cleanVideoSize, type VideoSize } from "./post-video";

/**
 * The feed's calls from the browser (the composer modal, the post "..."
 * menu): publish a post of any of the nine formats, edit one,
 * hide one from one's feed, report one with a reason, and prepare a video
 * upload. Like lib/club/actions.ts, each checks the session and acts only as
 * a profile the member may act as; errors are codes the page words
 * (lib/i18n/network-feed.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function userId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

type Fail<E extends string> = { ok: false; error: E | "signin" | "generic" };

const uuidOrNull = (value: unknown) => (UUID.test(String(value ?? "")) ? String(value) : null);

/** Photo and video addresses are ours, uploaded for one of the member's profiles (every photo and its thumbnail, a video's cover, the videos of a mixed list - 22 Dec 2026). */
async function mediaIsTheirs(user: string, imageUrl: string | null, videoUrl: string | null, images: PostImage[] = [], videoCoverUrl: string | null = null): Promise<boolean> {
  const photos = [imageUrl, videoCoverUrl, ...images.filter((image) => !isVideoItem(image)).flatMap((image) => [image.url, image.thumbUrl])].filter((url): url is string => Boolean(url));
  // A video item's still is read from its own address (cleanPostImages), so the video file is what is checked.
  const videos = [videoUrl, ...images.filter(isVideoItem).map((image) => image.url)].filter((url): url is string => Boolean(url));
  if (photos.length === 0 && videos.length === 0) return true;
  const ids = (await ownedProfiles(user)).map((profile) => profile.id);
  for (const url of photos) {
    const path = storedImagePath(url);
    // app/api/network/post-image stores them under network/posts/<profile id>/.
    if (!path || path.includes("..") || !ids.some((id) => path.startsWith(`network/posts/${id}/`))) return false;
  }
  for (const url of videos) if (!ids.some((id) => videoFilePath(url, videoFolder(id)))) return false;
  return true;
}

/**
 * The composer's photo list, checked: at most the current limit (10 with
 * Admin -> Growth Club's switch on, else 1). null when it is not a valid
 * list; undefined when none was sent (an older screen: imageUrl alone).
 */
async function postImagesOf(input: ComposeInput, editing: string | null = null): Promise<PostImage[] | null | undefined> {
  if (input.mode !== "normal" || input.images === undefined) return input.mode === "normal" ? undefined : [];
  const limit = await postImageLimit();
  if (!editing) return cleanPostImages(input.images, limit);
  // An edit may keep the post's own photos past the limit (a post made while Admin's switch was on).
  const images = cleanPostImages(input.images, NETWORK_POST_MAX_IMAGES);
  if (!images) return null;
  if (images.length <= limit) return images;
  return editedImagesAllowed(images, limit, await postImageUrls(editing)) ? images : null;
}

/** How many photos a post may carry now (the composer asks when it opens). */
export async function postImageLimitAction(): Promise<number> {
  try {
    return await postImageLimit();
  } catch {
    return 1;
  }
}

export type ComposeInput = {
  mode: ComposeMode;
  body: string;
  background?: string | null;
  imageUrl?: string | null;
  /** The photos in order (12 Dec 2026); the first is also imageUrl. */
  images?: PostImage[] | null;
  videoUrl?: string | null;
  videoName?: string | null;
  /** The video's chosen cover, uploaded like a photo (19 Dec 2026); null: the automatic still. */
  videoCoverUrl?: string | null;
  pollOptions?: string[];
  /** An introduction, an opportunity, a launch or a growth story: its own fields (16 Dec 2026); `body` is then not read. */
  kind?: KindInput | null;
  asProfileId?: string | null;
  /** The businesses tagged on the post (22 Dec 2026, post-tags.ts); left out on an edit: the tags stay. */
  tagIds?: string[] | null;
};

/** Saves the post's tags; a failure never fails the post itself. */
async function saveTags(userId: string, postId: string, tagIds: unknown): Promise<void> {
  if (!Array.isArray(tagIds)) return;
  try {
    await setPostTags({ userId, postId, profileIds: tagIds });
  } catch (error) {
    console.error("[club] post tags not saved", error);
  }
}

type ComposeError = PostError | PollError | EditError | KindPostError | "media";

/** The picture of a post with its own fields (an opportunity may have one), checked like any photo; null when it is not theirs. */
async function kindPicture(user: string, input: ComposeInput): Promise<PostImage[] | null> {
  if (input.kind?.kind !== "opportunity") return [];
  const images = cleanPostImages(input.images, 1);
  return images && (await mediaIsTheirs(user, null, null, images)) ? images : null;
}

/** Publishes the composer's post (design composeModal "Post"): live at once, as the acting profile. */
export async function publishFeedPostAction(input: ComposeInput): Promise<{ ok: true; id: string } | Fail<ComposeError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(input.asProfileId));
  if (!acting) return { ok: false, error: "no_profile" };
  let result: { ok: true; id: string } | { ok: false; error: ComposeError };
  if (input.kind) {
    const images = await kindPicture(id, input);
    if (!images) return { ok: false, error: "media" };
    result = await createKindPost({ userId: id, profileId: acting.id, post: input.kind, images });
  } else if (input.mode === "poll") {
    const options = Array.isArray(input.pollOptions) ? input.pollOptions.slice(0, 12).map(String) : [];
    if (!pollDraftValid(String(input.body ?? ""), options)) return { ok: false, error: "options" };
    result = await createPollPost({ userId: id, profileId: acting.id, question: String(input.body ?? ""), options });
  } else {
    const background = input.mode === "background" ? (input.background ?? null) : null;
    const images = await postImagesOf(input);
    if (images === null) return { ok: false, error: "media" };
    const imageUrl = input.mode === "normal" ? (images?.length ? (firstPhoto(images)?.url ?? null) : (input.imageUrl ?? null)) : null;
    const videoUrl = input.mode === "normal" ? (input.videoUrl ?? null) : null;
    const videoCoverUrl = videoUrl ? input.videoCoverUrl : null;
    if (!(await mediaIsTheirs(id, imageUrl, videoUrl, images ?? [], videoCoverUrl ?? null))) return { ok: false, error: "media" };
    result = await createPost({ userId: id, profileId: acting.id, body: String(input.body ?? ""), background, imageUrl, images, videoUrl, videoName: input.videoName ?? null, videoCoverUrl });
  }
  if (!result.ok) return result;
  await saveTags(id, result.id, input.tagIds);
  try {
    await onPostPublished({ profileId: acting.id, postId: result.id });
  } catch (error) {
    console.error("[club] engagement after a post not recorded", error);
  }
  // The team profiles' automatic comments (22 Dec 2026): queued only while Admin's switch is on; never throws.
  await scheduleTeamComments(result.id);
  await onContribution(id);
  revalidatePath("/network");
  return result;
}

/** Saves the author's edit (design "Edit post" / "Save"); a poll is locked once someone has voted. */
export async function updateFeedPostAction(postId: string, input: ComposeInput): Promise<{ ok: true } | Fail<ComposeError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  if (input.kind) {
    const pictures = await kindPicture(id, input);
    if (!pictures) return { ok: false, error: "media" };
    const saved = await updateKindPost({ userId: id, postId: String(postId), post: input.kind, images: pictures });
    if (saved.ok) await saveTags(id, String(postId), input.tagIds);
    if (saved.ok) await onContributionChanged("post", String(postId));
    if (saved.ok) revalidatePath("/network", "layout");
    return saved;
  }
  const background = input.mode === "background" ? (input.background ?? null) : null;
  const images = await postImagesOf(input, String(postId));
  if (images === null) return { ok: false, error: "media" };
  const imageUrl = input.mode === "normal" ? (images?.length ? (firstPhoto(images)?.url ?? null) : (input.imageUrl ?? null)) : null;
  const videoUrl = input.mode === "normal" ? (input.videoUrl ?? null) : null;
  if (input.mode === "poll" && !pollDraftValid(String(input.body ?? ""), Array.isArray(input.pollOptions) ? input.pollOptions.map(String) : [])) return { ok: false, error: "options" };
  const videoCoverUrl = videoUrl ? input.videoCoverUrl : null;
  if (!(await mediaIsTheirs(id, imageUrl, videoUrl, images ?? [], videoCoverUrl ?? null))) return { ok: false, error: "media" };
  const result = await updatePost({
    userId: id,
    postId,
    body: String(input.body ?? ""),
    background,
    imageUrl,
    images,
    videoUrl,
    videoName: input.videoName ?? null,
    videoCoverUrl,
    poll: input.mode === "poll" ? { options: Array.isArray(input.pollOptions) ? input.pollOptions.map(String) : [] } : null,
  });
  if (result.ok) await saveTags(id, String(postId), input.tagIds);
  if (result.ok) await onContributionChanged("post", String(postId));
  if (result.ok) revalidatePath("/network");
  return result;
}

/** A tagged business takes its tag off a post (as `asProfileId`, one of the member's profiles). */
export async function removeTagAction(postId: string, asProfileId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId)) || !UUID.test(String(asProfileId))) return { ok: false, error: "not_found" };
  if (!(await removeOwnTag({ userId: id, postId: String(postId), profileId: String(asProfileId) }))) return { ok: false, error: "not_found" };
  revalidatePath("/network", "layout");
  return { ok: true };
}

/** "Hide from feed" (other people's posts). */
export async function hidePostAction(postId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  return (await hidePost(id, postId)) ? { ok: true } : { ok: false, error: "not_found" };
}

/** "Report this post" with its reason and optional context. */
export async function reportPostReasonAction(postId: string, reason: string, context: string): Promise<{ ok: true; state: "reported" | "already" } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId))) return { ok: false, error: "not_found" };
  const known = (REPORT_REASONS as readonly string[]).includes(String(reason)) ? String(reason) : REPORT_REASONS[0];
  const state = await reportPost(id, postId, known, db, String(context ?? ""));
  return state === "not_found" ? { ok: false, error: "not_found" } : { ok: true, state };
}

/**
 * A signed address the browser uploads a post's video to (straight to
 * storage: a 50 MB file never passes through a server function), in the
 * acting profile's folder of the video bucket; `still` is the video's size
 * when the browser has a still picture of it, which then gets an address too
 * (`stillUrl`, sent before the video - lib/club/post-video.ts).
 */
export async function preparePostVideoAction(
  file: { type: string; size: number; still?: VideoSize | null },
  asProfileId?: string | null,
): Promise<{ ok: true; signedUrl: string; publicUrl: string; stillUrl: string | null } | Fail<"no_profile" | "not_configured" | "video" | "video_size">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, uuidOrNull(asProfileId));
  if (!acting) return { ok: false, error: "no_profile" };
  const problem = mediaProblem("video", { type: String(file?.type ?? ""), size: Number(file?.size ?? Infinity) });
  if (problem === "video" || problem === "video_size") return { ok: false, error: problem };
  if (!isVideoStorageConfigured()) return { ok: false, error: "not_configured" };
  try {
    const upload = await signedPostVideo(videoFolder(acting.id), file.type, cleanVideoSize(file.still));
    return { ok: true, ...upload };
  } catch (error) {
    console.error("[club] post video upload not prepared", error);
    return { ok: false, error: "generic" };
  }
}
