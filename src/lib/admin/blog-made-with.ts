"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { twoStepArticles } from "@/lib/articles/review";
import { DEFAULT_MONTHLY_CAP } from "@/lib/backlinks/network-defaults";
import { MADE_WITH_SLUG } from "@/lib/blog/made-with/category";
import { ownBlogConnectedSql, ownBlogNetworkKey } from "@/lib/blog/made-with/network-connection";
import { ownWebsite, type OwnWebsite } from "@/lib/blog/made-with/own-website";
import {
  decidedOwnArticles,
  madeWithCategory,
  ownArticle,
  OwnArticleError,
  postAuthor,
  postFields,
  postOwnArticle,
  sendableText,
  waitingOwnArticles,
  type DecidedOwnArticle,
  type OwnArticleRow,
  type PostedOwnArticle,
} from "@/lib/blog/made-with/post";
import { BlogPostError } from "@/lib/blog/post-fields";
import { readingMinutes, type BlogPost } from "@/lib/blog/shared";
import { db } from "@/lib/db";
import { blogOwnArticles, networkSites, platformControls, websites } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Blog -> "From RepGet's own website" (client, 17 Dec 2026): the
 * finished articles RepGet wrote for its own website, to read and post to the
 * category "Made with RepGet", or to skip. Posting is lib/blog/made-with/
 * post.ts; only the press here calls it.
 */

export type OwnArticlesPage =
  | { state: "not_ready" }
  | { state: "no_website" }
  | {
      state: "ready";
      website: Pick<OwnWebsite, "id" | "domain" | "workspace">;
      /** The category exists (an administrator can delete an empty one). */
      category: boolean;
      waiting: OwnArticleRow[];
      decided: DecidedOwnArticle[];
      network: { enabled: boolean; connected: boolean };
    };

/** Postgres: the table is not there yet (the code is deployed before its migration). */
const isMissingTable = (error: unknown) => {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return (e?.code ?? e?.cause?.code) === "42P01";
};

const refresh = () => {
  revalidatePath("/admin/blog/made-with");
  revalidatePath("/admin/blog");
};

export async function ownArticlesPage(): Promise<OwnArticlesPage> {
  await requireAdmin();
  const website = await ownWebsite();
  if (!website) return { state: "no_website" };
  try {
    const [waiting, decided, category, [control], [connection]] = await Promise.all([
      waitingOwnArticles(website.id),
      decidedOwnArticles(website.id),
      madeWithCategory(),
      db.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, ownBlogNetworkKey(website.id))).limit(1),
      db.select({ connected: ownBlogConnectedSql(sql`${website.id}::uuid`) }).from(sql`(select 1) as one`),
    ]);
    return {
      state: "ready",
      website: { id: website.id, domain: website.domain, workspace: website.workspace },
      category: Boolean(category),
      waiting,
      decided,
      network: { enabled: control?.enabled === true, connected: Boolean(connection?.connected) },
    };
  } catch (error) {
    if (isMissingTable(error)) return { state: "not_ready" };
    throw error;
  }
}

export type OwnArticlePreview = { articleId: string; post: BlogPost; held: string | null };

/** The article as its blog post would be drawn. Nothing is stored; pictures are shown from where they are. */
export async function previewOwnArticle(articleId: string): Promise<OwnArticlePreview | null> {
  await requireAdmin();
  const article = await ownArticle(articleId);
  if (!article?.bodyHtml) return null;
  const sendable = sendableText(article, await twoStepArticles());
  const text = sendable.ok ? sendable.text : article;
  const category = (await madeWithCategory()) ?? { name: "Made with RepGet", slug: MADE_WITH_SLUG, translations: {} };
  let made;
  try {
    made = postFields(article, text, { category, author: await postAuthor() });
  } catch (error) {
    if (error instanceof BlogPostError || error instanceof OwnArticleError) return null;
    throw error;
  }
  const { fields, locale } = made;
  return {
    articleId,
    held: sendable.ok ? null : sendable.reason,
    post: {
      slug: fields.slug,
      title: fields.title,
      description: fields.description,
      category: fields.category,
      categorySlug: category.slug,
      publishedAt: new Date().toISOString().slice(0, 10),
      author: fields.author,
      readingMinutes: readingMinutes({ body: fields.bodyHtml, shortAnswer: fields.shortAnswer ?? "", faqs: [] }),
      shortAnswer: fields.shortAnswer ?? "",
      tldr: fields.tldr ?? [],
      body: fields.bodyHtml,
      faqs: [],
      sources: fields.sources,
      ...(text.imageUrl ? { featuredImage: { url: text.imageUrl, alt: text.imageAlt ?? "" } } : {}),
      locale,
    },
  };
}

