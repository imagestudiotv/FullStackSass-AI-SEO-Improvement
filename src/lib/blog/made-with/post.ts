import "server-only";

import { and, desc, eq, inArray, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import sharp from "sharp";

import { recordAdminAction } from "@/lib/admin/audit";
import { checkReleasable, liveOnSiteSql, releaseCheckFor, reviewHash, sendableRevision, twoStepArticles, type ReviewFields } from "@/lib/articles/review";
import { recordArticlePublication } from "@/lib/backlinks/placements";
import { autopilotAuthor } from "@/lib/blog/authors";
import { linksForCategory } from "@/lib/blog/autopilot/links";
import { BLOG_IMAGE_ALT_MAX, isBlogImageUrl } from "@/lib/blog/image-files";
import { blogPath, categoryPath } from "@/lib/blog/locale";
import { blogSiteHosts, cleanBlogPost, isUniqueViolation, type CleanBlogPost } from "@/lib/blog/post-fields";
import { scheduleTeamEngagement } from "@/lib/blog/team-engagement";
import { db } from "@/lib/db";
import { articles, blogAutopilot, blogCategories, blogOwnArticles, blogPosts, publicationDispatches, publishLogs, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { ALLOWED_IMAGE_TYPES, isImageStorageConfigured, MAX_IMAGE_BYTES, readStoredFile, storeArticleImage, storedImagePath, storedImagePrefix } from "@/lib/images/storage";
import { notifyIndexNow } from "@/lib/indexnow";
import { markFirstArticleSentAndContinue } from "@/lib/publishing/policy";
import { siteUrl } from "@/lib/site-url";

import { MADE_WITH_SLUG } from "./category";
import { articleAsPost, bodyPictures, postDescription, postLocale, withPictures } from "./convert";
import { ownWebsite } from "./own-website";

/**
 * Posting an article RepGet wrote for its OWN website to its blog, in the
 * category "Made with RepGet" (client, 17 Dec 2026).
 *
 * NOTHING POSTS BY ITSELF. postOwnArticle is called by one thing: the
 * administrator's "Approve and post" (lib/admin/blog-made-with.ts). It is kept
 * apart from the button so that, should the client ask for automatic posting,
 * a job can call it without anything else changing.
 *
 * What posting does, once per article however often it is pressed:
 *  - the article becomes a normal published blog post (convert.ts), its
 *    pictures copied to the blog's own folder. From then on the post is edited
 *    in Admin -> Blog and nothing here writes to it again;
 *  - the article is published with the post's address, exactly as after a
 *    delivery to a customer's CMS: its status, its first-live date, a sent
 *    delivery with the text's hash, its log - so counting, the indexing job
 *    and the Partner Network's link checks work as for any website.
 *
 * The team's review gate holds here as for every delivery: an article that
 * still waits for the review, or changed since it was approved, is refused.
 */

/** What an article of the own website needs to be posted, read once. */
const columns = {
  id: articles.id,
  websiteId: articles.websiteId,
  organizationId: websites.organizationId,
  websiteLanguage: websites.language,
  languageCode: articles.languageCode,
  title: articles.title,
  slug: articles.slug,
  metaDescription: articles.metaDescription,
  bodyHtml: articles.bodyHtml,
  imageUrl: articles.imageUrl,
  imageAlt: articles.imageAlt,
  targetKeyword: articles.targetKeyword,
  status: articles.status,
  publishedUrl: articles.publishedUrl,
  reviewStatus: articles.reviewStatus,
  reviewApprovedHash: articles.reviewApprovedHash,
  researchReviewRequired: articles.researchReviewRequired,
  researchApprovedHash: articles.researchApprovedHash,
  approvedRevision: articles.approvedRevision,
  live: liveOnSiteSql,
};

type ArticleRow = {
  id: string;
  websiteId: string;
  websiteLanguage: string | null;
  languageCode: string | null;
  targetKeyword: string | null;
  reviewStatus: string | null;
  reviewApprovedHash: string | null;
  researchReviewRequired: boolean;
  researchApprovedHash: string | null;
  approvedRevision: unknown;
} & ReviewFields;

/** An article whose text is written: not one still in the queue, being written, or failed. */
const WRITTEN_STATUSES = ["draft", "scheduled"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The text that may go out: the team's approved one under the two-step flow, else the article when nothing holds it. */
export function sendableText(article: ArticleRow, twoStep: boolean): { ok: true; text: ReviewFields } | { ok: false; reason: "pending_review" | "changed_since_approval" } {
  if (twoStep) {
    const sendable = sendableRevision(article);
    return sendable.ok ? { ok: true, text: sendable.revision } : { ok: false, reason: sendable.reason };
  }
  const check = releaseCheckFor(article);
  if (check.ok) return { ok: true, text: article };
  return { ok: false, reason: check.reason === "changed_since_approval" ? "changed_since_approval" : "pending_review" };
}

const HELD = {
  pending_review: "This article still waits for the team's review. Approve it there first, then post it here.",
  changed_since_approval: "This article changed after it was approved. Approve it again first, then post it here.",
} as const;

export class OwnArticleError extends Error {}

/** An article of RepGet's own website with its text, or null for any other article. */
export async function ownArticle(articleId: string) {
  if (!UUID.test(articleId)) return null;
  const site = await ownWebsite();
  if (!site) return null;
  const [row] = await db
    .select(columns)
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(and(eq(articles.id, articleId), eq(articles.websiteId, site.id), isNull(articles.translationOf)))
    .limit(1);
  return row ?? null;
}

/** The "Made with RepGet" category, by its address. */
export async function madeWithCategory(executor: Executor = db) {
  const [row] = await executor
    .select({ name: blogCategories.name, slug: blogCategories.slug, translations: blogCategories.translations })
    .from(blogCategories)
    .where(eq(blogCategories.slug, MADE_WITH_SLUG))
    .limit(1);
  return row ?? null;
}

/** The article as its blog post's fields, checked by the blog's own rules; the pictures still at their old addresses. */
export function postFields(
  article: Pick<ArticleRow, "languageCode" | "websiteLanguage" | "targetKeyword">,
  text: ReviewFields,
  context: { category: { name: string; slug: string }; author: string },
): { fields: CleanBlogPost; locale: Locale } {
  if (!text.bodyHtml?.trim()) throw new OwnArticleError("The article has no text yet");
  const converted = articleAsPost(text.bodyHtml);
  const linked = linksForCategory(converted.bodyHtml, context.category.slug, { siteOrigin: siteUrl(), siteHosts: blogSiteHosts() });
  const fields = cleanBlogPost(
    {
      title: text.title,
      slug: text.slug ?? "",
      description: postDescription(text.metaDescription, linked.html),
      seoTitle: "",
      primaryKeyword: article.targetKeyword ?? "",
      secondaryKeywords: [],
      breadcrumbLabel: "",
      category: context.category.name,
      author: context.author,
      shortAnswer: "",
      tldr: converted.tldr,
      bodyHtml: linked.html,
      faqs: [],
      sources: converted.sources.slice(0, 30),
    },
    true,
  );
  return { fields, locale: postLocale(article.languageCode, article.websiteLanguage) };
}

/** Who the post is signed by: the same author the blog's other new posts get (Admin -> Blog -> Autopilot). */
export async function postAuthor(): Promise<string> {
  const [row] = await db.select({ author: blogAutopilot.author }).from(blogAutopilot).limit(1);
  return autopilotAuthor(row?.author);
}

/** A copy of one of RepGet's stored pictures in the blog's folder; null when it is not ours or cannot be copied. */
async function copyPicture(url: string, locale: Locale, name: string): Promise<string | null> {
  if (isBlogImageUrl(url)) return url;
  const prefix = storedImagePrefix();
  if (!prefix || !url.startsWith(prefix) || !isImageStorageConfigured()) return null;
  try {
    const path = storedImagePath(url);
    const stored = path ? await readStoredFile(path, MAX_IMAGE_BYTES) : null;
    if (!stored?.data) return null;
    const { format } = await sharp(stored.data).metadata();
    const type = `image/${format}`;
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(type)) return null;
    const copy = await storeArticleImage("blog", `posts/${locale}`, stored.data, type, name);
    return isBlogImageUrl(copy) ? copy : null;
  } catch (error) {
    console.error("[blog/made-with] a picture could not be copied", error);
    return null;
  }
}

/** A free address: the article's, with "-2", "-3"... when the blog already uses it. */
async function freeSlug(tx: Executor, slug: string): Promise<string> {
  const rows = await tx
    .select({ slug: blogPosts.slug })
    .from(blogPosts)
    .where(or(eq(blogPosts.slug, slug), like(blogPosts.slug, `${slug.replace(/[\\%_]/g, "\\$&")}-%`)));
  const taken = new Set(rows.map((row) => row.slug));
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n += 1) if (!taken.has(`${slug}-${n}`)) return `${slug}-${n}`;
}

export type PostedOwnArticle = {
  postId: string;
  url: string;
  /** False when it had been posted before: nothing was changed. */
  posted: boolean;
  /** The article has a cover that could not be copied: the post shows the drawn one. */
  coverMissing: boolean;
};

/** The post this article became, when it was posted before. */
async function postedBefore(tx: Executor, articleId: string): Promise<PostedOwnArticle | null> {
  const [row] = await tx
    .select({ decision: blogOwnArticles.decision, postId: blogPosts.id, slug: blogPosts.slug, locale: blogPosts.locale })
    .from(blogOwnArticles)
    .leftJoin(blogPosts, eq(blogPosts.id, blogOwnArticles.postId))
    .where(eq(blogOwnArticles.articleId, articleId))
    .limit(1);
  if (row?.decision !== "posted") return null;
  if (!row.postId || !row.slug) throw new OwnArticleError("This article was posted before and its blog post has been deleted since");
  return { postId: row.postId, url: `${siteUrl()}${blogPath(row.locale as Locale, row.slug)}`, posted: false, coverMissing: false };
}

/**
 * Posts the article. Safe to press twice: the second press returns the post
 * the first one made. Throws OwnArticleError or BlogPostError with words for
 * the administrator.
 */
export async function postOwnArticle(articleId: string, actorEmail: string): Promise<PostedOwnArticle> {
  const article = await ownArticle(articleId);
  if (!article) throw new OwnArticleError("This is not an article of RepGet's own website");
  const before = await postedBefore(db, articleId);
  if (before) return before;
  if (article.live) throw new OwnArticleError("This article is already on the website");
  if (!WRITTEN_STATUSES.includes(article.status)) throw new OwnArticleError("This article is not finished yet");
  const twoStep = await twoStepArticles();
  const sendable = sendableText(article, twoStep);
  if (!sendable.ok) throw new OwnArticleError(HELD[sendable.reason]);
  const text = sendable.text;
  const hash = reviewHash(text);
  const category = await madeWithCategory();
  if (!category) throw new OwnArticleError(`The blog has no category with the address "${MADE_WITH_SLUG}". Add it in Admin -> Blog -> Categories first.`);

  const { fields, locale } = postFields(article, text, { category, author: await postAuthor() });

  // Pictures first and outside the transaction: copying takes seconds. A post that then fails leaves only unused copies in the library.
  const moved = new Map<string, string>();
  const coverCopy = text.imageUrl ? await copyPicture(text.imageUrl, locale, text.imageAlt || text.title) : null;
  if (text.imageUrl && coverCopy) moved.set(text.imageUrl, coverCopy);
  for (const [index, url] of bodyPictures(fields.bodyHtml).entries()) {
    if (moved.has(url)) continue;
    const copy = await copyPicture(url, locale, `${fields.slug}-picture-${index + 1}`);
    if (copy) moved.set(url, copy);
  }
  const bodyHtml = withPictures(fields.bodyHtml, moved);
  const coverMissing = Boolean(text.imageUrl) && !coverCopy;

  let result: PostedOwnArticle;
  try {
    result = await db.transaction(async (tx) => {
      // Two presses at once wait here; the second finds the first one's post.
      const [locked] = await tx
        .select(columns)
        .from(articles)
        .innerJoin(websites, eq(websites.id, articles.websiteId))
        .where(eq(articles.id, articleId))
        .for("update", { of: articles })
        .limit(1);
      if (!locked) throw new OwnArticleError("The article no longer exists");
      const already = await postedBefore(tx, articleId);
      if (already) return already;
      if (locked.live) throw new OwnArticleError("This article is already on the website");
      const still = sendableText(locked, twoStep);
      if (!still.ok || reviewHash(still.text) !== hash) throw new OwnArticleError("The article changed while it was being posted. Read it again, then post it.");
      const gate = await checkReleasable(articleId, tx);
      if (!gate.ok) throw new OwnArticleError(HELD.pending_review);

      const now = new Date();
      const slug = await freeSlug(tx, fields.slug);
      const url = `${siteUrl()}${blogPath(locale, slug)}`;
      const [post] = await tx
        .insert(blogPosts)
        .values({
          ...fields,
          slug,
          bodyHtml,
          featuredImageUrl: coverCopy,
          featuredImageAlt: coverCopy ? (text.imageAlt ?? "").trim().slice(0, BLOG_IMAGE_ALT_MAX) || null : null,
          locale,
          status: "published",
          publishedAt: now,
          createdBy: actorEmail,
          updatedBy: actorEmail,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: blogPosts.id });
      await tx
        .insert(blogOwnArticles)
        .values({ articleId, decision: "posted", postId: post.id, decidedBy: actorEmail, decidedAt: now })
        .onConflictDoUpdate({ target: blogOwnArticles.articleId, set: { decision: "posted", postId: post.id, decidedBy: actorEmail, decidedAt: now } });

      // The same records a delivery to a customer's website leaves (inngest/functions/publish-article.ts, "record-result").
      const [dispatch] = await tx
        .insert(publicationDispatches)
        .values({
          articleId,
          websiteId: locked.websiteId,
          channel: "direct",
          trigger: "manual",
          revisionHash: hash,
          requestedStatus: "publish",
          status: "sent",
          remoteId: post.id,
          remoteUrl: url,
          remoteStatus: "publish",
          claimedAt: now,
          completedAt: now,
        })
        .returning({ id: publicationDispatches.id });
      await tx.insert(publishLogs).values({ articleId, dispatchId: dispatch.id, status: "published", remoteId: post.id, remoteUrl: url, remoteStatus: "publish" });
      await tx
        .update(articles)
        .set({ status: "published", publishedUrl: url, firstLiveAt: sql`coalesce(${articles.firstLiveAt}, timezone('utc', now()))`, error: null, updatedAt: now })
        .where(eq(articles.id, articleId));
      await recordAdminAction(
        {
          actorEmail,
          action: "blog.own_article_posted",
          targetType: "article",
          targetId: articleId,
          organizationId: locked.organizationId,
          summary: `Posted "${fields.title}" to the blog (${category.name})`,
          detail: { postId: post.id, slug, url, coverMissing },
        },
        tx,
      );
      return { postId: post.id, url, posted: true, coverMissing };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new OwnArticleError("Another post took this address a moment ago. Press the button again.");
    throw error;
  }
  if (!result.posted) return result;

  // The post is live. What follows is what every publication sets going; each can be repeated, none may undo the post.
  const after = async (what: string, run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (error) {
      console.error(`[blog/made-with] ${what} failed after posting`, error);
    }
  };
  await after("recording the partner links", () => recordArticlePublication(articleId, result.url, "publish"));
  await after("marking the first article", () => markFirstArticleSentAndContinue(article.websiteId));
  const path = new URL(result.url).pathname;
  notifyIndexNow([path, blogPath(locale), categoryPath(locale, category.slug)]);
  await after("the team's comments", () => scheduleTeamEngagement(result.postId));
  for (const page of ["/admin/blog", "/admin/blog/made-with", `/admin/articles/${articleId}`, `/websites/${article.websiteId}/articles/${articleId}`]) revalidatePath(page);
  return result;
}

/* ------------------------------------------------------------------------ */
/* The administrator's list                                                  */
/* ------------------------------------------------------------------------ */

export type OwnArticleRow = {
  id: string;
  title: string;
  description: string | null;
  wordCount: number | null;
  imageUrl: string | null;
  createdAt: Date;
  /** Why it cannot be posted yet, or null when it can. */
  held: "pending_review" | "changed_since_approval" | null;
};

/** Finished articles of the own website nobody decided about yet, newest first. */
export async function waitingOwnArticles(websiteId: string, limit = 100): Promise<OwnArticleRow[]> {
  const twoStep = await twoStepArticles();
  const rows = await db
    .select({ ...columns, wordCount: articles.wordCount, createdAt: articles.createdAt })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .leftJoin(blogOwnArticles, eq(blogOwnArticles.articleId, articles.id))
    .where(
      and(
        eq(articles.websiteId, websiteId),
        isNull(articles.translationOf),
        isNotNull(articles.bodyHtml),
        inArray(articles.status, WRITTEN_STATUSES),
        sql`not ${liveOnSiteSql}`,
        isNull(blogOwnArticles.articleId),
      ),
    )
    .orderBy(desc(articles.createdAt))
    .limit(limit);
  return rows.map((row) => {
    const sendable = sendableText(row, twoStep);
    const text = sendable.ok ? sendable.text : row;
    return {
      id: row.id,
      title: text.title,
      description: text.metaDescription,
      wordCount: row.wordCount,
      imageUrl: text.imageUrl,
      createdAt: row.createdAt,
      held: sendable.ok ? null : sendable.reason,
    };
  });
}

export type DecidedOwnArticle = {
  id: string;
  title: string;
  decision: "posted" | "skipped";
  decidedBy: string;
  decidedAt: Date;
  post: { id: string; title: string; path: string; status: string } | null;
};

/** The latest decisions, newest first. */
export async function decidedOwnArticles(websiteId: string, limit = 50): Promise<DecidedOwnArticle[]> {
  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      decision: blogOwnArticles.decision,
      decidedBy: blogOwnArticles.decidedBy,
      decidedAt: blogOwnArticles.decidedAt,
      postId: blogPosts.id,
      postTitle: blogPosts.title,
      postSlug: blogPosts.slug,
      postLocale: blogPosts.locale,
      postStatus: blogPosts.status,
    })
    .from(blogOwnArticles)
    .innerJoin(articles, eq(articles.id, blogOwnArticles.articleId))
    .leftJoin(blogPosts, eq(blogPosts.id, blogOwnArticles.postId))
    .where(eq(articles.websiteId, websiteId))
    .orderBy(desc(blogOwnArticles.decidedAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    decision: row.decision === "skipped" ? "skipped" : "posted",
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt,
    post: row.postId && row.postSlug ? { id: row.postId, title: row.postTitle ?? "", path: blogPath(row.postLocale as Locale, row.postSlug), status: row.postStatus ?? "draft" } : null,
  }));
}
