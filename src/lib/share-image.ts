/**
 * The site's sharing picture, drawn by app/opengraph-image.tsx.
 *
 * Kept here so the picture and the pages that point at it agree. Next attaches
 * the picture to every page by itself - EXCEPT a page that sets its own
 * `openGraph`, because Next merges metadata one key deep and that object
 * replaces the root's, image and all. Blog posts do, so a shared post showed no
 * picture until they named this one explicitly.
 */
export const SHARE_IMAGE = {
  /**
   * The route Next serves app/opengraph-image.tsx at. Resolved against
   * metadataBase. The version is for the networks' caches: Facebook keeps a
   * picture by its address, so a redrawn picture needs a new one (v2:
   * 2026-12-02). The route itself ignores it.
   */
  url: "/opengraph-image?v=2",
  width: 1200,
  height: 630,
  alt: "RepGet - Be the brand they find.",
} as const;
