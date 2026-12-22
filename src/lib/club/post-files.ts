import "server-only";

import { and, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPostImages, clubPosts } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { deleteArticleImage, storedImagePath } from "@/lib/images/storage";
import { deleteVideoFiles, videoFilePath } from "@/lib/video/storage";

import { videoStill } from "./post-video";

/** The video bucket's folder for a profile's post videos (lib/video/storage.ts signedPostVideo). */
export function videoFolder(profileId: string): string {
  return `network-${profileId}`;
}

/**
 * Deletes the photos, the video and its cover of a post its author deleted (Daniel,
 * 16 Dec 2026: they stayed in storage for ever). Nothing else shows them:
 * shares, notifications and e-mails carry the post's address, not its
 * pictures. Kept:
 *  - every file of a post somebody reported or an administrator removed, as
 *    evidence;
 *  - a file another post still shows (the composer accepts any photo of the
 *    member's own profiles);
 *  - anything outside this profile's own upload folders.
 * Returns how many files it asked storage to delete. A failure is logged
 * and leaves a file behind, never an undeleted post.
 */
export async function deletePostFiles(postId: string, executor: Executor = db): Promise<number> {
  try {
    const [post] = await executor
      .select({ profileId: clubPosts.profileId, imageUrl: clubPosts.imageUrl, videoUrl: clubPosts.videoUrl, videoCoverUrl: clubPosts.videoCoverUrl, deletedAt: clubPosts.deletedAt, removedAt: clubPosts.removedAt, reportedAt: clubPosts.reportedAt })
      .from(clubPosts)
      .where(eq(clubPosts.id, postId))
      .limit(1);
    if (!post || !post.deletedAt || post.removedAt || post.reportedAt) return 0;
    const photos = await executor.select({ url: clubPostImages.url, thumbUrl: clubPostImages.thumbUrl }).from(clubPostImages).where(eq(clubPostImages.postId, postId));
    const ours = (url: string) => {
      const path = storedImagePath(url);
      return Boolean(path && !path.includes("..") && path.startsWith(`network/posts/${post.profileId}/`));
    };
    const images = [...new Set([post.imageUrl, post.videoCoverUrl, ...photos.flatMap((photo) => [photo.url, photo.thumbUrl])])].filter((url): url is string => Boolean(url && ours(url)));
    // The Video format's video and (22 Dec 2026) the videos of a mixed list; a video item's still goes with it.
    const videos = [...new Set([post.videoUrl, ...photos.map((photo) => photo.url)])].filter((url): url is string => Boolean(url && videoFilePath(url, videoFolder(post.profileId))));
    const files = [...images, ...videos];
    if (files.length === 0) return 0;
    const others = await executor
      .select({ imageUrl: clubPosts.imageUrl, videoUrl: clubPosts.videoUrl, videoCoverUrl: clubPosts.videoCoverUrl, url: clubPostImages.url, thumbUrl: clubPostImages.thumbUrl })
      .from(clubPosts)
      .leftJoin(clubPostImages, eq(clubPostImages.postId, clubPosts.id))
      .where(
        and(
          ne(clubPosts.id, postId),
          // A removed post may be restored, and a deleted one that was reported is evidence: both still need their files.
          or(isNull(clubPosts.deletedAt), isNotNull(clubPosts.reportedAt), isNotNull(clubPosts.removedAt)),
          or(inArray(clubPosts.imageUrl, files), inArray(clubPosts.videoUrl, files), inArray(clubPosts.videoCoverUrl, files), inArray(clubPostImages.url, files), inArray(clubPostImages.thumbUrl, files)),
        ),
      );
    const used = new Set(others.flatMap((row) => [row.imageUrl, row.videoUrl, row.videoCoverUrl, row.url, row.thumbUrl]));
    const free = images.filter((url) => !used.has(url));
    // deleteArticleImage takes a photo's smaller copy with it.
    for (const url of free) await deleteArticleImage(url);
    const gone = videos.filter((video) => !used.has(video)).flatMap((video) => {
      const still = videoStill(video);
      return [video, ...(still ? [still.url] : [])];
    });
    if (gone.length === 0) return free.length;
    await deleteVideoFiles(videoFolder(post.profileId), gone);
    return free.length + gone.length;
  } catch (error) {
    console.error("[club] a deleted post's files were not deleted", error);
    return 0;
  }
}
