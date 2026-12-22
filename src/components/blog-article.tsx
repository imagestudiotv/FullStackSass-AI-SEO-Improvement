import { ArrowRight, CalendarDays, Clock, Eye } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BlogContact } from "@/components/blog-blocks/blog-contact";
import { BlogTldr } from "@/components/blog-blocks/blog-tldr";
import { BlogToolBanner } from "@/components/blog-blocks/blog-tool-banner";
import { BlogYouTube } from "@/components/blog-blocks/blog-youtube";
import { BlogCover } from "@/components/blog-cover";
import { ARTICLE_TABLE_CLASSES } from "@/lib/articles/table-styles";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { BLOG_CHROME, blogDate, blogViewsLabel, fill } from "@/lib/blog/locale";
import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { authorPagePath } from "@/lib/blog/authors";
import { isTeamAuthor, tableOfContents, withHeadingIds, type BlogPost } from "@/lib/blog/shared";
import { splitYouTube, YOUTUBE_WORDS } from "@/lib/blog/youtube";

/**
 * One blog post: title, byline, cover, short answer, the tool banner, the
 * TL;DR, contents, body, FAQ, sources and the contact box (the banner, TL;DR
 * and contact box: Daniel, 2026-12-02; components/blog-blocks). Rendered by the public post page and by the admin editor's
 * preview, so what an administrator previews is exactly what goes out.
 *
 * The body and FAQ answers are sanitised HTML (on save, and again by the
 * preview for unsaved text); the short answer, questions and source labels
 * are plain text, which React escapes.
 *
 * The words around the post follow its language (lib/blog/locale.ts), and
 * the article says which language it is in (`lang`) when not English.
 *
 * Links to RepGet itself stay followed: the drawing-time sanitise is given the
 * site's hosts, as the save is. Without them every absolute
 * https://www.repget.com link in a post went out as rel="nofollow" (Ahrefs,
 * 2026-11-13: "nofollow outgoing internal links" on 273 posts) although the
 * stored HTML had it right.
 */
