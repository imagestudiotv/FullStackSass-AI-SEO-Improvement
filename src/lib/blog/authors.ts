import { isTeamAuthor } from "@/lib/blog/shared";

/**
 * Who a post's byline names, for its structured data (Google News readiness,
 * 2026-12-02: review-reports/2026-12-02/dec2-ticket/google-news.md).
 *
 * Google asks for `author` with a name and a url that leads to the author's
 * background, as a Person for a person and an Organization for an
 * organisation (developers.google.com/search/docs/appearance/structured-data/article).
 * The team's byline is the RepGet team: an Organization with its author page
 * (handled by the post's page). A person who writes for the blog is listed
 * here by the exact name the post's Author field holds, with the page that
 * tells who they are; any other name stays as before (an Organization with
 * its name only) until it is listed.
 */
export type BlogAuthorProfile = {
  type: "Person" | "Organization";
  /** Their page: a bio, a profile, their own site. */
  url?: string;
  /** Other profiles of the same author (LinkedIn, X...). */
  sameAs?: string[];
};

/** By the byline's name, in lower case. Add a writer here when they start writing for the blog. */
const AUTHORS: Record<string, BlogAuthorProfile> = {
  "dumitru culiuc": { type: "Person", url: "https://dumitruculiuc.com/" },
};

/** The byline as structured data (not the team's: its page builds that one). */
export function authorJsonLd(name: string): Record<string, unknown> {
  const clean = name.trim();
  const known = isTeamAuthor(clean) ? undefined : AUTHORS[clean.toLowerCase()];
  if (!known) return { "@type": "Organization", name: clean };
  return {
    "@type": known.type,
    name: clean,
    ...(known.url ? { url: known.url } : {}),
    ...(known.sameAs && known.sameAs.length > 0 ? { sameAs: known.sameAs } : {}),
  };
}
