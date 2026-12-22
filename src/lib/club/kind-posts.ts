import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubOpportunities, clubPosts } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { dailyLimitReached, publishProblem, savePostImages } from "./feed";
import { canEditPost } from "./edit-window";
import { cleanMentions, notifyMentions } from "./mentions";
import { canActAs } from "./ownership";
import { checkKindPost, readIntroDetails, type KindContent, type KindError, type KindInput } from "./post-kinds";
import { cleanPostImages, type PostImage } from "./post-rules";
import { addProfileOpenTo } from "./profiles";

/**
 * The posts with fields of their own (16 Dec 2026 ticket: a business
 * introduction, an opportunity, a launch, a growth story): checked by
 * post-kinds.ts checkKindPost, live at once, and counted with every other
 * post of the day. An opportunity may carry one picture; the caller has
 * checked that its address is one of ours, uploaded for this profile.
 * A post never changes its kind: an edit keeps it. What an introduction says
 * the business is open to is added to its profile (profiles.ts
 * addProfileOpenTo), on publishing and on an edit.
 */

export type KindPostError = "no_profile" | "hidden" | "rate" | "media" | KindError;

/** An opportunity's one picture; null when what was sent is not a picture list of at most one. */
function pictureOf(kind: KindInput["kind"], images: PostImage[] | null | undefined): PostImage[] | null {
  return kind === "opportunity" ? cleanPostImages(images ?? [], 1) : [];
}

function row(content: KindContent, images: PostImage[]) {
  return { title: content.title, body: content.body, linkUrl: content.link, details: content.details, imageUrl: images[0]?.url ?? null };
}

/** An introduction's "open to", written to the profile too. */
async function keepOpenTo(profileId: string, content: KindContent, executor: Executor): Promise<void> {
  if (content.kind === "intro") await addProfileOpenTo(profileId, readIntroDetails(content.details).openTo, executor);
}

export async function createKindPost(
  input: { userId: string; profileId: string; post: KindInput; images?: PostImage[] | null; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: KindPostError }> {
  const problem = await publishProblem(input.userId, input.profileId, executor);
  if (problem) return { ok: false, error: problem };
  const checked = checkKindPost({ ...input.post, body: await cleanMentions(String(input.post.body ?? ""), executor) });
  if (!checked.ok) return checked;
  const images = pictureOf(input.post.kind, input.images);
  if (!images) return { ok: false, error: "media" };
  const now = input.now ?? new Date();
  if (await dailyLimitReached(input.profileId, now, executor)) return { ok: false, error: "rate" };
  const { content } = checked;
  const id = await executor.transaction(async (tx) => {
    const [post] = await tx
      .insert(clubPosts)
      .values({ profileId: input.profileId, userId: input.userId, kind: content.kind, ...row(content, images), createdAt: now })
      .returning({ id: clubPosts.id });
    if (content.opportunity) await tx.insert(clubOpportunities).values({ postId: post.id, ...content.opportunity, createdAt: now });
    if (images.length) await savePostImages(post.id, images, tx);
    await keepOpenTo(input.profileId, content, tx);
    return post.id;
  });
  await notifyMentions({ text: content.body, userId: input.userId, authorProfileId: input.profileId, postId: id, now }, executor);
  return { ok: true, id };
}

/** The author edits one, within NETWORK_POST_EDIT_MINUTES of publishing it (edit-window.ts). A closed opportunity stays closed. */
export async function updateKindPost(
  input: { userId: string; postId: string; post: KindInput; images?: PostImage[] | null; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "edit_closed" | KindPostError }> {
  const [post] = await executor
    .select({ id: clubPosts.id, profileId: clubPosts.profileId, kind: clubPosts.kind, createdAt: clubPosts.createdAt })
    .from(clubPosts)
    .where(and(eq(clubPosts.id, input.postId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt)))
    .limit(1);
  if (!post || post.kind !== input.post.kind || !(await canActAs(input.userId, post.profileId, executor))) return { ok: false, error: "not_found" };
  const now = input.now ?? new Date();
  if (!canEditPost(post.createdAt, now)) return { ok: false, error: "edit_closed" };
  const checked = checkKindPost({ ...input.post, body: await cleanMentions(String(input.post.body ?? ""), executor) });
  if (!checked.ok) return checked;
  const images = pictureOf(input.post.kind, input.images);
  if (!images) return { ok: false, error: "media" };
  const { content } = checked;
  await executor.transaction(async (tx) => {
    await tx.update(clubPosts).set({ ...row(content, images), editedAt: now }).where(eq(clubPosts.id, post.id));
    if (content.opportunity) await tx.update(clubOpportunities).set(content.opportunity).where(eq(clubOpportunities.postId, post.id));
    await savePostImages(post.id, images, tx);
    await keepOpenTo(post.profileId, content, tx);
  });
  await notifyMentions({ text: content.body, userId: input.userId, authorProfileId: post.profileId, postId: post.id, now }, executor);
  return { ok: true };
}
