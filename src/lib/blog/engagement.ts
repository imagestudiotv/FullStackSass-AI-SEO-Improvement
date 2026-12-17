import "server-only";

import { and, count, desc, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";

import { blogLocale, blogPath } from "@/lib/blog/locale";
import { db, isDatabaseConfigured } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import { blogCategories, blogCommentUpvotes, blogComments, blogPosts, blogPostUpvotes, blogPostViews, blogProfiles, clubProfiles } from "@/lib/db/schema";
import { clubProfilePath, profileHref } from "@/lib/blog/profile-fields";
import { notify } from "@/lib/club/notifications";
import { canActAs, ownedProfiles, sameAccount } from "@/lib/club/ownership";
import { handlesForBlogProfiles, handlesForUsers } from "@/lib/club/profiles";
import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { discoverPath } from "@/lib/discover/paths";
import { commentBadge, type CommentBadge } from "@/lib/i18n/blog-page-blocks";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * Customer stories, comments and upvotes on RepGet's blog (client,
 * 2026-11-11).
 *
 * - Customer stories are PUBLISHED posts in the "Customer stories" category
 *   (address customer-stories; migration 0090 creates it). Each can name the
 *   business it is about (blog_posts.business_*, set in the editor). The
 *   Customer stories cards (lib/success-stories/stories.ts: homepage,
 *   /discover, /success-stories) list them in the visitor's language, and
 *   Earn Credits' "Discover businesses" lists them too.
 * - Any signed-in user can upvote a published post or a shown comment: one
 *   per user and item (unique indexes), toggled on and off.
 * - Any signed-in user can comment, or reply to a comment (one level:
 *   a reply to a reply goes under the same comment; 18 Dec 2026): plain text,
 *   1-750 characters, live at once, a few per user per window (COMMENT_RATE,
 *   replies and every name they write under together). Under their own name
 *   or as one of their visible Network profiles (club_profile_id; checked
 *   here, whatever the browser asks for). An administrator can
 *   remove and restore one (lib/admin/blog-comments.ts); its author can
 *   delete their own. Either hides it everywhere and it stops counting.
 *
 * ONE DISCUSSION IN EVERY LANGUAGE (client, 2026-11-13: "Upvote and
 * comments on blogs and companies should reflect on all languages, without
 * inserting for each language separately"). An article and its
 * translations share one discussion (blog_posts.discussion_id: the
 * original's id, set by the database when a post is made). Upvotes and
 * comments are stored under it, with the version they were given on:
 * - one upvote per member and discussion (the unique index decides, so an
 *   upvote on the Italian version and one on the English at the same moment
 *   are one upvote), the same count on every version;
 * - every version lists all the discussion's comments, each as its author
 *   wrote it (never translated); removing, restoring or deleting one, or
 *   upvoting it, is the one row, so every version agrees;
 * - the customer directory's counts and Earn Credits' progress count
 *   discussions, so two versions of a story are one story.
 * Each version keeps its own text, address, canonical and hreflang.
 *
 * RepGet's BLOG PROFILES (blog_profiles, lib/blog/team-profiles.ts): an
 * upvote or comment given as a profile is a row with its owner's user_id
 * AND the profile's profile_id. They count in every public total and show
 * the profile's name, picture and label. Everything about a member's OWN
 * activity - "have I upvoted", the toggles, deleting their comment, the
 * comment rate limit, Earn Credits' progress - reads only rows WHERE
 * profile_id IS NULL (`ownRow` below), so the profiles' owner acts as
 * themself without touching the profiles' rows, and a profile's activity
 * never earns credits.
 *
 * Server-only: user ids come from the caller's session, checked in the
 * actions (lib/blog/engagement-actions.ts) - nothing here trusts a browser.
 * Only the engagement job (lib/blog/team-engagement.ts) passes a profile id.
 */

/** The category's permanent address. */
export const CUSTOMER_STORIES_SLUG = "customer-stories";
/** Its English name, as migration 0090 creates it. */
const CUSTOMER_STORIES_NAME = "Customer stories";

export const COMMENT_MAX = 750;
/** At most `max` comments per user in each window (deleted and removed ones included). */
export const COMMENT_RATE = [
  { windowMs: 10 * 60 * 1000, max: 5 },
  { windowMs: 24 * 60 * 60 * 1000, max: 30 },
] as const;
/** The comments a post's page lists, newest first. */
export const COMMENTS_SHOWN = 200;

export type DiscoverBusiness = {
  postId: string;
  slug: string;
  locale: string;
  title: string;
  /** The business's name; the post's author when none is given. */
  name: string;
  category: string | null;
  /** One short line; the post's description when none is given. */
  tagline: string;
  websiteUrl: string | null;
  /** The post's featured image. */
  imageUrl: string | null;
  logoUrl: string | null;
  /** The post's public path. */
  href: string;
};

/** A post's description and date, for the customer story cards (DiscoverBusiness has the tagline instead). */
export type CustomerStory = DiscoverBusiness & { description: string; publishedAt: string | null };

/** Something the caller asked for does not exist (or is not public). */
export class BlogEngagementNotFound extends Error {
  constructor() {
    super("not_found");
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

const published = eq(blogPosts.status, "published");

type ActorColumns = { userId: AnyPgColumn; profileId: AnyPgColumn };

/** A member's own row (not one given as a blog profile). */
function ownRow(table: ActorColumns, userId: string) {
  return and(eq(table.userId, userId), isNull(table.profileId));
}

/** The rows of whoever acts: the member themself, or (profileId given) one of the blog profiles. */
function actorRow(table: ActorColumns, userId: string, profileId: string | null) {
  return profileId ? and(eq(table.userId, userId), eq(table.profileId, profileId)) : ownRow(table, userId);
}

/** True for Postgres's "relation/column does not exist", however the driver wraps it. */
function isMissingSchema(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === "42P01" || code === "42703";
}

/** The Customer stories category (by its address, or its English name if it was made by hand), or null. */
export async function customerStoriesCategory(): Promise<{ name: string; slug: string } | null> {
  const [row] = await db
    .select({ name: blogCategories.name, slug: blogCategories.slug })
    .from(blogCategories)
    .where(or(eq(blogCategories.slug, CUSTOMER_STORIES_SLUG), sql`lower(${blogCategories.name}) = ${CUSTOMER_STORIES_NAME.toLowerCase()}`))
    .orderBy(sql`(${blogCategories.slug} = ${CUSTOMER_STORIES_SLUG}) desc`)
    .limit(1);
  return row ?? null;
}

async function storiesIn(category: string, locale: Locale, limit: number) {
  return db
    .select({
      id: blogPosts.id,
      slug: blogPosts.slug,
      locale: blogPosts.locale,
      title: blogPosts.title,
      description: blogPosts.description,
      author: blogPosts.author,
      featuredImageUrl: blogPosts.featuredImageUrl,
      businessLogoUrl: blogPosts.businessLogoUrl,
      businessName: blogPosts.businessName,
      businessCategory: blogPosts.businessCategory,
      businessWebsiteUrl: blogPosts.businessWebsiteUrl,
      businessTagline: blogPosts.businessTagline,
      publishedAt: blogPosts.publishedAt,
    })
    .from(blogPosts)
    .where(and(published, eq(blogPosts.category, category), eq(blogPosts.locale, locale)))
    .orderBy(desc(blogPosts.publishedAt), desc(blogPosts.id))
    .limit(limit);
}

/**
 * The published customer stories in a language, newest first; the English
 * ones when that language has none (as a language's blog shows the English
 * posts while it has none of its own). Empty when there are none, or no
 * database (a build without one: the homepage hides the section).
 */
export async function listCustomerStories(locale: Locale, limit = 3): Promise<CustomerStory[]> {
  if (!isDatabaseConfigured()) return [];
  const take = Math.max(1, Math.min(100, Math.floor(limit)));
  try {
    const category = await customerStoriesCategory();
    if (!category) return [];
    let rows = await storiesIn(category.name, locale, take);
    if (rows.length === 0 && locale !== DEFAULT_LOCALE) rows = await storiesIn(category.name, DEFAULT_LOCALE, take);
    return rows.map((row) => {
      const rowLocale = blogLocale(row.locale);
      return {
        postId: row.id,
        slug: row.slug,
        locale: rowLocale,
        title: row.title,
        description: row.description,
        name: row.businessName?.trim() || row.author,
        category: row.businessCategory?.trim() || null,
        tagline: row.businessTagline?.trim() || row.description,
        websiteUrl: row.businessWebsiteUrl || null,
        imageUrl: row.featuredImageUrl || null,
        logoUrl: row.businessLogoUrl || null,
        href: blogPath(rowLocale, row.slug),
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      };
    });
  } catch (error) {
    // Code deployed before migration 0090: no stories rather than a failed build.
    if (!isMissingSchema(error)) throw error;
    console.warn("[blog/engagement] the customer stories columns do not exist yet (migration 0090): showing none");
    return [];
  }
}

/* ------------------------------------------------------------------------- */
/* Upvotes                                                                    */
/* ------------------------------------------------------------------------- */

/** A published post's discussion (see the top), or null when the post is not published or does not exist. */
async function publishedDiscussion(postId: string): Promise<string | null> {
  if (!isUuid(postId)) return null;
  const [row] = await db
    .select({ discussionId: blogPosts.discussionId })
    .from(blogPosts)
    .where(and(eq(blogPosts.id, postId), published))
    .limit(1);
  return row?.discussionId ?? null;
}

/** Each post's discussion (any status); posts that do not exist are left out. */
export async function discussionsOf(postIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(postIds.filter(isUuid))];
  if (ids.length === 0) return new Map();
  const rows = await db.select({ id: blogPosts.id, discussionId: blogPosts.discussionId }).from(blogPosts).where(inArray(blogPosts.id, ids));
  return new Map(rows.map((row) => [row.id, row.discussionId]));
}

/**
 * Every public address showing a discussion's upvotes and comments: each
 * published version's post, and its customer-directory profile when it has
 * one - so a change made on one language's page refreshes them all.
 */
export async function discussionPaths(discussionId: string): Promise<string[]> {
  if (!isUuid(discussionId)) return [];
  const rows = await db
    .select({ slug: blogPosts.slug, locale: blogPosts.locale, businessSlug: blogPosts.businessSlug })
    .from(blogPosts)
    .where(and(eq(blogPosts.discussionId, discussionId), published));
  const paths = new Set<string>();
  for (const row of rows) {
    const locale = blogLocale(row.locale);
    paths.add(blogPath(locale, row.slug));
    if (row.businessSlug) paths.add(discoverPath(locale, row.businessSlug));
  }
  return [...paths];
}

async function discussionUpvoteCount(discussionId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(blogPostUpvotes).where(eq(blogPostUpvotes.discussionId, discussionId));
  return row?.n ?? 0;
}

/**
 * Turns the user's upvote on a published post's discussion on or off: one
 * per user for the article and all its translations, whichever version it
 * is given on. Idempotent: on twice is one upvote (the unique index decides,
 * so two presses at once - on one version or two - cannot make two). Throws
 * BlogEngagementNotFound for a post that is not published.
 *
 * `profileId` (the engagement job only): the upvote is that blog profile's,
 * given as its owner `userId` - one per profile and discussion. Without it
 * the member's own, which never touches a profile's.
 */
export async function setPostUpvote(userId: string, postId: string, on: boolean, profileId: string | null = null): Promise<{ upvoted: boolean; count: number }> {
  const discussionId = await publishedDiscussion(postId);
  if (!discussionId) throw new BlogEngagementNotFound();
  if (on) {
    // No conflict target: the partial unique index that applies (member's own, or profile's) decides.
    await db.insert(blogPostUpvotes).values({ postId, discussionId, userId, profileId }).onConflictDoNothing();
  } else {
    await db.delete(blogPostUpvotes).where(and(eq(blogPostUpvotes.discussionId, discussionId), actorRow(blogPostUpvotes, userId, profileId)));
  }
  return { upvoted: on, count: await discussionUpvoteCount(discussionId) };
}

/** A comment that is shown: neither removed nor deleted. */
const shownComment = and(isNull(blogComments.removedAt), isNull(blogComments.deletedAt));

/** The comment's discussion has a published version: a post's comments are public while any of its versions is. */
const discussionLive = and(eq(blogPosts.discussionId, blogComments.discussionId), published);

/** Turns the user's (or, with `profileId`, a blog profile's) upvote on a shown comment on or off, like a post's. */
export async function setCommentUpvote(userId: string, commentId: string, on: boolean, profileId: string | null = null): Promise<{ upvoted: boolean; count: number }> {
  if (!isUuid(commentId)) throw new BlogEngagementNotFound();
  const [comment] = await db
    .select({ id: blogComments.id })
    .from(blogComments)
    .innerJoin(blogPosts, discussionLive)
    .where(and(eq(blogComments.id, commentId), shownComment))
    .limit(1);
  if (!comment) throw new BlogEngagementNotFound();
  if (on) {
    await db.insert(blogCommentUpvotes).values({ commentId, userId, profileId }).onConflictDoNothing();
  } else {
    await db.delete(blogCommentUpvotes).where(and(eq(blogCommentUpvotes.commentId, commentId), actorRow(blogCommentUpvotes, userId, profileId)));
  }
  const [row] = await db.select({ n: count() }).from(blogCommentUpvotes).where(eq(blogCommentUpvotes.commentId, commentId));
  return { upvoted: on, count: row?.n ?? 0 };
}

/* ------------------------------------------------------------------------- */
/* Comments                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * A comment as stored: plain text, trimmed, control characters (other than
 * line breaks) dropped, runs of blank lines made one. Its length is counted
 * in characters (code points), as the database's check counts it.
 */
export function cleanCommentBody(raw: unknown): string {
  let text = "";
  for (const char of String(raw ?? "").replace(/\r\n?/g, "\n")) {
    const code = char.codePointAt(0) ?? 0;
    if (char === "\n") text += char;
    else if (char === "\t") text += " ";
    else if (code >= 0x20 && code !== 0x7f && !(code >= 0x80 && code < 0xa0)) text += char;
  }
  return text
    .split("\n")
    .map((line) => line.replace(/\s+$/u, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function commentLength(body: string): number {
  return [...body].length;
}

export type AddCommentResult = { ok: true; commentId: string } | { ok: false; reason: "empty" | "too_long" | "rate_limited" | "not_found" | "profile" | "parent" };

/**
 * Adds a comment to a published post, live at once. Checked: 1-750
 * characters, and COMMENT_RATE per user - counted under a per-user lock, so
 * a burst of requests cannot slip past it. `parentId`: the shown comment of
 * the same discussion it answers ("parent" when there is none); the reply
 * is kept under that comment's own thread. `clubProfileId`: the Network
 * profile it is written as, refused ("profile") unless the user may act as
 * it and it is visible.
 */
export async function addComment(input: { userId: string; postId: string; body: string; parentId?: string | null; clubProfileId?: string | null }): Promise<AddCommentResult> {
  const body = cleanCommentBody(input.body);
  if (!body) return { ok: false, reason: "empty" };
  if (commentLength(body) > COMMENT_MAX) return { ok: false, reason: "too_long" };
  const discussionId = await publishedDiscussion(input.postId);
  if (!discussionId) return { ok: false, reason: "not_found" };

  let writer: { id: string; name: string } | null = null;
  if (input.clubProfileId) {
    const id = input.clubProfileId;
    if (!isUuid(id) || !(await canActAs(input.userId, id))) return { ok: false, reason: "profile" };
    const [profile] = await db
      .select({ name: clubProfiles.businessName })
      .from(clubProfiles)
      .where(and(eq(clubProfiles.id, id), eq(clubProfiles.visibility, "visible")))
      .limit(1);
    if (!profile) return { ok: false, reason: "profile" };
    writer = { id, name: profile.name };
  }
  let answered: { id: string; parentId: string | null } | null = null;
  if (input.parentId) {
    if (!isUuid(input.parentId)) return { ok: false, reason: "parent" };
    const [row] = await db
      .select({ id: blogComments.id, parentId: blogComments.parentId })
      .from(blogComments)
      .where(and(eq(blogComments.id, input.parentId), eq(blogComments.discussionId, discussionId), shownComment))
      .limit(1);
    if (!row) return { ok: false, reason: "parent" };
    answered = row;
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`blog_comment:${input.userId}`}))`);
    const now = Date.now();
    for (const rule of COMMENT_RATE) {
      const [row] = await tx
        .select({ n: count() })
        .from(blogComments)
        // The member's own comments only: their blog profiles' do not use up their allowance.
        .where(and(ownRow(blogComments, input.userId), gte(blogComments.createdAt, new Date(now - rule.windowMs))));
      if ((row?.n ?? 0) >= rule.max) return { ok: false as const, reason: "rate_limited" as const };
    }
    const [created] = await tx
      .insert(blogComments)
      .values({
        postId: input.postId,
        discussionId,
        userId: input.userId,
        body,
        parentId: answered ? (answered.parentId ?? answered.id) : null,
        clubProfileId: writer?.id ?? null,
        clubProfileName: writer?.name ?? null,
      })
      .returning({ id: blogComments.id });
    return { ok: true as const, commentId: created.id };
  });
  if (result.ok && answered) await tellOfReply({ commentId: result.commentId, answeredId: answered.id, userId: input.userId, writer });
  return result;
}

/**
 * Tells the author of a comment that someone answered it: the Network's own
 * "replied to your comment" (lib/club/notifications.ts), on the profile the
 * comment was written as, else the author's first one; nobody without a
 * Network profile, and nothing inside one account. Never fails the reply.
 */
async function tellOfReply(input: { commentId: string; answeredId: string; userId: string; writer: { id: string; name: string } | null }): Promise<void> {
  try {
    const [answered] = await db
      .select({ userId: blogComments.userId, profileId: blogComments.profileId, clubProfileId: blogComments.clubProfileId, slug: blogPosts.slug, locale: blogPosts.locale, status: blogPosts.status })
      .from(blogComments)
      .innerJoin(blogPosts, eq(blogPosts.id, blogComments.postId))
      .where(eq(blogComments.id, input.answeredId))
      .limit(1);
    if (!answered || answered.userId === input.userId || answered.status !== "published") return;
    let to = answered.clubProfileId;
    if (!to && answered.profileId) {
      const [team] = await db.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.blogProfileId, answered.profileId)).limit(1);
      to = team?.id ?? null;
    } else if (!to) to = (await ownedProfiles(answered.userId))[0]?.id ?? null;
    if (!to || (await sameAccount({ userId: input.userId, profileId: input.writer?.id }, to))) return;
    let name = input.writer?.name ?? null;
    if (!name) {
      const [person] = await db.select({ name: user.name }).from(user).where(eq(user.id, input.userId)).limit(1);
      name = displayName(person?.name ?? null);
    }
    await notify({
      profileId: to,
      kind: "reply",
      actorProfileId: input.writer?.id ?? null,
      data: { name, path: `${blogPath(blogLocale(answered.locale), answered.slug)}#comments` },
      dedupeKey: `blog_reply:${input.commentId}`,
    });
  } catch (error) {
    console.error("[blog/engagement] the reply's notification was not recorded", error);
  }
}

/**
 * Deletes the user's own comment (hidden for good; it still counts towards the rate limit). False when it is not theirs or already gone.
 * A comment written as one of their blog profiles is not theirs here: an administrator removes it (Admin -> Blog -> Comments).
 */
export async function deleteOwnComment(userId: string, commentId: string): Promise<boolean> {
  if (!isUuid(commentId)) return false;
  const rows = await db
    .update(blogComments)
    .set({ deletedAt: new Date() })
    .where(and(eq(blogComments.id, commentId), ownRow(blogComments, userId), isNull(blogComments.deletedAt)))
    .returning({ id: blogComments.id });
  return rows.length > 0;
}

/** A shown comment, as the post's page lists it. */
export type PublicComment = {
  id: string;
  authorName: string;
  /** ISO timestamp. */
  createdAt: string;
  body: string;
  /** The comment it answers (one level); left out or null for a comment of its own. */
  parentId?: string | null;
  /** Removed or deleted, listed only because its replies are still shown: no text, name or actions. */
  gone?: boolean;
  upvotes: number;
  /** The viewer's own state; false when signed out. */
  upvoted: boolean;
  own: boolean;
  /** Written as one of RepGet's blog profiles (lib/blog/team-profiles.ts): its label (the role's, or the founder's). */
  badge?: CommentBadge;
  /** Written as one of RepGet's blog profiles or as a Network profile: its round picture and where its name leads (authorName is its name). */
  profile?: ProfileByline;
};

/** A blog profile's byline on its comments. */
export type ProfileByline = {
  pictureUrl: string | null;
  /** profileHref (lib/blog/profile-fields.ts); null shows the name without a link. */
  href: string | null;
  /** The link leaves this site: opened in a new tab, like the blog's other outbound links. */
  external: boolean;
};

export type PostEngagement = {
  postId: string;
  upvotes: number;
  upvoted: boolean;
  comments: PublicComment[];
  /** Whether the viewer is signed in. */
  signedIn: boolean;
  /** Signed in: the names the viewer may comment under ("Commenting as"). */
  writers?: BlogWriters;
};

/** The account's own name (may be empty) and its visible Network profiles. */
export type BlogWriters = { account: string; profiles: { id: string; name: string; pictureUrl: string | null }[] };

async function writersOf(userId: string): Promise<BlogWriters> {
  const [[person], profiles] = await Promise.all([
    db.select({ name: user.name }).from(user).where(eq(user.id, userId)).limit(1),
    // Before the Network's tables, or on any failure: the account's own name alone.
    ownedProfiles(userId).catch(() => []),
  ]);
  return {
    account: displayName(person?.name ?? null),
    profiles: profiles.filter((profile) => profile.visibility === "visible").map((profile) => ({ id: profile.id, name: profile.businessName, pictureUrl: profile.logoUrl })),
  };
}

/** A commenter's display name: the account's name, or a neutral fallback for one without. */
function displayName(name: string | null): string {
  const clean = (name ?? "").trim().replace(/\s+/g, " ");
  return clean.slice(0, 80);
}

/** The blog profile behind the Network profile a comment was written as (RepGet's own businesses keep their label). */
const clubTeam = alias(blogProfiles, "club_team");

/** A discussion's comments with their authors: the shown ones, newest first, or the ones named. */
async function commentRows(where: { discussionId: string; ids?: string[] }) {
  const commentUpvotes = db
    .select({ commentId: blogCommentUpvotes.commentId, n: count().as("n") })
    .from(blogCommentUpvotes)
    .groupBy(blogCommentUpvotes.commentId)
    .as("comment_upvotes");
  const read = (since0128: boolean) => {
    const query = db
      .select({
        id: blogComments.id,
        userId: blogComments.userId,
        profileId: blogComments.profileId,
        parentId: since0128 ? blogComments.parentId : sql<string | null>`null`,
        clubProfileId: since0128 ? blogComments.clubProfileId : sql<string | null>`null`,
        clubProfileName: since0128 ? blogComments.clubProfileName : sql<string | null>`null`,
        clubName: since0128 ? clubProfiles.businessName : sql<string | null>`null`,
        clubHandle: since0128 ? clubProfiles.handle : sql<string | null>`null`,
        clubPicture: since0128 ? clubProfiles.logoUrl : sql<string | null>`null`,
        clubRole: since0128 ? sql<string | null>`${clubTeam.role}` : sql<string | null>`null`,
        clubFounder: since0128 ? sql<boolean | null>`${clubTeam.founder}` : sql<boolean | null>`null`,
        body: blogComments.body,
        createdAt: blogComments.createdAt,
        gone: sql<boolean>`(${blogComments.removedAt} is not null or ${blogComments.deletedAt} is not null)`,
        name: user.name,
        profileName: blogProfiles.name,
        profileSlug: blogProfiles.slug,
        profileRole: blogProfiles.role,
        profileFounder: blogProfiles.founder,
        profilePicture: blogProfiles.pictureUrl,
        profileLink: blogProfiles.linkUrl,
        upvotes: sql<number>`coalesce(${commentUpvotes.n}, 0)::int`,
      })
      .from(blogComments)
      .innerJoin(user, eq(user.id, blogComments.userId))
      .leftJoin(blogProfiles, eq(blogProfiles.id, blogComments.profileId))
      .leftJoin(commentUpvotes, eq(commentUpvotes.commentId, blogComments.id))
      .$dynamic();
    if (since0128) {
      // Only a visible profile lends its name, picture and link; the name it had when it wrote stays otherwise.
      query.leftJoin(clubProfiles, and(eq(clubProfiles.id, blogComments.clubProfileId), eq(clubProfiles.visibility, "visible"))).leftJoin(clubTeam, eq(clubTeam.id, clubProfiles.blogProfileId));
    }
    return query
      .where(and(eq(blogComments.discussionId, where.discussionId), where.ids ? inArray(blogComments.id, where.ids) : shownComment))
      .orderBy(desc(blogComments.createdAt), desc(blogComments.id))
      .limit(COMMENTS_SHOWN);
  };
  try {
    return await read(true);
  } catch (error) {
    // Code deployed before migration 0128: the comments as they were, without replies.
    if (!isMissingSchema(error)) throw error;
    return read(false);
  }
}

/**
 * A published post's upvotes and shown comments (newest first, replies
 * among them with their parentId) - its discussion's, so the same on every
 * language version - with the viewer's own state when `viewerId` is given.
 * A removed or deleted comment whose replies are shown is listed as `gone`,
 * so the thread keeps its place. Throws BlogEngagementNotFound for a post
 * that is not published.
 */
export async function postEngagement(postId: string, viewerId: string | null): Promise<PostEngagement> {
  const discussionId = await publishedDiscussion(postId);
  if (!discussionId) throw new BlogEngagementNotFound();
  const [upvotes, mine, shown, writers] = await Promise.all([
    discussionUpvoteCount(discussionId),
    viewerId
      ? db
          .select({ id: blogPostUpvotes.id })
          .from(blogPostUpvotes)
          .where(and(eq(blogPostUpvotes.discussionId, discussionId), ownRow(blogPostUpvotes, viewerId)))
          .limit(1)
      : Promise.resolve([]),
    commentRows({ discussionId }),
    viewerId ? writersOf(viewerId) : Promise.resolve(undefined),
  ]);
  const ids = shown.map((row) => row.id);
  // The comments the shown replies answer, when they are not among the shown ones: removed, deleted, or older than the list.
  const missing = [...new Set(shown.map((row) => row.parentId).filter((id): id is string => id !== null && !ids.includes(id)))];
  const rows = missing.length ? [...shown, ...(await commentRows({ discussionId, ids: missing }))].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()) : shown;
  ids.push(...missing);
  const upvotedComments = new Set(
    viewerId && ids.length > 0
      ? (
          await db
            .select({ commentId: blogCommentUpvotes.commentId })
            .from(blogCommentUpvotes)
            .where(and(ownRow(blogCommentUpvotes, viewerId), inArray(blogCommentUpvotes.commentId, ids)))
        ).map((row) => row.commentId)
      : [],
  );
  const siteHosts = rows.some((row) => row.profileLink) ? blogSiteHosts() : new Set<string>();
  /*
    Names open the author's Network profile, /@<handle> (Daniel, 2026-12-04):
    RepGet's own profiles by their blog profile, members by their workspace's
    first visible profile. Before migration 0110, or on any failure, the
    names keep their old links (a profile's website) or none.
  */
  const [teamHandles, memberHandles] = await Promise.all([
    handlesForBlogProfiles([...new Set(rows.map((row) => row.profileId).filter((id): id is string => Boolean(id)))]).catch(() => new Map<string, string>()),
    handlesForUsers([...new Set(rows.filter((row) => row.profileId === null).map((row) => row.userId))]).catch(() => new Map<string, string>()),
  ]);
  return {
    postId,
    upvotes,
    upvoted: mine.length > 0,
    signedIn: viewerId !== null,
    ...(writers ? { writers } : {}),
    comments: rows.map((row): PublicComment => {
      const at = { id: row.id, createdAt: row.createdAt.toISOString(), parentId: row.parentId };
      if (row.gone) return { ...at, authorName: "", body: "", upvotes: 0, upvoted: false, own: false, gone: true };
      // As one of the member's Network profiles: its name, picture and page, never the account's own name.
      const asClub = row.clubProfileId !== null || row.clubProfileName !== null;
      const asProfile = row.profileId !== null && row.profileName !== null;
      return {
        ...at,
        authorName: displayName(asProfile ? row.profileName : asClub ? (row.clubName ?? row.clubProfileName) : row.name),
        body: row.body,
        upvotes: Number(row.upvotes),
        upvoted: upvotedComments.has(row.id),
        // A comment written as a profile is never "own": its owner cannot delete it from the page.
        own: viewerId !== null && row.userId === viewerId && row.profileId === null,
        ...(asProfile
          ? {
              badge: commentBadge({ role: row.profileRole, founder: row.profileFounder }),
              profile: profileByline(
                { slug: row.profileSlug ?? "", linkUrl: row.profileLink, pictureUrl: row.profilePicture, clubHandle: teamHandles.get(row.profileId!) ?? null },
                siteHosts,
              ),
            }
          : asClub
            ? row.clubHandle
              ? {
                  ...(row.clubRole ? { badge: commentBadge({ role: row.clubRole, founder: row.clubFounder }) } : {}),
                  profile: { pictureUrl: row.clubPicture || null, href: clubProfilePath(row.clubHandle), external: false },
                }
              : {}
            : memberHandles.has(row.userId)
              ? { profile: { pictureUrl: null, href: clubProfilePath(memberHandles.get(row.userId)!), external: false } }
              : {}),
      };
    }),
  };
}

