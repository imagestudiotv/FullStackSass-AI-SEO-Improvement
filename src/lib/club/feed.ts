import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, isNull, notInArray, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubHiddenPosts, clubOpportunities, clubPolls, clubPollVotes, clubPostImages, clubPosts, clubPostTags, clubPostUpvotes, clubProfiles, clubReports } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { POSTS_PER_DAY } from "./config";
import { canEditPost } from "./edit-window";
import { profileWebsiteUrl } from "./handles";
import { textPieces } from "./linkify";
import { listedProfileSql } from "./listing";
import { cleanMentions, notifyMentions } from "./mentions";
import { canActAs, sameAccount } from "./ownership";
import { deletePostFiles } from "./post-files";
import { isPostKind, readOpportunity, type OpportunityView, type PostKind } from "./post-kinds";
import { checkPostContent, isVideoItem, REPORT_CONTEXT_MAX, REPORT_REASONS, type ContentError, type PostContentInput, type PostImage } from "./post-rules";
import { readPostTags, type PostTag } from "./tag-rules";
import { rememberTeamGesture } from "./team-gesture-log";
import { utcDay } from "./upvotes";
import { voterFor, votesOf } from "./voting";

/**
 * The Network feed (docs/network.md): posts go live at once (Daniel's
 * default), anyone signed in may report one (once), an administrator
 * removes it (Admin -> Growth Club), its author deletes it. Text and an
 * optional link; links in posts are always nofollow ugc.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const live = and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt));
const upvoteCount = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;
/**
 * The upvotes that order posts ("Recommended", Trending): those between profiles of one account (18 Dec 2026) and
 * the team's automatic ones (19 Dec 2026: every post gets them, so they say nothing about it) are shown but have no weight.
 */
export const upvoteWeight = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id" and not u.same_account and not u.automatic)`;
/** A post's photos in order (club_post_images, 0117), as JSON: [] for none or a post from before the list. */
const imagesJson = sql<unknown>`(select coalesce(json_agg(json_build_object('url', i.url, 'thumbUrl', i.thumb_url, 'width', i.width, 'height', i.height, 'alt', i.alt, 'kind', i.kind) order by i.position), '[]'::json) from ${clubPostImages} i where i.post_id = "club_posts"."id")`;
/** An opportunity's facts (club_opportunities, 0125), as JSON: null for any other post. */
const opportunityJson = sql<unknown>`(select json_build_object('category', o.category, 'location', o.location, 'theme', o.theme, 'status', o.status) from ${clubOpportunities} o where o.post_id = "club_posts"."id")`;

/** The businesses tagged on it (club_post_tags, 0137), as JSON: visible ones whose tag is on, in the order tagged. */
const tagsJson = sql<unknown>`(select coalesce(json_agg(json_build_object('id', tp.id, 'handle', tp.handle, 'businessName', tp.business_name) order by t.created_at, t.id), '[]'::json) from ${clubPostTags} t join ${clubProfiles} tp on tp.id = t.profile_id where t.post_id = "club_posts"."id" and t.removed_at is null and tp.visibility = 'visible')`;

export type FeedSort = "recommended" | "latest";

export type FeedPost = {
  id: string;
  body: string;
  linkUrl: string | null;
  createdAt: Date;
  upvotes: number;
  author: { id: string; handle: string; businessName: string; logoUrl: string | null; team: boolean };
  /** The feed gap build's media and background (lib/club/post-rules.ts); absent on posts read before it. */
  imageUrl?: string | null;
  videoUrl?: string | null;
  videoName?: string | null;
  /** The cover its author chose (19 Dec 2026); null: the automatic still (post-video.ts). */
  videoCoverUrl?: string | null;
  background?: string | null;
  editedAt?: Date | null;
  /** Its photos in order (12 Dec 2026); a post from before has only imageUrl. */
  images?: PostImage[];
  /** What it is (0125, lib/club/post-kinds.ts); "post" when left out. */
  kind?: PostKind;
  /** The headline of an introduction, an opportunity, a launch or a growth story. */
  title?: string | null;
  /** An introduction's and a growth story's other fields, read by readIntroDetails / readGrowthDetails. */
  details?: unknown;
  opportunity?: OpportunityView | null;
  /** The businesses tagged on it (22 Dec 2026, tag-rules.ts); absent on posts read before. */
  tags?: PostTag[];
};

