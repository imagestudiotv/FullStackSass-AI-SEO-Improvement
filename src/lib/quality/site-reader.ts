import { findLinkTargets } from "@/lib/backlinks/sitemap";
import { addressFolders, pageKinds, shopPage, shopSite, utilityPage, type PageKind, type ShopSite } from "@/lib/websites/article-locales";
import { fetchHomepage, isTransient, readProblemOf, snapshotProblem, type PageSnapshot } from "@/lib/websites/crawl";
import { isPublicWebsiteUrl } from "@/lib/websites/url";

/**
 * Reading more of the customer's site than its homepage (quality v2,
 * REPORT.md Step 1.1).
 *
 * Today's analysis reads the homepage alone, and a homepage is a shop
 * window: a slogan, three pictures and a "Contact us". The business's real
 * services, prices, city and years in business live one click away, on the
 * About, Services, Pricing and Contact pages. So the homepage's own links
 * (and the sitemap, when the homepage links to almost nothing) name up to
 * MAX_PAGES key pages, which are read with the same guarded fetch as the
 * homepage (fetchHomepage: every redirect hop re-checked against private
 * addresses, a 15-second deadline and a 2 MB cap per page).
 *
 * Same site only: a page whose address, or whose redirects, leave the
 * homepage's host (or its www twin) is not read.
 *
 * Bounded: at most MAX_PAGES pages, PAGE_CHARS of text each and TOTAL_CHARS
 * across the homepage and all of them, so the model's input (and its cost)
 * has a ceiling whatever the site looks like. A page that fails is skipped:
 * reading fewer pages is never a reason to fail the analysis.
 *
 * WITH THE SAFER ARTICLE WRITER (lib/articles/article-guard.ts, option
 * `wide`) three things are added: the sitemap is also read when the homepage
 * links to no About, services, prices or contact page, however many other
 * links it has; a shop gets SHOP_MAX_PAGES, for its main categories and the
 * products it shows first; and a page that did not answer is asked once more.
 * The text limit stays TOTAL_CHARS, so a shop costs up to 6 more page requests
 * and nothing above today's largest model input.
 */

export const MAX_PAGES = 10;
/** Text kept from one key page. */
export const PAGE_CHARS = 6_000;
/** Text kept across the homepage and every key page. */
export const TOTAL_CHARS = 60_000;
/** Pages read from an online shop, its categories and products included. */
export const SHOP_MAX_PAGES = 16;
/** Text kept from one category or product page: the names and prices stand first, then come long lists. */
const SHOP_PAGE_CHARS = 3_000;
/** Pages fetched at the same time: polite to a small site, quick enough for onboarding. */
const CONCURRENCY = 3;
/** No new page is started after this long; the ones in flight still finish (each has its own deadline). */
const DEADLINE_MS = 60_000;
/** Below this many candidates from the homepage's links, the sitemap is read too. */
const SITEMAP_BELOW = 3;

export type SitePage = {
  url: string;
  /** Why it was picked; "home" for the homepage. */
  role: PageRole | "home";
  title: string | null;
  text: string;
};

export type PageRole = "about" | "services" | "pricing" | "contact" | "work" | "blog" | "category" | "product";

/**
 * What each kind of address (lib/websites/article-locales.ts, all nine article
 * languages) is to the reader. Matched against whole path segments or a
 * segment's hyphen-separated words, so /about-us and /chi-siamo count and
 * /aboutique does not.
 */
const ROLE_OF_KIND: Record<PageKind, PageRole> = {
  about: "about", service: "services", product: "services", shop: "services", menu: "services", collection: "services",
  pricing: "pricing", contact: "contact", work: "work", blog: "blog",
};
/** Words also found in the middle of a post's address ("how-to-open-a-shop"): they count in a short one only. */
const SHORT_ONLY = new Set<PageKind>(["shop", "menu", "collection"]);
const SHORT_WORDS = 3;

