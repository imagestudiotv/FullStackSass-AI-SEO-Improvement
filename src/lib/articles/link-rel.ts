/**
 * The administrator's per-link exception in RepGet's own blog (client,
 * 2026-12-08: every link dofollow, except one the admin marks): the link
 * carries data-link-rel="nofollow" or "sponsored", which the blog's sanitise
 * (lib/articles/sanitize.ts, followAllLinks) keeps and writes into rel.
 *
 * Its own module, free of the sanitiser library, so the editor (a client
 * component every customer's article page loads) can read it cheaply.
 */
export const LINK_REL_ATTRIBUTE = "data-link-rel";
export const LINK_REL_CHOICES = ["nofollow", "sponsored"] as const;
export type LinkRelChoice = (typeof LINK_REL_CHOICES)[number];

/** A data-link-rel value the blog keeps, or null. */
export function linkRelChoice(value: string | undefined | null): LinkRelChoice | null {
  const word = String(value ?? "").trim().toLowerCase();
  return (LINK_REL_CHOICES as readonly string[]).includes(word) ? (word as LinkRelChoice) : null;
}
