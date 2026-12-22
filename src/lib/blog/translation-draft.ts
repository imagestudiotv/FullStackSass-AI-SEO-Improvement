import "server-only";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { isAiConfigured } from "@/lib/ai/client";
import { removeAddedLinks } from "@/lib/blog/autopilot/links";
import { blogLocale, isBlogLocale, LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import {
  blogSiteHosts,
  BlogPostError as BlogError,
  cleanBlogPost as clean,
  isUniqueViolation,
  RESERVED_SLUGS,
  type CleanBlogPost as Clean,
} from "@/lib/blog/post-fields";
import { blogSlug } from "@/lib/blog/shared";
import { translateBlogPost, type TranslatableFields } from "@/lib/blog/translate";
import { blogLinkTargets, localizeLinks } from "@/lib/blog/translation-links";
import { db } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site-url";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Making ONE language's draft of an English blog post - the work behind the
 * translations panel's "Draft with AI" and "Draft manually" (Admin -> Blog),
 * shared by the administrator's click (lib/admin/blog.ts
 * createBlogTranslation, which checks admin access) and the background job
 * that drafts several languages at once (lib/blog/translation-jobs.ts).
 * Callers check who may ask; this does not.
 *
 * `mode` "ai" drafts it with AI (lib/blog/translate.ts, its cost recorded
 * there like every AI call) - a minute or two for a long post; "copy"
 * ("Draft manually") starts from the English text, to translate by hand.
 * Either way the draft is unpublished and marked "needs review". A language
 * that already has a translation returns that one instead (and the unique
 * index on translation_of + locale makes two at once impossible).
 *
 * The draft keeps the original's category, author, sources and featured
 * image (a copy: changing either post's later leaves the other's). Its address
 * is made from the translated title (unique across languages: the language
 * code is added when the plain one is taken).
 */