/** The columns a FeedPost is read from (feed, saved posts, sponsored posts), with toFeedPost. */
export const feedPostColumns = {
  id: clubPosts.id,
  body: clubPosts.body,
  linkUrl: clubPosts.linkUrl,
  imageUrl: clubPosts.imageUrl,
  videoUrl: clubPosts.videoUrl,
  videoName: clubPosts.videoName,
  videoCoverUrl: clubPosts.videoCoverUrl,
  background: clubPosts.background,
  editedAt: clubPosts.editedAt,
  images: imagesJson,
  kind: clubPosts.kind,
  title: clubPosts.title,
  details: clubPosts.details,
  opportunity: opportunityJson,
  tags: tagsJson,
  createdAt: clubPosts.createdAt,
  upvotes: upvoteCount,
  authorId: clubProfiles.id,
  handle: clubProfiles.handle,
  businessName: clubProfiles.businessName,
  logoUrl: clubProfiles.logoUrl,
  blogProfileId: clubProfiles.blogProfileId,
};

type FeedPostRow = {
  id: string;
  body: string;
  linkUrl: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  videoName: string | null;
  videoCoverUrl?: string | null;
  background: string | null;
  editedAt: Date | null;
  images?: unknown;
  kind?: string | null;
  title?: string | null;
  details?: unknown;
  opportunity?: unknown;
  tags?: unknown;
  createdAt: Date;
  upvotes: number;
  authorId: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  blogProfileId: string | null;
};

export function toFeedPost(row: FeedPostRow): FeedPost {
  return {
    id: row.id,
    body: row.body,
    linkUrl: row.linkUrl,
    imageUrl: row.imageUrl,
    videoUrl: row.videoUrl,
    videoName: row.videoName,
    videoCoverUrl: row.videoCoverUrl ?? null,
    background: row.background,
    editedAt: row.editedAt,
    images: postImagesOf(row.images, row.imageUrl),
    kind: isPostKind(row.kind) ? row.kind : "post",
    title: row.title ?? null,
    details: row.details ?? null,
    opportunity: readOpportunity(typeof row.opportunity === "string" ? safeJson(row.opportunity) : row.opportunity),
    tags: readPostTags(row.tags),
    createdAt: row.createdAt,
    upvotes: Number(row.upvotes),
    author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl, team: row.blogProfileId !== null },
  };
}

