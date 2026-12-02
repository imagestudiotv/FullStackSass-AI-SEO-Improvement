import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DUMITRU_AUTHOR, DUMITRU_AUTHOR_PATH, DUMITRU_COPY, DUMITRU_PORTRAIT, DUMITRU_SAME_AS } from "@/lib/blog/authors";
import { BLOG_CHROME, blogPath, homePath } from "@/lib/blog/locale";
import { blogPageHref, pageSuffix } from "@/lib/blog/pagination";
import { listPostPage } from "@/lib/blog/posts";
import { jsonLdScript } from "@/lib/blog/shared";
import { localePath, type Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { FOUNDER } from "@/lib/marketing/founder";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { siteUrl } from "@/lib/site-url";
import { breadcrumbList, organizationRef } from "@/lib/structured-data";

import { FinalCta } from "../../_home/sections/final-cta";
import { AuthorPosts } from "./author-posts";

/**
 * Dumitru Culiuc's author page (Daniel, 2026-12-02: the real person behind
 * the blog, for Google News; review-reports/2026-12-02/dec2-ticket/google-news.md),
 * in every language: /blog/author/dumitru-culiuc for English,
 * /it/blog/author/dumitru-culiuc and the others. Built as the team's
 * (team-author.tsx): who he is - portrait, bio, his site and profiles - how
 * the articles are written, and every post he signs in the page's language.
 * Posts whose Author field is "Dumitru Culiuc" link their byline here
 * (lib/blog/authors.ts).
 *
 * Rendered per request from the database, like the rest of the blog.
 */

/** How many English posts follow a language's own while it has none. */
const ENGLISH_SHOWN = 6;

/** His author page in a language. */
export function dumitruAuthorPath(locale: Locale): string {
  return localePath(locale, DUMITRU_AUTHOR_PATH);
}

export function dumitruAuthorMetadata(locale: Locale, page: number): Metadata {
  const suffix = pageSuffix(page, BLOG_CHROME[locale].pageN);
  return {
    title: `${DUMITRU_AUTHOR}${suffix}`,
    description: `${DUMITRU_COPY[locale].metaDescription}${suffix}.`,
    ...(page === 1 ? publicPageMetadata(DUMITRU_AUTHOR_PATH, { locale }) : publicPageMetadata(blogPageHref(dumitruAuthorPath(locale), page))),
  };
}

/** The page itself, for the English and the language routes; awaited by each (a 404 past the last page throws from here). */
export async function dumitruAuthorPage({ locale, page }: { locale: Locale; page: number }) {
  const t = BLOG_CHROME[locale];
  const copy = DUMITRU_COPY[locale];
  const { posts, total } = await listPostPage(page, { author: DUMITRU_AUTHOR, locale });
  // Past the last page is a 404, not an empty grid.
  if (page > 1 && posts.length === 0) notFound();
  const english = locale !== "en" && total === 0 ? (await listPostPage(1, { author: DUMITRU_AUTHOR })).posts.slice(0, ENGLISH_SHOWN) : [];

  const site = siteUrl();
  const path = dumitruAuthorPath(locale);
  const address = `${site}${path}`;
  // The visible trail below, as structured data: same names, same order.
  const trail = [
    { name: t.home, path: homePath(locale) },
    { name: t.blog, path: blogPath(locale) },
    { name: DUMITRU_AUTHOR, path },
  ];
  const opensInNewTab = getMessages(locale).home.opensInNewTab;
  const links = [
    { label: new URL(FOUNDER.website).hostname, url: FOUNDER.website },
    ...FOUNDER.profiles.map((profile) => ({ label: profile.label, url: profile.url })),
  ];
  const jsonLd = [
    /*
      A profile page about a person: what Google reads for an author page
      (developers.google.com/search/docs/appearance/structured-data/profile-page).
      He works for RepGet, the Organization the homepage defines.
    */
    {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: address,
      name: DUMITRU_AUTHOR,
      inLanguage: locale,
      mainEntity: {
        "@type": "Person",
        name: DUMITRU_AUTHOR,
        url: address,
        description: copy.bio,
        image: `${site}${DUMITRU_PORTRAIT.src}`,
        jobTitle: copy.jobTitle,
        worksFor: organizationRef(site),
        sameAs: [...DUMITRU_SAME_AS],
      },
    },
    breadcrumbList(site, trail),
  ];

  return (
    <div>
      <script
        type="application/ld+json"
        // Built from constants here, but escaped like every blog page's.
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <div className="bg-primary/[0.04]">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:py-14">
          <nav
            aria-label={getMessages(locale).app.editor.breadcrumbLabel}
            className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground"
          >
            {trail.slice(0, -1).map((step) => (
              <span key={step.path} className="flex items-center gap-1.5">
                <Link href={step.path} className="text-primary hover:underline">
                  {step.name}
                </Link>
                <span aria-hidden="true">/</span>
              </span>
            ))}
            <span className="text-foreground">{DUMITRU_AUTHOR}</span>
          </nav>

          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-10">
            <Image
              src={DUMITRU_PORTRAIT.src}
              alt={copy.portraitAlt}
              width={DUMITRU_PORTRAIT.width}
              height={DUMITRU_PORTRAIT.height}
              sizes="(min-width: 640px) 208px, 144px"
              preload
              className="aspect-[3/4] w-36 shrink-0 rounded-2xl border bg-card object-cover sm:w-52"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{t.authorEyebrow}</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-5xl">{DUMITRU_AUTHOR}</h1>
              <p className="mt-2 font-medium text-foreground/80">{copy.role}</p>
              <p className="mt-5 max-w-2xl text-pretty text-muted-foreground sm:text-lg">{copy.bio}</p>
              <ul className="mt-5 flex flex-wrap gap-2" aria-label={copy.linksLabel}>
                {links.map((link) => (
                  <li key={link.url}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer me"
                      aria-label={`${link.label} ${opensInNewTab}`}
                      className="inline-flex items-center gap-1 rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
                    >
                      {link.label} <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
              {/* How the articles are written (Google News readiness, 2026-12-02: AI use disclosed where readers would expect it). */}
              <p className="mt-5 max-w-2xl text-sm text-muted-foreground">{t.aiDisclosure}</p>
            </div>
          </div>
        </div>
      </div>

      <AuthorPosts
        locale={locale}
        page={page}
        path={path}
        englishPath={dumitruAuthorPath("en")}
        posts={posts}
        total={total}
        english={english}
        noneYet={copy.noneYet}
      />

      <FinalCta locale={locale} href={(target) => localePath(locale, target)} />
    </div>
  );
}
