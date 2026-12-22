import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import type { ArticleAds } from "@/components/ads/article-ads";
import { BlogArticle } from "@/components/blog-article";
import { BlogViewCounter } from "@/components/blog-view-counter";
import { BlogSignupStrip } from "@/components/blog-blocks/blog-signup-strip";
import { PublishPostVersions } from "@/components/post-languages";
import { authorJsonLd } from "@/lib/blog/authors";
import { BLOG_CHROME, blogPath, categoryPath, homePath, LANGUAGE_NAMES } from "@/lib/blog/locale";
import type { PostVersion } from "@/lib/blog/posts";
import { isTeamAuthor, TEAM_AUTHOR_PATH, jsonLdScript, plainText, type BlogPost } from "@/lib/blog/shared";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { metaDescription } from "@/lib/seo/meta-description";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { isPreviewDeployment } from "@/lib/deployment";
import { SHARE_IMAGE } from "@/lib/share-image";
import { siteUrl } from "@/lib/site-url";
import { breadcrumbList, organizationRef } from "@/lib/structured-data";

/**
 * One blog post's page, in any language: /blog/<slug> for English and
 * /<locale>/blog/<slug> for the others (lib/blog/locale.ts). The routes
 * find the post; this draws it, with its structured data, and links its
 * other published languages to it (hreflang in the metadata, and a visible
 * "Also in" line) so search engines read them as one article.
 */

/** hreflang for a post: each published language, plus x-default (English when there is one). */
function languages(versions: PostVersion[]): Record<string, string> | undefined {
  if (versions.length < 2) return undefined;
  const map: Record<string, string> = Object.fromEntries(versions.map((version) => [version.locale, version.path]));
  map["x-default"] = map[DEFAULT_LOCALE] ?? versions[0].path;
  return map;
}

export function postMetadata(post: BlogPost, versions: PostVersion[]): Metadata {
  const locale = post.locale ?? DEFAULT_LOCALE;
  /*
    The SEO title, when the post has one, is the whole <title>, exactly as
    written (client, 2026-10-08). Without one the title is the article's,
    with "| RepGet" added by the root layout, as every post has always had.
    The visible H1 is the article title either way.
  */
  const searchTitle = post.seoTitle || post.title;
  const picture = shareImage(post);
  const base = publicPageMetadata(blogPath(locale, post.slug), {
    openGraph: {
      type: "article",
      title: searchTitle,
      description: post.description,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt ?? post.publishedAt,
      // The team under its name in the post's language, as its byline reads.
      authors: [isTeamAuthor(post.author) ? BLOG_CHROME[locale].teamName : post.author],
      ...(post.featuredImage ? { images: [picture] } : {}),
    },
  });
  const alternates = languages(versions);
  return {
    title: post.seoTitle ? { absolute: post.seoTitle } : post.title,
    // Shown whole in search results (lib/seo/meta-description.ts); the card and share text keep it all.
    description: metaDescription(post.description),
    /*
      An article rather than a website, titled without the "| RepGet" suffix.
      The helper keeps the site picture unless the post has a featured image,
      and sets og:url to the canonical.
    */
    ...base,
    alternates: alternates ? { ...base.alternates, languages: alternates } : base.alternates,
    twitter: {
      card: "summary_large_image",
      title: searchTitle,
      description: post.description,
      images: [picture],
    },
    /*
      Large picture previews allowed (Google News readiness, 2026-12-02):
      Discover and Top stories show a large image only with
      max-image-preview:large. Indexing is left as it was (no index/follow
      set). Never on a preview deployment, whose root layout sets noindex: a
      page's own robots would replace it.
    */
    ...(isPreviewDeployment() ? {} : { robots: { "max-image-preview": "large" } }),
  };
}

/**
 * The picture shared links and structured data show: the post's featured
 * image (a full storage address; its size is unknown, so none is claimed),
 * or the site's picture. Its description, or the title, as the alt text.
 */
function shareImage(post: BlogPost): { url: string; alt: string; width?: number; height?: number } {
  if (!post.featuredImage) return SHARE_IMAGE;
  return { url: post.featuredImage.url, alt: post.featuredImage.alt || post.title };
}

/**
 * The banner at the end of a post, below "Keep reading": the blog exists to
 * bring people into the product. Daniel's compact sign-up banner (ticket
 * 2026-12-02 #6, repget-compact-blog-cta (2).html), in the post's language;
 * before it, the homepage's closing banner, which the homepage, the blog's
 * lists and the author pages keep.
 */
function PostEndCta({ locale }: { locale: Locale }) {
  return <BlogSignupStrip locale={locale} />;
}

