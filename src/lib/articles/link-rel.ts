import { siteUrl } from "@/lib/site-url";

/**
 * The administrator's per-link exception in RepGet's own blog (client,
 * 2026-12-08: every link dofollow, except one the admin marks): the link
 * carries data-link-rel="nofollow" or "sponsored", which the blog's sanitise
 * (lib/articles/sanitize.ts, followAllLinks) keeps and writes into rel.
 *
 * Its own module, free of the sanitiser library, so the editor (a client
 * component every customer's article page loads) can read it cheaply. The
 * rule for links into RepGet's own app, below, is here for the same reason.
 */
export const LINK_REL_ATTRIBUTE = "data-link-rel";
export const LINK_REL_CHOICES = ["nofollow", "sponsored"] as const;
export type LinkRelChoice = (typeof LINK_REL_CHOICES)[number];

/** A data-link-rel value the blog keeps, or null. */
export function linkRelChoice(value: string | undefined | null): LinkRelChoice | null {
  const word = String(value ?? "").trim().toLowerCase();
  return (LINK_REL_CHOICES as readonly string[]).includes(word) ? (word as LinkRelChoice) : null;
}

/* ------------------------------------------------------------------------ */
/* Links that point into RepGet's own app                                   */
/* ------------------------------------------------------------------------ */

/*
  HOW THEY GET INTO AN ARTICLE. A browser writes every address out in full
  when text is copied from a page it draws, so "#prices" copied from an
  article shown on one of RepGet's pages (the admin's review, the customer's
  article page) arrives in the editor, or in WordPress, as
  "https://<app>/admin/network/<id>#prices". The editor's own copy keeps
  "#prices"; the reading view, or a link's address copied by hand, does not.

  So: the editor turns such a pasted address back into "#prices"
  (sectionLinksInPaste), and the sanitiser and toc.ts make sure none is
  stored or sent, however it got there.
*/

/** The signed-in app and the admin (app/(site)). RepGet's public pages (/, /blog, /pricing, /network...) are not here. */
const APP_PATH =
  /^\/(?:admin|websites|dashboard|billing|credits|earn-credits|improvements|settings|setup|social|tasks|website-projects|network-in-app|onboarding)(?:\/|$)/i;

/** The pages that draw an article with its "#section" links: where a copied one comes from. */
const ARTICLE_PAGE = /^\/(?:admin\/(?:network|articles|blog|success-stories)|websites\/[^/]+\/articles)\/[^/]+/i;

/** On a host that is not known to be RepGet's: only an address with RepGet's own kind of id in it. */
const ID_PATH = /^\/(?:admin\/(?:network|articles|blog|success-stories)|websites)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/|$)/i;

/** The address from before repget.com (lib/site-url.ts), and the previews of the same project: its name, then a suffix. */
const FORMER_HOST = "full-stack-sass-ai-seo-improvement.vercel.app";
const PREVIEW_HOST = /^full-stack-sass-ai-seo-improvement-[a-z0-9-]+\.vercel\.app$/;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/;

const bareHost = (host: string) => host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");

function hostOfUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return bareHost(new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname);
  } catch {
    return null;
  }
}

/** An href as a URL when it names a host; null for "#x", "/x", mailto: and anything unreadable. */
function absoluteUrl(href: string): URL | null {
  const value = href.trim();
  if (!/^(?:https?:)?\/\//i.test(value)) return null;
  try {
    return new URL(value, "https://relative.invalid");
  } catch {
    return null;
  }
}

function fragmentOf(url: URL): string | null {
  const raw = url.hash.slice(1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Whether a host is RepGet's app, one of its previews, this computer, or somebody else's (null). */
function appHost(host: string, origins: readonly string[]): "app" | "preview" | "local" | null {
  if (host === hostOfUrl(siteUrl()) || host === FORMER_HOST || origins.some((origin) => hostOfUrl(origin) === host)) return "app";
  // Set on Vercel only, and never sent to the browser: this deployment's own addresses.
  if (PREVIEW_HOST.test(host) || host === hostOfUrl(process.env.VERCEL_URL) || host === hostOfUrl(process.env.VERCEL_BRANCH_URL)) return "preview";
  return LOCAL_HOST.test(host) ? "local" : null;
}

/**
 * A link to a page of RepGet's app, its admin or a preview, with the section
 * it names ("prices" for "...#prices"), or null for every other link.
 *
 * Judged on the HOST first: a customer's own /admin/... or /websites/...
 * page, or a page that has the same "#name", is never one. RepGet's public
 * pages (the credit line's home page, the blog) are not either.
 * `origins`: more addresses the app is open at, such as the browser's own.
 */
export function repGetAppLink(href: string | null | undefined, origins: readonly string[] = []): { fragment: string | null } | null {
  const url = absoluteUrl(href ?? "");
  if (!url) return null;
  const host = bareHost(url.hostname);
  const kind = appHost(host, origins);
  const ours =
    kind === "preview" ||
    (kind !== null && APP_PATH.test(url.pathname)) ||
    (host.endsWith(".vercel.app") && ID_PATH.test(url.pathname));
  return ours ? { fragment: fragmentOf(url) } : null;
}

/** "#prices" for a section link copied from a page of the app that shows an article; null for any other address. */
export function copiedSectionLink(href: string, origins: readonly string[] = []): string | null {
  const url = absoluteUrl(href);
  if (!url || !ARTICLE_PAGE.test(url.pathname)) return null;
  const fragment = repGetAppLink(href, origins)?.fragment;
  return fragment ? `#${fragment}` : null;
}

/**
 * Pasted or dropped HTML with such links written as "#section" again, before
 * the editor reads it. Only those href values change. Text, not a parsed
 * document: it runs on whatever the clipboard holds, and the editor's own
 * parser and the sanitiser still decide what is kept.
 */
export function sectionLinksInPaste(html: string, origins: readonly string[] = []): string {
  return html.replace(/(\shref\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (whole: string, before: string, double?: string, single?: string) => {
    const section = copiedSectionLink((double ?? single ?? "").replace(/&amp;/gi, "&"), origins);
    return section ? `${before}"${section.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` : whole;
  });
}