/** A blog profile's picture and link as its comments show them. */
function profileByline(profile: { slug: string; linkUrl: string | null; pictureUrl: string | null; clubHandle?: string | null }, siteHosts: Set<string>): ProfileByline {
  const href = profileHref(profile);
  let external = false;
  if (href && /^https?:\/\//i.test(href)) {
    try {
      external = !siteHosts.has(new URL(href).hostname.toLowerCase());
    } catch {
      external = true;
    }
  }
  return { pictureUrl: profile.pictureUrl || null, href, external };
}

/**
 * The user's upvote and comment on each of the posts (any status; a post
 * with neither is listed as false/false) - on its discussion, so an upvote
 * given on the Italian version marks the English one too. `commented` is a
 * shown comment.
 */
export async function viewerEngagement(userId: string, postIds: string[]): Promise<Record<string, { upvoted: boolean; commented: boolean }>> {
  const result: Record<string, { upvoted: boolean; commented: boolean }> = {};
  for (const id of postIds) result[id] = { upvoted: false, commented: false };
  const discussions = await discussionsOf(postIds);
  const ids = [...new Set(discussions.values())];
  if (ids.length === 0) return result;
  const [upvoted, commented] = await Promise.all([
    db
      .select({ discussionId: blogPostUpvotes.discussionId })
      .from(blogPostUpvotes)
      .where(and(ownRow(blogPostUpvotes, userId), inArray(blogPostUpvotes.discussionId, ids))),
    db
      .selectDistinct({ discussionId: blogComments.discussionId })
      .from(blogComments)
      .where(and(ownRow(blogComments, userId), inArray(blogComments.discussionId, ids), shownComment)),
  ]);
  const up = new Set(upvoted.map((row) => row.discussionId));
  const said = new Set(commented.map((row) => row.discussionId));
  for (const [postId, discussionId] of discussions) {
    result[postId] = { upvoted: up.has(discussionId), commented: said.has(discussionId) };
  }
  return result;
}

