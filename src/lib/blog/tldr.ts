/**
 * A blog post's TL;DR (Daniel, 2026-12-02: "right after this section [the
 * tool banner] to add also TL;DR section"): 3-5 short plain-text points that
 * sum the article up, shown after the short answer and the banner
 * (components/blog-article.tsx).
 *
 * - New posts: the blog autopilot writes it with the plan
 *   (lib/blog/autopilot/write.ts) and translates it with the post
 *   (lib/blog/autopilot/translate.ts, lib/blog/translate.ts).
 * - Administrators can write or correct it in Admin -> Blog (one point a line).
 * - Older posts have none and show no box until it is written, by hand or by
 *   scripts/backfill-blog-tldr.mjs (dry run unless --apply).
 *
 * Plain functions (types only imported): used by the server, the editor and tests.
 */

import type { Locale } from "@/lib/i18n/config";

export const TLDR_LIMITS = {
  /** At most this many points. */
  points: 6,
  /** Each point at most this many characters. */
  point: 300,
} as const;

/** The heading of the box, as the customer articles' TL;DR is labelled (lib/articles/article-blocks.ts). */
export const TLDR_LABELS: Record<Locale, string> = {
  en: "TL;DR",
  es: "En resumen",
  fr: "En bref",
  it: "In breve",
  de: "Kurz gesagt",
  ro: "Pe scurt",
};

/**
 * The points as stored: from a list (or text, one point a line), each on one
 * line, list markers ("-", "*", "•", "1.") taken off, blank ones dropped.
 */
export function tldrPoints(input: unknown): string[] {
  const lines = Array.isArray(input) ? input.map((item) => String(item ?? "")) : String(input ?? "").split(/\r?\n/);
  return lines
    .map((line) =>
      line
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(?:[-*•–]|\d{1,2}[.)])\s+/, "")
        .trim(),
    )
    .filter(Boolean);
}
