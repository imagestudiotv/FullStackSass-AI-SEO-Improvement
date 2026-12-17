/**
 * The blog category "Made with RepGet" (client, 17 Dec 2026): articles RepGet
 * wrote for its OWN website, as a customer's website would get them, posted to
 * RepGet's blog by an administrator (post.ts). Made by migration 0129; its
 * name and description are edited in Admin -> Blog, its address never changes,
 * so the code knows it by the address.
 */
export const MADE_WITH_SLUG = "made-with-repget";

/**
 * Links to OTHER websites are kept in this category only. Everywhere else on
 * RepGet's blog, text a computer wrote loses them (lib/blog/autopilot/links.ts;
 * client, 2026-11-05). Here they stay because the article is shown exactly as
 * a customer gets it - its sources, and the Partner Network links it carries.
 */
export function outsideLinksAllowed(categorySlug: string | null | undefined): boolean {
  return categorySlug === MADE_WITH_SLUG;
}

/** The "Recommended" block's heading id in a customer article (BLOCK_IDS.recommended, lib/articles/article-blocks.ts). */
export const RECOMMENDED_HEADING_ID = "article-recommended";