/** The photos read with a post; a post from before the list (or a failed read) shows its one imageUrl. */
export function postImagesOf(value: unknown, imageUrl: string | null): PostImage[] {
  const list = typeof value === "string" ? safeJson(value) : value;
  const images = Array.isArray(list)
    ? list
        .map((item) => item as Partial<PostImage>)
        .filter((item) => typeof item?.url === "string" && item.url)
        .map((item): PostImage => ({ url: String(item.url), thumbUrl: item.thumbUrl ? String(item.thumbUrl) : null, width: Number(item.width) || null, height: Number(item.height) || null, alt: item.alt ? String(item.alt) : null, ...(item.kind === "video" ? { kind: "video" as const } : {}) }))
    : [];
  if (images.length) return images;
  return imageUrl ? [{ url: imageUrl, thumbUrl: null, width: null, height: null, alt: null }] : [];
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A post's stored photo addresses (the edit check: photos kept past the current limit must be these). */
export async function postImageUrls(postId: string, executor: Executor = db): Promise<string[]> {
  const rows = await executor.select({ url: clubPostImages.url }).from(clubPostImages).where(eq(clubPostImages.postId, postId)).orderBy(clubPostImages.position);
  return rows.map((row) => row.url);
}

/** Writes a post's photo list (positions 0..n-1), replacing any before. */
export async function savePostImages(postId: string, images: PostImage[], executor: Executor): Promise<void> {
  await executor.delete(clubPostImages).where(eq(clubPostImages.postId, postId));
  if (images.length === 0) return;
  await executor.insert(clubPostImages).values(
    images.map((image, position) => ({ postId, position, url: image.url, thumbUrl: image.thumbUrl, width: image.width, height: image.height, alt: image.alt, kind: isVideoItem(image) ? "video" : "photo" })),
  );
}

/** Hashtags in a text ("#SEO" -> "SEO"), as the design reads them; never a "#part" of a link (lib/club/linkify.ts). */
export function hashtagsOf(text: string): string[] {
  return textPieces(String(text ?? "")).flatMap((piece) => (piece.kind === "tag" ? [piece.topic] : []));
}

/**
 * Live posts by visible profiles. "recommended" ranks by upvotes against
 * age (a post's score halves roughly every day); "latest" is newest first.
 * `topic` keeps posts carrying that hashtag; `profileId` one author's;
 * `hiddenFor` leaves out the posts that member hid ("Hide from feed");
 * `offset` skips the ones already shown (the feed's infinite scroll);
 * `kind` keeps one kind of post (the feed's filters) - of opportunities, the open ones;
 * `first` puts these posts before all others in the order given (lib/club/top-posts.ts), each once and
 * under the same conditions, so one that cannot be shown is simply not there; `without` leaves posts out.
 */
export async function listFeed(
  options: { sort: FeedSort; limit: number; topic?: string | null; profileId?: string | null; hiddenFor?: string | null; offset?: number; kind?: PostKind | null; first?: string[]; without?: string[] },
  executor: Executor = db,
): Promise<FeedPost[]> {
  const conditions: (SQL | undefined)[] = [live, eq(clubProfiles.visibility, "visible")];
  // One author's posts (their profile page, which itself is a 404 for an unlisted profile) are not filtered; the feeds leave ghost profiles out (lib/club/listing.ts).
  if (options.profileId) conditions.push(eq(clubPosts.profileId, options.profileId));
  else conditions.push(listedProfileSql);
  if (options.hiddenFor) {
    conditions.push(sql`not exists (select 1 from ${clubHiddenPosts} h where h.post_id = "club_posts"."id" and h.user_id = ${options.hiddenFor})`);
  }
  if (options.without?.length) conditions.push(notInArray(clubPosts.id, options.without));
  if (options.kind) conditions.push(eq(clubPosts.kind, options.kind));
  if (options.kind === "opportunity") conditions.push(sql`exists (select 1 from ${clubOpportunities} o where o.post_id = "club_posts"."id" and o.status = 'open')`);
  const topic = String(options.topic ?? "").trim().replace(/^#/, "");
  if (topic) conditions.push(sql`${clubPosts.body} ~* ${`(^|[^[:alnum:]_])#${topic.replace(/[^\p{L}\p{N}_-]/gu, "")}([^[:alnum:]_-]|$)`}`);
  const order =
    options.sort === "latest"
      ? [desc(clubPosts.createdAt), desc(clubPosts.id)]
      : [
          sql`(${upvoteWeight} + 1) / power(extract(epoch from (now() - ${clubPosts.createdAt})) / 3600 + 2, 1.2) desc`,
          desc(clubPosts.createdAt),
        ];
  const first = options.first ?? [];
  if (first.length) {
    const places = first.map((id, index) => sql`when ${id}::uuid then ${sql.raw(String(index))}`);
    order.unshift(sql`case ${clubPosts.id} ${sql.join(places, sql` `)} else ${sql.raw(String(first.length))} end`);
  }
  const rows = await executor
    .select(feedPostColumns)
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(...conditions))
    .orderBy(...order)
    .limit(options.limit)
    .offset(Math.max(0, Math.floor(options.offset ?? 0)));
  return rows.map(toFeedPost);
}

/** One live post by a visible profile (the /post/<id> discussion page); null when gone. */
export async function getPost(postId: string, executor: Executor = db): Promise<FeedPost | null> {
  const [row] = await executor
    .select(feedPostColumns)
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(eq(clubPosts.id, postId), live, eq(clubProfiles.visibility, "visible")))
    .limit(1);
  return row ? toFeedPost(row) : null;
}

/** The most used hashtags in the last 30 days of live posts ("Trending now"). */
export async function trendingTopics(limit = 5, executor: Executor = db, now: Date = new Date()): Promise<{ topic: string; posts: number }[]> {
  const rows = await executor
    .select({ body: clubPosts.body })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(live, eq(clubProfiles.visibility, "visible"), listedProfileSql, gte(clubPosts.createdAt, new Date(now.getTime() - 30 * DAY_MS))))
    .orderBy(desc(clubPosts.createdAt))
    .limit(500);
  const counts = new Map<string, { topic: string; posts: number }>();
  for (const row of rows) {
    for (const tag of new Set(hashtagsOf(row.body).map((t) => t.toLowerCase()))) {
      const original = hashtagsOf(row.body).find((t) => t.toLowerCase() === tag) ?? tag;
      const entry = counts.get(tag) ?? { topic: original, posts: 0 };
      entry.posts += 1;
      counts.set(tag, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.posts - a.posts || a.topic.localeCompare(b.topic)).slice(0, limit);
}

/** Whether `userId` may publish as this profile now: null, or why not. */
export async function publishProblem(userId: string, profileId: string, executor: Executor = db): Promise<"no_profile" | "hidden" | null> {
  if (!(await canActAs(userId, profileId, executor))) return "no_profile";
  const [profile] = await executor.select({ visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  if (!profile) return "no_profile";
  return profile.visibility === "visible" ? null : "hidden";
}

/** Whether the profile has published its POSTS_PER_DAY today (UTC), posts of every kind together. */
export async function dailyLimitReached(profileId: string, now: Date, executor: Executor = db): Promise<boolean> {
  const [today] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubPosts)
    .where(and(eq(clubPosts.profileId, profileId), gte(clubPosts.createdAt, new Date(`${utcDay(now)}T00:00:00Z`))));
  return Number(today?.n ?? 0) >= POSTS_PER_DAY;
}

export type PostError = "no_profile" | "hidden" | "link" | "rate" | ContentError;

/**
 * Publishes a post as `profileId` (one the member may act as); live at once.
 * Its text, photo, video or background are checked by checkPostContent
 * (lib/club/post-rules.ts); the caller has checked that a photo or video
 * address is one of ours, uploaded for this profile. @mentions in the text
 * are checked (mentions.ts cleanMentions) and the businesses told once.
 */
export async function createPost(
  input: { userId: string; profileId: string; body: string; linkUrl?: string | null; kind?: "post" | "poll"; now?: Date } & Omit<PostContentInput, "body">,
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: PostError }> {
  const problem = await publishProblem(input.userId, input.profileId, executor);
  if (problem) return { ok: false, error: problem };
  const checked = checkPostContent({ ...input, body: await cleanMentions(input.body, executor) });
  if (!checked.ok) return checked;
  const { body, background, imageUrl, videoUrl, videoName, videoCoverUrl, images } = checked.content;
  const rawLink = String(input.linkUrl ?? "").trim();
  const linkUrl = rawLink ? profileWebsiteUrl(rawLink) : null;
  if (rawLink && !linkUrl) return { ok: false, error: "link" };
  const now = input.now ?? new Date();
  if (await dailyLimitReached(input.profileId, now, executor)) return { ok: false, error: "rate" };
  const [row] = await executor
    .insert(clubPosts)
    .values({ profileId: input.profileId, userId: input.userId, body, linkUrl, imageUrl, videoUrl, videoName, videoCoverUrl, background, kind: input.kind ?? "post", createdAt: now })
    .returning({ id: clubPosts.id });
  if (input.images) await savePostImages(row.id, images, executor);
  await notifyMentions({ text: body, userId: input.userId, authorProfileId: input.profileId, postId: row.id, now }, executor);
  return { ok: true, id: row.id };
}

export type EditError = "not_found" | "edit_closed" | "poll_locked" | "options" | ContentError;

/**
 * The author edits a live post (design "Edit post"): its text, photo, video
 * or background, and a poll's question and options - but never a poll once
 * someone has voted, and nothing after the first NETWORK_POST_EDIT_MINUTES
 * (edit-window.ts, Daniel 22 Dec 2026: "edit_closed"). Its link is kept. edited_at records the change. The
 * kinds with fields of their own are edited in kind-posts.ts.
 */
export async function updatePost(
  input: { userId: string; postId: string; poll?: { options: string[] } | null; now?: Date } & PostContentInput,
  executor: Executor = db,
): Promise<{ ok: true } | { ok: false; error: EditError }> {
  const [post] = await executor.select({ id: clubPosts.id, profileId: clubPosts.profileId, imageUrl: clubPosts.imageUrl, videoUrl: clubPosts.videoUrl, videoCoverUrl: clubPosts.videoCoverUrl, kind: clubPosts.kind, createdAt: clubPosts.createdAt }).from(clubPosts).where(and(eq(clubPosts.id, input.postId), live)).limit(1);
  if (!post || (post.kind !== "post" && post.kind !== "poll") || !(await canActAs(input.userId, post.profileId, executor))) return { ok: false, error: "not_found" };
  const now = input.now ?? new Date();
  if (!canEditPost(post.createdAt, now)) return { ok: false, error: "edit_closed" };
  const [poll] = await executor.select({ postId: clubPolls.postId }).from(clubPolls).where(eq(clubPolls.postId, post.id)).limit(1);
  if (poll) {
    const [votes] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubPollVotes).where(eq(clubPollVotes.postId, post.id));
    if (Number(votes?.n ?? 0) > 0) return { ok: false, error: "poll_locked" };
    const { cleanPollOptions } = await import("./engage-rules");
    const { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS, POLL_OPTION_MAX, POLL_QUESTION_MAX } = await import("./engage-config");
    const question = (await cleanMentions(String(input.body ?? ""), executor)).trim();
    if (!question) return { ok: false, error: "empty" };
    if (question.length > POLL_QUESTION_MAX) return { ok: false, error: "too_long" };
    const options = cleanPollOptions(input.poll?.options ?? [], { min: POLL_MIN_OPTIONS, max: POLL_MAX_OPTIONS, length: POLL_OPTION_MAX });
    if (!options) return { ok: false, error: "options" };
    await executor.update(clubPosts).set({ body: question, editedAt: now }).where(eq(clubPosts.id, post.id));
    await executor.update(clubPolls).set({ options }).where(eq(clubPolls.postId, post.id));
    await notifyMentions({ text: question, userId: input.userId, authorProfileId: post.profileId, postId: post.id, now }, executor);
    return { ok: true };
  }
  const checked = checkPostContent({ ...input, body: await cleanMentions(String(input.body ?? ""), executor) });
  if (!checked.ok) return checked;
  const { body, background, imageUrl, videoUrl, videoName, images } = checked.content;
  // An older screen does not know the cover: it stays while the video does.
  const videoCoverUrl = input.videoCoverUrl === undefined && videoUrl === post.videoUrl ? post.videoCoverUrl : checked.content.videoCoverUrl;
  await executor.update(clubPosts).set({ body, background, imageUrl, videoUrl, videoName, videoCoverUrl, editedAt: now }).where(eq(clubPosts.id, post.id));
  // The photo list follows the edit. An edit from an older screen (imageUrl only, no list) keeps the list while the
  // first photo is unchanged; a removed or replaced photo makes the list that one photo (or none).
  if (input.images) await savePostImages(post.id, images, executor);
  else if (imageUrl !== post.imageUrl) await savePostImages(post.id, imageUrl ? images : [], executor);
  await notifyMentions({ text: body, userId: input.userId, authorProfileId: post.profileId, postId: post.id, now }, executor);
  return { ok: true };
}

/** "Hide from feed": the member stops seeing a post in their feed (once; hiding twice is the same). */
export async function hidePost(userId: string, postId: string, executor: Executor = db): Promise<boolean> {
  const [post] = await executor.select({ id: clubPosts.id }).from(clubPosts).where(and(eq(clubPosts.id, postId), live)).limit(1);
  if (!post) return false;
  await executor.insert(clubHiddenPosts).values({ userId, postId }).onConflictDoNothing();
  return true;
}

/** The author (anyone who may act as its profile) deletes their post, and its photos and video with it (post-files.ts says which are kept). */
export async function deletePost(userId: string, postId: string, executor: Executor = db): Promise<boolean> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, postId)).limit(1);
  if (!post || !(await canActAs(userId, post.profileId, executor))) return false;
  const deleted = await executor
    .update(clubPosts)
    .set({ deletedAt: new Date() })
    .where(and(eq(clubPosts.id, postId), isNull(clubPosts.deletedAt)))
    .returning({ id: clubPosts.id });
  if (deleted.length > 0) await deletePostFiles(postId, executor);
  return true;
}