/**
 * How many distinct customer stories the user has upvoted, and has a shown
 * comment on: Earn Credits' "Discover businesses". A story is a discussion
 * with a published version in the Customer stories category, so a story's
 * versions in two languages count once - an upvote or comment cannot earn
 * twice by being given on another language's page. The member's own only:
 * what their blog profiles do never earns credits.
 */
export async function discoverProgress(userId: string): Promise<{ upvotes: number; comments: number }> {
  const category = await customerStoriesCategory();
  if (!category) return { upvotes: 0, comments: 0 };
  const liveStory = (discussion: typeof blogPostUpvotes.discussionId | typeof blogComments.discussionId) =>
    sql`exists (select 1 from ${blogPosts} where ${blogPosts.discussionId} = ${discussion} and ${blogPosts.status} = 'published' and ${blogPosts.category} = ${category.name})`;
  const [[upvotes], [comments]] = await Promise.all([
    db
      .select({ n: sql<number>`count(distinct ${blogPostUpvotes.discussionId})::int` })
      .from(blogPostUpvotes)
      .where(and(ownRow(blogPostUpvotes, userId), liveStory(blogPostUpvotes.discussionId))),
    db
      .select({ n: sql<number>`count(distinct ${blogComments.discussionId})::int` })
      .from(blogComments)
      .where(and(ownRow(blogComments, userId), shownComment, liveStory(blogComments.discussionId))),
  ]);
  return { upvotes: upvotes?.n ?? 0, comments: comments?.n ?? 0 };
}

