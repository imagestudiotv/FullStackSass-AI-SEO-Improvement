/**
 * The address of an article on the customer's website, for the link beside
 * "Published" (client, 19 Dec 2026). Pure, safe in client components.
 */

/** Query parameters that only exist on previews, drafts and page builders. */
export const PREVIEW_PARAMS = ["preview", "preview_id", "preview_nonce", "_ppp", "elementor-preview", "et_fb", "customize_changeset_uuid", "fl_builder", "ver_preview", "draft"];

/** A draft or preview address: what a published article never lives at. */
export function isPreviewUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }
  if (PREVIEW_PARAMS.some((param) => parsed.searchParams.has(param))) return true;
  const path = parsed.pathname.toLowerCase();
  // WordPress admin and login; Ghost's /p/<uuid>/ draft previews; Shopify's preview themes.
  return /\/wp-(admin|login\.php)/.test(path) || /^\/p\/[0-9a-f-]{36}\/?$/.test(path) || parsed.searchParams.has("preview_theme_id");
}

/**
 * Where a published article can be read, or null when RepGet does not know:
 * never a guess, a bare path a CMS reported, or a preview address. `status` is
 * the one shown (shownStatus, live-state.ts), so a draft's address is no link.
 */
export function liveArticleUrl(status: string, publishedUrl: string | null | undefined): string | null {
  if (status !== "published" || !publishedUrl || !/^https?:\/\//i.test(publishedUrl) || isPreviewUrl(publishedUrl)) return null;
  return publishedUrl;
}