/**
 * Reports a live post, once per member, with a reason (design: Spam,
 * Misleading content, Harassment, Impersonation, Other) and optional
 * context; the post stays live and appears in Admin -> Growth Club.
 */
export async function reportPost(userId: string, postId: string, reason: string | null, executor: Executor = db, context: string | null = null): Promise<"reported" | "already" | "not_found"> {
  const [post] = await executor.select({ id: clubPosts.id }).from(clubPosts).where(and(eq(clubPosts.id, postId), live)).limit(1);
  if (!post) return "not_found";
  const known = (REPORT_REASONS as readonly string[]).includes(String(reason ?? "")) ? String(reason) : reason?.trim().slice(0, 500) || null;
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "post", targetId: postId, reporterUserId: userId, reason: known, context: context?.trim().slice(0, REPORT_CONTEXT_MAX) || null })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return "already";
  await executor
    .update(clubPosts)
    .set({ reportCount: sql`${clubPosts.reportCount} + 1`, reportedAt: sql`coalesce(${clubPosts.reportedAt}, now())` })
    .where(eq(clubPosts.id, postId));
  return "reported";
}

/** An administrator removes (or restores) a post. */
export async function setPostRemoved(postId: string, removed: boolean, adminEmail: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubPosts)
    .set(removed ? { removedAt: new Date(), removedBy: adminEmail } : { removedAt: null, removedBy: null })
    .where(eq(clubPosts.id, postId))
    .returning({ id: clubPosts.id });
  return rows.length > 0;
}

