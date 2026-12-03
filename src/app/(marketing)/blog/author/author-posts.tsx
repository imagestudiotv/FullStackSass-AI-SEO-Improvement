import Link from "next/link";

import { BlogPagination } from "@/components/blog-pagination";
import { PostCard } from "@/components/post-card";
import { BLOG_CHROME, fill } from "@/lib/blog/locale";
import type { BlogPost } from "@/lib/blog/shared";
import type { Locale } from "@/lib/i18n/config";

/**
 * An author page's list of posts (the team's, team-author.tsx, and Dumitru
 * Culiuc's, dumitru-author.tsx): their posts in the page's language, 30 to a
 * page. A language with none yet says so (`noneYet`) and shows the latest
 * English ones, with a link to the author's English page.
 */
export function AuthorPosts({
  locale,
  page,
  path,
  englishPath,
  posts,
  total,
  english,
  noneYet,
}: {
  locale: Locale;
  page: number;
  /** This page, in its language (for the page links). */
  path: string;
  /** The author's English page. */
  englishPath: string;
  posts: BlogPost[];
  total: number;
  /** The latest English posts, shown in another language while it has none. */
  english: BlogPost[];
  noneYet: string;
}) {
  const t = BLOG_CHROME[locale];
  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">{t.articlesHeading}</h2>
        {/* In another language with none yet, the message below says so: "0 articoli" above it would repeat it. */}
        {total > 0 || locale === "en" ? <p className="text-sm text-muted-foreground tabular-nums">{fill(t.articles, { n: total })}</p> : null}
      </div>

      {total > 0 ? (
        <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <li key={post.slug}>
              <PostCard post={post} />
            </li>
          ))}
        </ul>
      ) : locale === "en" ? (
        <div className="mt-8 rounded-xl border bg-card p-8 text-center">
          <p className="font-medium">Nothing here yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {noneYet}{" "}
            <Link href="/blog" className="underline underline-offset-4">
              Read the blog
            </Link>{" "}
            in the meantime.
          </p>
        </div>
      ) : (
        <>
          {/* Said plainly, in the language, rather than shown as an empty grid. */}
          <div className="mt-8 rounded-xl border bg-card p-8 text-center">
            <p className="font-medium">{noneYet}</p>
          </div>
          {english.length > 0 ? (
            <div className="mt-12">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-2xl font-semibold tracking-tight">{t.inEnglish}</h2>
                <Link href={englishPath} className="text-sm font-medium text-primary hover:underline">
                  {t.readInEnglish}
                </Link>
              </div>
              <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" lang="en">
                {english.map((post) => (
                  <li key={post.slug}>
                    <PostCard post={post} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}

      <BlogPagination page={page} total={total} path={path} locale={locale} />
    </div>
  );
}