/** How many pages of each kind are worth reading; blog posts show what the site writes about. */
const ROLE_LIMITS: Record<PageRole, number> = { about: 2, services: 3, pricing: 1, contact: 1, work: 1, blog: 3, category: 0, product: 0 };
/** In a shop: what it sells, in place of a second About page and more posts. */
const SHOP_LIMITS: Record<PageRole, number> = { about: 1, services: 2, pricing: 2, contact: 1, work: 1, blog: 1, category: 5, product: 4 };
/** The order in which kinds are filled when there are more candidates than MAX_PAGES. */
const ROLE_ORDER: PageRole[] = ["about", "services", "pricing", "contact", "category", "product", "work", "blog"];
/** The kinds a business profile needs: with one of them missing, the sitemap is asked too (`wide`). */
const NEEDED_ROLES: PageRole[] = ["about", "services", "pricing", "contact"];

/** Addresses never worth reading for a profile: carts, logins, legal pages, files, archives. */
const SKIP = [
  /\.(xml|json|txt|pdf|jpe?g|png|gif|webp|svg|css|js|zip|mp4|mp3)$/i,
  /(^|\/)(wp-content|wp-admin|wp-json|feed|rss|tag|tags|category|categories|author|page)(\/|$)/i,
  /(^|\/)(cart|checkout|account|login|register|signin|sign-in|search)(\/|$)/i,
  /(^|\/)(privacy|cookie|cookies|terms|gdpr|legal)(\/|$|-)/i,
];

/** The host without "www.", so a site and its www twin count as one. */
function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

/** Same site as the homepage: same scheme family and host (or its www twin). */
export function sameSite(candidate: string, homepage: string): boolean {
  try {
    const a = new URL(candidate);
    const b = new URL(homepage);
    return (a.protocol === "https:" || a.protocol === "http:") && bareHost(a) === bareHost(b);
  } catch {
    return false;
  }
}

/** A cart, a login, a legal page, a file or an archive. */
function neverRead(url: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname).toLowerCase().replace(/\/+$/, "");
  } catch {
    return true;
  }
  return SKIP.some((pattern) => pattern.test(path)) || utilityPage(url);
}

/**
 * What kind of page an address is, from its path; null when it is none of
 * them. `language`: the site's own, for words that differ by language.
 */
export function roleOf(url: string, language?: string | null): PageRole | null {
  if (neverRead(url)) return null;
  const segments = addressFolders(url);
  if (segments.length === 0) return null;
  // A post under a blog section: /blog/<slug> (not /blog itself, which is a list).
  if (segments.length >= 2 && pageKinds(segments[0], language)[0] === "blog") return "blog";
  // A dated post: /2026/05/<slug>.
  if (segments.length >= 3 && /^\d{4}$/.test(segments[0]) && /^\d{1,2}$/.test(segments[1])) return "blog";
  // Pages are judged by their first two levels: /services/wedding-film is a service page.
  for (const segment of segments.slice(0, 2)) {
    const parts = segment.split(/[-_]/);
    const roles = new Set(
      [segment, ...parts].flatMap((word) =>
        pageKinds(word, language)
          .filter((kind) => word === segment || parts.length <= SHORT_WORDS || !SHORT_ONLY.has(kind))
          .map((kind) => ROLE_OF_KIND[kind]),
      ),
    );
    const role = ROLE_ORDER.find((candidate) => candidate !== "blog" && roles.has(candidate));
    if (role) return role;
  }
  return null;
}