/**
 * Turns the acting profile's upvote on a live post on or off (`as`: one of
 * the member's profiles, else the request's). `voter` and `withdrawn` (whose
 * votes went) are for the reputation it earns (engage-hooks.ts).
 */
export async function togglePostUpvote(
  userId: string,
  postId: string,
  executor: Executor = db,
  as?: string | null,
): Promise<{ ok: true; on: boolean; count: number; voterProfileId: string | null; withdrawn: string[] } | { ok: false }> {
  const [post] = await executor.select({ id: clubPosts.id, profileId: clubPosts.profileId }).from(clubPosts).where(and(eq(clubPosts.id, postId), live)).limit(1);
  if (!post) return { ok: false };
  const voter = await voterFor(userId, as, executor);
  const removed = await executor
    .delete(clubPostUpvotes)
    .where(and(eq(clubPostUpvotes.postId, postId), votesOf(voter, clubPostUpvotes)))
    .returning({ userId: clubPostUpvotes.userId });
  // A team profile's withdrawal stays: the automatic round (team-gestures.ts) does not upvote again.
  if (removed.length > 0 && voter.profileId) await rememberTeamGesture(voter.profileId, { postId }, executor);
  if (removed.length === 0) {
    const inside = await sameAccount(voter, post.profileId, executor);
    await executor.insert(clubPostUpvotes).values({ postId, userId, voterProfileId: voter.profileId, sameAccount: inside }).onConflictDoNothing();
  }
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubPostUpvotes).where(eq(clubPostUpvotes.postId, postId));
  return { ok: true, on: removed.length === 0, count: Number(row?.n ?? 0), voterProfileId: voter.profileId, withdrawn: removed.map((vote) => vote.userId) };
}