export function BlogPostView({
  post,
  versions,
  related,
  sponsorship,
  engagement,
  ads,
  views = 0,
}: {
  post: BlogPost;
  /** Its views so far (lib/blog/views.ts), shown beside the reading time. */
  views?: number;
  versions: PostVersion[];
  related: BlogPost[];
  /** "Get Featured in This Article", in the post's language (components/blog-sponsorship.tsx). */
  sponsorship?: ReactNode;
  /** Comments and upvote (components/blog-engagement), after the FAQ and before the related posts. */
  engagement?: ReactNode;
  /** AdSense on the article (components/ads/article-ads.tsx); null or absent when it is off. */
  ads?: ArticleAds | null;
}) {
  const locale: Locale = post.locale ?? DEFAULT_LOCALE;
  const t = BLOG_CHROME[locale];

  /**
   * Article structured data. This is what lets a post appear as a rich result
   * rather than a plain blue link, and omitting it on an SEO product's own
   * blog would be hard to defend.
   */
  const site = siteUrl();
  const address = `${site}${blogPath(locale, post.slug)}`;
  /*
    Home, the blog, the post's category and the post - in the post's language
    (client, 2026-10-15: categories on every language's blog), the category
    under its name there and leading to that language's category page.
  */
  const categoryName = post.categoryLabel ?? post.category;
  const trail = [
    { name: t.home, path: homePath(locale) },
    { name: t.blog, path: blogPath(locale) },
    { name: categoryName, path: categoryPath(locale, post.categorySlug) },
    // The label written for the breadcrumb, when there is one (Admin -> Blog).
    { name: post.breadcrumbLabel || post.title, path: blogPath(locale, post.slug) },
  ];
  const jsonLd: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      url: address,
      mainEntityOfPage: address,
      inLanguage: locale,
      // The one shared links show: the featured image, or the site's picture (1200x630).
      image: post.featuredImage
        ? post.featuredImage.url
        : { "@type": "ImageObject", url: `${site}${SHARE_IMAGE.url}`, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height },
      // With the time and time zone (UTC) when known; the page shows the same day.
      datePublished: post.publishedTime ?? post.publishedAt,
      dateModified: post.updatedTime ?? post.updatedAt ?? post.publishedTime ?? post.publishedAt,
      isAccessibleForFree: true,
      articleSection: categoryName,
      /*
        The post's primary and secondary keywords (Admin -> Blog). Only here:
        they are never written into the page as text (lib/blog/keywords.ts).
      */
      keywords: [post.primaryKeyword, ...(post.secondaryKeywords ?? [])].filter(Boolean).join(", ") || undefined,
      // The team's byline links to its author page in the post's language; the author names the same page.
      // A person listed in lib/blog/authors.ts is a Person with their author page, portrait and own links.
      author: isTeamAuthor(post.author)
        ? { "@type": "Organization", name: t.teamName, url: `${site}${localePath(locale, TEAM_AUTHOR_PATH)}` }
        : authorJsonLd(post.author, { site, locale }),
      /*
        The Organization the homepage defines, by its @id, with its name,
        address and logo too: a bare {"@id"} is only resolved on the homepage,
        so a validator read a publisher with no name (lib/structured-data.ts).
      */
      publisher: {
        ...organizationRef(site),
        logo: { "@type": "ImageObject", url: `${site}/icon-512.png`, width: 512, height: 512 },
      },
    },
    // The same trail as the visible breadcrumb below, in the same order.
    breadcrumbList(site, trail),
  ];

  /**
   * FAQ structured data, only when the post actually carries questions —
   * an empty FAQPage is a structured data error rather than a missed
   * opportunity.
   */
  if (post.faqs && post.faqs.length > 0) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: post.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          // Structured data wants text, not markup: a line per paragraph or list item.
          text: plainText(faq.answer),
        },
      })),
    });
  }

  const others = versions.filter((version) => version.locale !== locale);

  return (
    <div>
      {/* The footer's language switcher sends a reader to this same article in the languages it is published in. */}
      <PublishPostVersions path={blogPath(locale, post.slug)} versions={versions} />
      <script
        type="application/ld+json"
        // Escaped for a script block: titles and answers are typed by people.
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      <div className="mx-auto max-w-3xl px-4 py-12">
        <nav aria-label={getMessages(locale).app.editor.breadcrumbLabel} className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {trail.slice(0, -1).map((step) => (
            <span key={step.path} className="flex items-center gap-1.5">
              <Link href={step.path} className="text-primary hover:underline">
                {step.name}
              </Link>
              <span aria-hidden="true">/</span>
            </span>
          ))}
          {/* Truncates rather than wrapping to three lines on a phone. */}
          <span className="max-w-full truncate text-foreground">{post.breadcrumbLabel || post.title}</span>
        </nav>

        {/* The same article in the reader's other languages (also in the hreflang). */}
        {others.length > 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {t.alsoIn}:{" "}
            {others.map((version, index) => (
              <span key={version.locale}>
                {index > 0 ? " · " : ""}
                <Link href={version.path} hrefLang={version.locale} lang={version.locale} className="font-medium text-primary hover:underline">
                  {LANGUAGE_NAMES[version.locale]}
                </Link>
              </span>
            ))}
          </p>
        ) : null}

        <BlogArticle post={post} sponsorship={sponsorship} ads={ads} views={views} />
        {/* Counts this view once the page is open in a browser (lib/blog/views.ts). */}
        {post.id ? <BlogViewCounter postId={post.id} /> : null}

        {engagement}

        {related.length > 0 ? (
          <nav className="mt-12 rounded-xl border bg-card p-5" aria-label={t.keepReading}>
            <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{t.keepReading}</p>
            <ul className="mt-3 divide-y">
              {related.map((other) => (
                <li key={other.slug} className="py-3 first:pt-1 last:pb-1">
                  <Link href={blogPath(locale, other.slug)} className="font-medium hover:text-primary">
                    {other.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <PostEndCta locale={locale} />
    </div>
  );
}