/**
 * Before a post is deleted (Admin -> Blog, lib/admin/blog.ts): the upvotes
 * and comments given on it belong to its discussion, so when another
 * version of it remains they move to that version (published first) and
 * stay shown there and on every other version; its views are added to that
 * version's. With no other version they go with the post, as before.
 * Returns what moved, for the audit log. Run inside the deleting transaction.
 */
export async function keepDiscussionOnDelete(
  tx: Pick<typeof db, "select" | "update" | "execute">,
  post: { id: string; discussionId: string },
): Promise<{ to: string; upvotes: number; comments: number } | null> {
  const [heir] = await tx
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(and(eq(blogPosts.discussionId, post.discussionId), ne(blogPosts.id, post.id)))
    .orderBy(sql`(${blogPosts.status} = 'published') desc`, blogPosts.createdAt, blogPosts.id)
    .limit(1);
  if (!heir) return null;
  const upvotes = await tx.update(blogPostUpvotes).set({ postId: heir.id }).where(eq(blogPostUpvotes.postId, post.id)).returning({ id: blogPostUpvotes.id });
  const comments = await tx.update(blogComments).set({ postId: heir.id }).where(eq(blogComments.postId, post.id)).returning({ id: blogComments.id });
  await tx.execute(sql`
    insert into ${blogPostViews} (post_id, day, views)
    select ${heir.id}::uuid, day, views from ${blogPostViews} where post_id = ${post.id}::uuid
    on conflict (post_id, day) do update set views = ${blogPostViews}.views + excluded.views`);
  return { to: heir.id, upvotes: upvotes.length, comments: comments.length };
}