/** Strips query and fragment, so one page is one address. */
function canonical(url: string): string | null {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.search = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Why the addresses a site gave were read or not: numbers only, for the run's log and the pipeline events. */
export type ReadCounts = {
  /** Different addresses found, the homepage apart. */
  discovered: number;
  fromSitemap: number;
  offSite: number;
  /** Carts, logins, legal pages, files and archives. */
  refused: number;
  /** Addresses that do not say what the page is. */
  unnamed: number;
  overLimit: number;
  picked: number;
  read: number;
  /** Picked, and not read: the site refused us, did not answer, gave no text, sent us elsewhere, or the time was up. */
  blocked: number;
  failed: number;
  thin: number;
  moved: number;
  notStarted: number;
  shop: boolean;
  /** The needed kinds no page was read for, for example "pricing,contact". */
  missing: string;
};

type Picked = { url: string; role: PageRole };
type Choice = { picked: Picked[]; counts: Pick<ReadCounts, "discovered" | "offSite" | "refused" | "unnamed" | "overLimit"> };

function chooseKeyPages(candidates: string[], homepage: string, options: { max?: number; language?: string | null; site?: ShopSite | null } = {}): Choice {
  const shop = options.site?.shop ? options.site : null;
  const max = options.max ?? (shop ? SHOP_MAX_PAGES : MAX_PAGES);
  const limits = shop ? SHOP_LIMITS : ROLE_LIMITS;
  const counts: Choice["counts"] = { discovered: 0, offSite: 0, refused: 0, unnamed: 0, overLimit: 0 };
  const home = canonical(homepage);
  const byRole = new Map<PageRole, string[]>();
  const seen = new Set<string>();
  for (const raw of candidates) {
    const url = canonical(raw);
    if (!url || url === home || seen.has(url)) continue;
    seen.add(url);
    counts.discovered += 1;
    if (!sameSite(url, homepage) || !isPublicWebsiteUrl(url)) {
      counts.offSite += 1;
      continue;
    }
    const role = (shop ? shopPage(url, shop) : null) ?? roleOf(url, options.language);
    if (!role) {
      counts[neverRead(url) ? "refused" : "unnamed"] += 1;
      continue;
    }
    const list = byRole.get(role) ?? [];
    if (list.length < limits[role]) list.push(url);
    else counts.overLimit += 1;
    byRole.set(role, list);
  }
  const picked: Picked[] = [];
  // One of each kind first, then the rest, so ten blog posts never crowd out the About page.
  for (let round = 0; round < Math.max(...Object.values(limits)) && picked.length < max; round++) {
    for (const role of ROLE_ORDER) {
      const url = byRole.get(role)?.[round];
      if (!url) continue;
      if (picked.length < max) picked.push({ url, role });
      else counts.overLimit += 1;
    }
  }
  return { picked, counts };
}

/**
 * The key pages to read, from candidate addresses (homepage links first,
 * then the sitemap's): same site, not the homepage, at most ROLE_LIMITS of
 * each kind and MAX_PAGES in all, filled kind by kind in ROLE_ORDER.
 */
export function pickKeyPages(candidates: string[], homepage: string, max = MAX_PAGES): Picked[] {
  return chooseKeyPages(candidates, homepage, { max }).picked;
}

/** Why nothing but the homepage was read, as one fixed word. */
export function onlyHomepageReason(counts: ReadCounts): "no_links" | "no_known_pages" | "blocked" | "not_answering" | "no_text" | "out_of_time" {
  if (counts.discovered === 0) return "no_links";
  if (counts.picked === 0) return "no_known_pages";
  if (counts.blocked > 0) return "blocked";
  if (counts.failed > 0) return "not_answering";
  return counts.thin + counts.moved > 0 ? "no_text" : "out_of_time";
}

export type ReadSiteDeps = {
  fetchPage?: (url: string) => Promise<PageSnapshot>;
  sitemapUrls?: (homepage: string) => Promise<string[]>;
  now?: () => number;
  /** The wider reading that comes with the safer article writer (see the top of this file). */
  wide?: boolean;
};

async function sitemapUrls(homepage: string): Promise<string[]> {
  const found = await findLinkTargets(homepage);
  return found.ok ? found.pages.map((page) => page.url) : [];
}

/**
 * The homepage and up to MAX_PAGES key pages, each with its address and its
 * text, homepage first. Never throws: a page that cannot be read is left out.
 */
export async function readKeyPages(homepage: PageSnapshot, deps: ReadSiteDeps = {}): Promise<SitePage[]> {
  return (await readSite(homepage, deps)).pages;
}

/** readKeyPages, with what became of every address it found. */
export async function readSite(homepage: PageSnapshot, deps: ReadSiteDeps = {}): Promise<{ pages: SitePage[]; counts: ReadCounts }> {
  const fetchPage = deps.fetchPage ?? ((url: string) => fetchHomepage(url, isPublicWebsiteUrl));
  const now = deps.now ?? Date.now;
  const language = homepage.lang;

  const choose = (urls: string[]) => {
    const site = deps.wide ? shopSite(urls, homepage.platformSignals) : null;
    return { ...chooseKeyPages(urls, homepage.finalUrl, { language, site }), shop: site?.shop ?? false };
  };
  let candidates = homepage.internalUrls;
  let choice = choose(candidates);
  let fromSitemap = 0;
  const lacks = (roles: PageRole[]) => roles.filter((role) => !choice.picked.some((page) => page.role === role));
  if (choice.picked.length < SITEMAP_BELOW || (deps.wide && lacks(NEEDED_ROLES).length > 0)) {
    const listed = await (deps.sitemapUrls ?? sitemapUrls)(homepage.finalUrl).catch(() => [] as string[]);
    fromSitemap = listed.length;
    candidates = [...candidates, ...listed];
    choice = choose(candidates);
  }
  const { picked } = choice;
  // Counted from here: a slow sitemap used to take the time of every page.
  const started = now();

  const pages: SitePage[] = [
    { url: homepage.finalUrl, role: "home", title: homepage.title, text: homepage.text.slice(0, TOTAL_CHARS) },
  ];
  type Fate = "read" | "blocked" | "failed" | "thin" | "moved" | "notStarted";
  const read: (SitePage | null)[] = new Array(picked.length).fill(null);
  const fates: Fate[] = new Array(picked.length).fill("notStarted");
  const again: number[] = [];
  const readOne = async (index: number, mayRetry: boolean) => {
    const { url, role } = picked[index];
    try {
      const page = await fetchPage(url);
      // Redirected off the site (or to its homepage): not a key page of this site.
      if (!sameSite(page.finalUrl, homepage.finalUrl) || canonical(page.finalUrl) === canonical(homepage.finalUrl)) {
        fates[index] = "moved";
        return;
      }
      const text = page.text.slice(0, role === "category" || role === "product" ? SHOP_PAGE_CHARS : PAGE_CHARS);
      if (text.trim().length < 40 || (deps.wide && snapshotProblem(page) === "blocked")) {
        fates[index] = "thin";
        return;
      }
      fates[index] = "read";
      read[index] = { url: page.finalUrl, role, title: page.title, text };
    } catch (error) {
      // A page that fails is skipped; the analysis goes on with what it has.
      fates[index] = readProblemOf(error) === "blocked" ? "blocked" : "failed";
      if (mayRetry && isTransient(error)) again.push(index);
    }
  };
  const readAll = async (queue: number[], mayRetry: boolean) => {
    const worker = async () => {
      while (queue.length > 0 && now() - started < DEADLINE_MS) await readOne(queue.shift() as number, mayRetry);
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  };
  await readAll(picked.map((_, index) => index), deps.wide === true);
  if (again.length > 0) await readAll(again.splice(0), false);

  let total = pages[0].text.length;
  const urls = new Set([canonical(pages[0].url)]);
  for (const page of read) {
    if (!page || urls.has(canonical(page.url))) continue;
    const room = TOTAL_CHARS - total;
    if (room < 200) break;
    const text = page.text.slice(0, room);
    pages.push({ ...page, text });
    urls.add(canonical(page.url));
    total += text.length;
  }
  const fate = (name: Fate) => fates.filter((value) => value === name).length;
  return {
    pages,
    counts: {
      ...choice.counts,
      fromSitemap,
      picked: picked.length,
      read: fate("read"),
      blocked: fate("blocked"),
      failed: fate("failed"),
      thin: fate("thin"),
      moved: fate("moved"),
      notStarted: fate("notStarted"),
      shop: choice.shop,
      missing: NEEDED_ROLES.filter((role) => !pages.some((page) => page.role === role)).join(","),
    },
  };
}