export function BlogArticle({
  post,
  sponsorship,
  ads,
  views = 0,
}: {
  post: BlogPost;
  /** The post's views so far (lib/blog/views.ts), on the public page only; none shown while 0. */
  views?: number;
  /** The "Get Featured in This Article" button, on the public page only (not the admin preview). */
  sponsorship?: ReactNode;
  /** AdSense units (components/ads/article-ads.tsx), on the public page only: after the introduction and after the body. */
  ads?: { top: ReactNode; end: ReactNode } | null;
}) {
  const siteHosts = blogSiteHosts();
  const cleanBody = sanitizeHtml(post.body, { siteHosts, followAllLinks: true });
  const toc = tableOfContents(cleanBody);
  const body = withHeadingIds(cleanBody);
  /*
    The top ad unit goes before the body's SECOND section, not above the
    body: there it would be in the first screen, and a filled in-article
    unit taller than its reserved box would push the text the reader is on.
    With no second section it follows the body (it may be only the AdSense
    loader, which the end unit needs).
  */
  const split = ads?.top ? body.indexOf("<h2", body.indexOf("<h2") + 1) : -1;
  const parts = split > 0 ? [body.slice(0, split), body.slice(split)] : [body];
  const locale = post.locale ?? "en";
  const t = BLOG_CHROME[locale];
  const video = YOUTUBE_WORDS[locale] ?? YOUTUBE_WORDS.en;
  const authorHref = authorPagePath(post.author, locale);

  return (
    <article lang={locale === "en" ? undefined : locale} className="text-foreground">
      <header>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {post.title}
        </h1>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {/*
            The team's byline is a link to its author page (client,
            2026-10-08), named and linked in the post's language (2026-10-15).
            So is a person listed in lib/blog/authors.ts (Dumitru Culiuc,
            2026-12-02): to their author page in the post's language.
          */}
          <span className="font-medium text-foreground">
            {authorHref ? (
              <Link
                href={authorHref}
                rel="author"
                className="underline decoration-foreground/25 underline-offset-4 transition-colors hover:text-primary hover:decoration-primary"
              >
                {isTeamAuthor(post.author) ? t.teamName : post.author}
              </Link>
            ) : (
              post.author
            )}
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <time dateTime={post.publishedAt}>
              {blogDate(post.publishedAt, locale)}
            </time>
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            {fill(t.minRead, { n: post.readingMinutes })}
          </span>
          {/* Its views, beside the reading time (client, 22 Dec 2026); hidden until it has some. */}
          {blogViewsLabel(views, locale) ? (
            <span className="flex items-center gap-1.5" data-views={views}>
              <Eye className="size-3.5" aria-hidden="true" />
              {blogViewsLabel(views, locale)}
            </span>
          ) : null}
          {post.updatedAt ? (
            <span>{fill(t.updated, { date: blogDate(post.updatedAt, locale) })}</span>
          ) : null}
          {/* On the right of the author row, as in the client's design; its own row on a phone. */}
          {sponsorship ? <div className="w-full pt-1 sm:ml-auto sm:w-auto sm:pt-0">{sponsorship}</div> : null}
        </div>

        {/* Its featured image, or the drawn cover. The article column is max-w-3xl less its padding. */}
        <BlogCover
          post={post}
          sizes="(min-width: 800px) 736px, 100vw"
          preload
          className="mt-8 aspect-[100/56] w-full overflow-hidden rounded-xl border"
        />
      </header>

      {/*
        The short answer, first. Someone who reads nothing else should
        still leave with the point, and this is the block an assistant can
        quote whole.
      */}
      {post.shortAnswer ? (
        <div className="mt-8 rounded-xl border bg-card p-5">
          <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            {t.shortAnswer}
          </p>
          <p className="mt-2 leading-7">{post.shortAnswer}</p>
        </div>
      ) : null}

      {/*
        A free tool, then the TL;DR (Daniel, 2026-12-02, shot1): the banner
        on every post, the TL;DR only on a post that has one.
      */}
      <BlogToolBanner post={post} locale={locale} />
      <BlogTldr points={post.tldr} locale={locale} />

      {/* Contents. Skipped on a short post, where it is just noise. */}
      {toc.length >= 3 ? (
        <nav
          aria-label={t.inThisArticle}
          className="mt-6 rounded-xl border bg-primary/[0.04] p-5"
        >
          <p className="font-semibold">{t.inThisArticle}</p>
          <ul className="mt-3 space-y-2">
            {toc.map((entry) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="flex items-start gap-2 text-sm text-primary hover:underline"
                >
                  <ArrowRight
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {entry.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {/*
        Sanitised HTML (see above).

        Styled with explicit child selectors rather than @tailwindcss/
        typography, which this project does not install — the `prose` class
        elsewhere in the app is inert, and adding a dependency for a few
        pages is not worth it.

        scroll-mt on headings keeps an anchored heading clear of the fixed
        nav, which would otherwise cover the thing you just jumped to.
      */}
      {parts.map((html, index) => (
        <div key={index} className={index === 0 ? "mt-10" : undefined}>
          {index === 1 ? ads?.top : null}
          {/*
            A paragraph that is only a YouTube address or a link to one is a
            player, loaded on a press (lib/blog/youtube.ts, 2026-12-08).
          */}
          {splitYouTube(html).map((piece, at) =>
            piece.kind === "video" ? (
              <BlogYouTube
                key={at}
                video={piece.video}
                playLabel={piece.title ? fill(video.playNamed, { title: piece.title }) : video.play}
                frameTitle={piece.title ?? video.frame}
                lang={locale}
              />
            ) : (
              <div
                key={at}
                className={`${ARTICLE_TABLE_CLASSES} [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_em]:italic [&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-semibold [&_li]:my-1.5 [&_p]:my-4 [&_p]:leading-7 [&_strong]:font-semibold [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg`}
                dangerouslySetInnerHTML={{ __html: piece.html }}
              />
            ),
          )}
        </div>
      ))}

      {parts.length === 1 ? (ads?.top ?? null) : null}
      {ads?.end ?? null}

      {/*
        FAQ. Native <details> rather than a JS accordion: it works before
        hydration, it is keyboard accessible for free, and its content is
        in the HTML for anything reading the page without running scripts.
      */}
      {post.faqs && post.faqs.length > 0 ? (
        <section className="mt-14">
          <h2 className="text-2xl font-semibold tracking-tight">{t.faq}</h2>
          <ul className="mt-5 space-y-3">
            {post.faqs.map((faq, index) => (
              <li key={`${index}:${faq.question}`}>
                <details className="group rounded-xl border bg-card px-5 py-4 [&[open]]:pb-5">
                  <summary className="cursor-pointer list-none font-semibold marker:content-none">
                    <span className="flex items-start justify-between gap-4">
                      {faq.question}
                      <ArrowRight
                        className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                        aria-hidden="true"
                      />
                    </span>
                  </summary>
                  {/*
                    The answer's formatting, from the admin editor's compact
                    toolbar: paragraphs, bold, italic, links and lists, styled
                    as the body styles them (no typography plugin: without
                    these, lists showed no bullets or numbers and paragraphs
                    ran together). space-y spaces the answer's own blocks
                    only, so paragraphs inside list items stay tight.
                  */}
                  <div
                    className="mt-3 space-y-3 leading-7 text-muted-foreground [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_em]:italic [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-6"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(faq.answer, { siteHosts, followAllLinks: true }) }}
                  />
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Sources, when the post makes claims worth backing. */}
      {post.sources && post.sources.length > 0 ? (
        <section className="mt-10 rounded-xl border bg-card p-5">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            {t.sources}
          </h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
            {post.sources.map((source, index) => (
              <li key={`${index}:${source.url}`}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-4"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Who to write to, after the FAQ and before the comments (Daniel, 2026-12-02: repget-blog-footer). */}
      <BlogContact locale={locale} />
    </article>
  );
}