export async function draftBlogTranslation(input: {
  sourceId: string;
  locale: string;
  mode: "ai" | "copy";
  /** Who asked: recorded on the draft and in the admin audit log. */
  actorEmail: string;
}): Promise<ActionResult<{ id: string; existed: boolean }>> {
  if (!UUID.test(input.sourceId)) return { ok: false, error: "Post not found" };
  if (!isBlogLocale(input.locale) || input.locale === DEFAULT_LOCALE) return { ok: false, error: "Choose a language to translate into" };
  if (input.mode !== "ai" && input.mode !== "copy") return { ok: false, error: "Unknown way to translate" };
  const locale = input.locale;

  const [source] = await db.select().from(blogPosts).where(eq(blogPosts.id, input.sourceId)).limit(1);
  if (!source) return { ok: false, error: "Post not found" };
  if (source.translationOf || blogLocale(source.locale) !== DEFAULT_LOCALE) {
    return { ok: false, error: "Translations are made from the English post" };
  }
  const already = await existingTranslation(source.id, locale);
  if (already) return { ok: true, data: { id: already, existed: true } };

  let content: TranslatableFields & { slug: string };
  if (input.mode === "ai") {
    if (!isAiConfigured()) return { ok: false, error: "AI is not set up on this server (ANTHROPIC_API_KEY). Draft the post manually instead." };
    try {
      const drafted = await translateBlogPost(translatable(source), DEFAULT_LOCALE, locale);
      /*
        Links to other websites the English post already has were put there by a
        person and stay; one the translator added goes, its words kept
        (lib/blog/autopilot/links.ts).
      */
      const originals = [source.bodyHtml, ...source.faqs.map((faq) => faq.answer)];
      const rules = { siteOrigin: new URL(siteUrl()).origin, siteHosts: blogSiteHosts() };
      content = {
        ...drafted,
        bodyHtml: removeAddedLinks(drafted.bodyHtml, originals, rules).html,
        faqs: drafted.faqs.map((faq) => ({ ...faq, answer: removeAddedLinks(faq.answer, originals, rules).html })),
      };
    } catch (error) {
      console.error("[admin/blog] AI translation failed", error);
      return { ok: false, error: `The ${LANGUAGE_NAMES_EN[locale]} draft could not be written: ${error instanceof Error ? error.message : "the AI did not answer"}. Try again, or draft the post manually.` };
    }
  } else {
    content = { ...translatable(source), slug: `${source.slug}-${locale}` };
  }
  // Its links lead to that language's pages, not the English ones (client, 2026-10-20; lib/blog/translation-links.ts).
  const links = await blogLinkTargets(locale);
  content = {
    ...content,
    bodyHtml: localizeLinks(content.bodyHtml, locale, links),
    faqs: content.faqs.map((faq) => ({ ...faq, answer: localizeLinks(faq.answer, locale, links) })),
  };

  let fields: Clean;
  try {
    fields = clean(
      {
        ...content,
        slug: blogSlug(content.slug) || blogSlug(content.title),
        category: source.category,
        author: source.author,
        sources: source.sources,
      },
      false,
    );
  } catch (error) {
    if (error instanceof BlogError) return { ok: false, error: `The ${LANGUAGE_NAMES_EN[locale]} draft could not be saved: ${error.message}` };
    throw error;
  }

  try {
    const created = await db.transaction(async (tx) => {
      // The plain address, then with the language code, then numbered: never another post's.
      const candidates = [fields.slug, `${fields.slug}-${locale}`, ...[2, 3, 4, 5].map((n) => `${fields.slug}-${locale}-${n}`)];
      let slug: string | null = null;
      for (const candidate of candidates) {
        const [taken] = await tx.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.slug, candidate)).limit(1);
        if (!taken && !RESERVED_SLUGS.has(candidate)) {
          slug = candidate;
          break;
        }
      }
      if (!slug) throw new BlogError("Every address tried for the translation is taken. Rename the English post's address, then try again.");
      // Its business profile keeps the original's address (/it/discover/<same>), unless that language already uses it.
      const profileSlug = (await profileSlugTaken(tx, source.businessSlug, locale, null)) ? null : source.businessSlug;
      const now = new Date();
      const [row] = await tx
        .insert(blogPosts)
        .values({
          ...fields,
          slug,
          locale,
          // The English post's cover as it is now; from here on each language's is its own.
          featuredImageUrl: source.featuredImageUrl,
          featuredImageAlt: source.featuredImageAlt,
          // A customer story's business, the same; its category label and tagline are translated by hand.
          businessLogoUrl: source.businessLogoUrl,
          businessName: source.businessName,
          businessCategory: source.businessCategory,
          businessWebsiteUrl: source.businessWebsiteUrl,
          businessTagline: source.businessTagline,
          // Its showcase profile, the same; the words are translated by hand like the tagline.
          businessSlug: profileSlug,
          businessTags: source.businessTags,
          businessLocation: source.businessLocation,
          businessAvailability: source.businessAvailability,
          businessAbout: source.businessAbout,
          businessAudience: source.businessAudience,
          businessServices: source.businessServices,
          businessIndustry: source.businessIndustry,
          translationOf: source.id,
          needsReview: true,
          status: "draft",
          createdBy: input.actorEmail,
          updatedBy: input.actorEmail,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: blogPosts.id });
      await recordAdminAction(
        {
          actorEmail: input.actorEmail,
          action: "blog.translation_created",
          targetType: "blog_post",
          targetId: row.id,
          summary: `Started the ${LANGUAGE_NAMES_EN[locale]} translation of "${source.title}" (${input.mode === "ai" ? "AI draft" : "drafted manually from the English text"})`,
          detail: { source: source.id, locale, mode: input.mode, slug },
        },
        tx,
      );
      return row;
    });
    refresh(source.id);
    return { ok: true, data: { id: created.id, existed: false } };
  } catch (error) {
    if (error instanceof BlogError) return { ok: false, error: error.message };
    // Two administrators asked at once: the other one's draft is the translation.
    if (isUniqueViolation(error)) {
      const other = await existingTranslation(source.id, locale);
      if (other) return { ok: true, data: { id: other, existed: true } };
    }
    throw error;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The id of the post's translation into that language, if it has one. */
export async function existingTranslation(sourceId: string, locale: string): Promise<string | null> {
  const [found] = await db
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(and(eq(blogPosts.translationOf, sourceId), eq(blogPosts.locale, locale)))
    .limit(1);
  return found?.id ?? null;
}

/** Whether another post in that language already uses the business profile address. */
export async function profileSlugTaken(tx: Pick<typeof db, "select">, slug: string | null | undefined, locale: Locale, except: string | null): Promise<boolean> {
  if (!slug) return false;
  const rows = await tx
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(and(eq(blogPosts.businessSlug, slug), eq(blogPosts.locale, locale)))
    .limit(2);
  return rows.some((row) => row.id !== except);
}

/** The fields an article's translation is made from. */
function translatable(row: typeof blogPosts.$inferSelect): TranslatableFields {
  return {
    title: row.title,
    seoTitle: row.seoTitle ?? "",
    description: row.description,
    shortAnswer: row.shortAnswer ?? "",
    tldr: row.tldr,
    breadcrumbLabel: row.breadcrumbLabel ?? "",
    primaryKeyword: row.primaryKeyword ?? "",
    secondaryKeywords: row.secondaryKeywords,
    bodyHtml: row.bodyHtml,
    faqs: row.faqs,
  };
}

/** The admin list and the English post's editor show the new draft. Outside a request (a test, a script) there is nothing to refresh. */
function refresh(sourceId: string) {
  try {
    revalidatePath("/admin/blog");
    revalidatePath(`/admin/blog/${sourceId}`);
  } catch {
    // Not in a request.
  }
}