const failed = (error: unknown, what: string): { ok: false; error: string } => {
  if (error instanceof OwnArticleError || error instanceof BlogPostError) return { ok: false, error: error.message };
  if (isMissingTable(error)) return { ok: false, error: "The database update for this page has not been run yet (migration 0129)." };
  console.error(`[admin/blog-made-with] ${what} failed`, error);
  return { ok: false, error: "The server did not finish this. Try again." };
};

/** "Approve and post". Pressing it twice gives the same post. */
export async function approveOwnArticle(articleId: string): Promise<ActionResult<PostedOwnArticle>> {
  const admin = await requireAdmin();
  try {
    const data = await postOwnArticle(String(articleId), admin.email);
    refresh();
    return { ok: true, data };
  } catch (error) {
    return failed(error, "posting");
  }
}

/** "Skip": it leaves the list and is never posted, unless it is put back. */
export async function skipOwnArticle(articleId: string): Promise<ActionResult<{ skipped: boolean }>> {
  const admin = await requireAdmin();
  try {
    const article = await ownArticle(String(articleId));
    if (!article) return { ok: false, error: "This is not an article of RepGet's own website" };
    const skipped = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(blogOwnArticles)
        .values({ articleId: article.id, decision: "skipped", decidedBy: admin.email })
        .onConflictDoNothing()
        .returning({ id: blogOwnArticles.articleId });
      if (rows.length === 0) return false;
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "blog.own_article_skipped",
          targetType: "article",
          targetId: article.id,
          organizationId: article.organizationId,
          summary: `Skipped "${article.title}" for the blog (Made with RepGet)`,
        },
        tx,
      );
      return true;
    });
    if (!skipped) return { ok: false, error: "This article was decided a moment ago. The list is up to date now." };
    refresh();
    return { ok: true, data: { skipped } };
  } catch (error) {
    return failed(error, "skipping");
  }
}

/** Puts a skipped article back in the list. A posted one stays posted. */
export async function restoreOwnArticle(articleId: string): Promise<ActionResult<{ restored: boolean }>> {
  const admin = await requireAdmin();
  try {
    const article = await ownArticle(String(articleId));
    if (!article) return { ok: false, error: "This is not an article of RepGet's own website" };
    const restored = await db.transaction(async (tx) => {
      const rows = await tx
        .delete(blogOwnArticles)
        .where(and(eq(blogOwnArticles.articleId, article.id), eq(blogOwnArticles.decision, "skipped")))
        .returning({ id: blogOwnArticles.articleId });
      if (rows.length === 0) return false;
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "blog.own_article_restored",
          targetType: "article",
          targetId: article.id,
          organizationId: article.organizationId,
          summary: `Put "${article.title}" back in the list for the blog (Made with RepGet)`,
        },
        tx,
      );
      return true;
    });
    if (!restored) return { ok: false, error: "This article is not skipped" };
    refresh();
    return { ok: true, data: { restored } };
  } catch (error) {
    return failed(error, "putting back");
  }
}

/**
 * RepGet's own website in the Partner Network, giving and receiving links. OFF
 * until an administrator turns it on, for this one website only. On: its
 * network row accepts links, and posting to the category counts as its
 * publishing connection (lib/blog/made-with/network-connection.ts). Off: it
 * accepts no new links; links already placed stay and are still checked.
 * Every other rule of the network holds for it as for any website.
 */
export async function setOwnWebsiteInNetwork(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const website = await ownWebsite();
  if (!website) return { ok: false, error: "RepGet's own website is not in the product yet" };
  const key = ownBlogNetworkKey(website.id);
  await db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .insert(platformControls)
      .values({ key, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    const [site] = await tx
      .select({ industry: websites.industry, language: websites.language, country: websites.country })
      .from(websites)
      .where(eq(websites.id, website.id))
      .limit(1);
    await tx
      .insert(networkSites)
      .values({ websiteId: website.id, acceptingLinks: on, niche: site?.industry, language: site?.language, country: site?.country, monthlyCap: DEFAULT_MONTHLY_CAP })
      .onConflictDoUpdate({ target: networkSites.websiteId, set: { acceptingLinks: on, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: key,
        organizationId: website.organizationId,
        summary: `${on ? "Let" : "Stopped"} RepGet's own website (${website.domain}) ${on ? "take" : "taking"} part in the Partner Network`,
        detail: { key, enabled: on },
      },
      tx,
    );
  });
  refresh();
  revalidatePath("/admin/network");
  return { ok: true, data: { enabled: on } };
}