/** Which of these posts the member upvoted as the profile they act as. */
export async function upvotedPosts(userId: string, postIds: string[], executor: Executor = db, as?: string | null): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const rows = await executor
    .select({ postId: clubPostUpvotes.postId })
    .from(clubPostUpvotes)
    .where(and(votesOf(await voterFor(userId, as, executor), clubPostUpvotes), inArray(clubPostUpvotes.postId, postIds)));
  return new Set(rows.map((row) => row.postId));
}

/** What an administrator reads of a post: its headline, when it has one, over its text. */
const wholeText = sql<string>`concat_ws(E'\n', ${clubPosts.title}, ${clubPosts.body})`;

export type PostReport = { reason: string | null; context: string | null; createdAt: Date };

/**
 * Reported posts, newest report first (Admin -> Growth Club), removed ones
 * included so they can be restored; each with its reports (club_reports:
 * the reason - a REPORT_REASONS key, or older free text - and the
 * reporter's additional context), newest first.
 */
export async function listReportedPosts(limit = 100, executor: Executor = db) {
  const posts = await executor
    .select({
      id: clubPosts.id,
      body: wholeText,
      linkUrl: clubPosts.linkUrl,
      reportCount: clubPosts.reportCount,
      reportedAt: clubPosts.reportedAt,
      removedAt: clubPosts.removedAt,
      removedBy: clubPosts.removedBy,
      createdAt: clubPosts.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(isNotNull(clubPosts.reportedAt), isNull(clubPosts.deletedAt)))
    .orderBy(desc(clubPosts.reportedAt))
    .limit(limit);
  if (posts.length === 0) return [];
  const reports = await executor
    .select({ targetId: clubReports.targetId, reason: clubReports.reason, context: clubReports.context, createdAt: clubReports.createdAt })
    .from(clubReports)
    .where(and(eq(clubReports.targetType, "post"), inArray(clubReports.targetId, posts.map((post) => post.id))))
    .orderBy(desc(clubReports.createdAt));
  const byPost = new Map<string, PostReport[]>();
  for (const { targetId, ...report } of reports) byPost.set(targetId, [...(byPost.get(targetId) ?? []), report]);
  return posts.map((post) => ({ ...post, reports: byPost.get(post.id) ?? [] }));
}

/** The newest live posts (Admin -> Growth Club, to remove one nobody reported). */
export async function listRecentPostsAdmin(limit = 50, executor: Executor = db) {
  return executor
    .select({
      id: clubPosts.id,
      body: wholeText,
      createdAt: clubPosts.createdAt,
      removedAt: clubPosts.removedAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(isNull(clubPosts.deletedAt))
    .orderBy(desc(clubPosts.createdAt))
    .limit(limit);
}
