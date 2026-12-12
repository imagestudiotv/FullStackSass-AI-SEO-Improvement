/**
 * Backlink matching v2: quality signals of a website, and the rule for
 * whether it may take part in v2 matching. Pure - the facts are read by
 * lib/backlinks/v2/profiles.ts.
 */

/** What profiles.ts stores in backlink_site_profiles.quality. */
export type SiteQuality = {
  /** DataForSEO Rank 0-100 (lib/authority/metric.ts), the authority proxy; null when not collected. */
  authority: number | null;
  /** Search clicks + analytics sessions over the last 28 days (site_daily_metrics); null when the site has no such data. */
  traffic28d: number | null;
  /** Crawled pages that answered 200. */
  pages: number;
  /** Posts in the WordPress inventory (site_posts). */
  inventoryPosts: number;
  /** Share of crawled pages under THIN_WORDS words; null with no crawled pages. */
  thinShare: number | null;
  /** Average words per crawled page; null with none. */
  avgWords: number | null;
  /** Average headings per crawled page; null with none. */
  avgHeadings: number | null;
  /** Share of crawled pages with a meta description; null with none. */
  metaShare: number | null;
  /** Spam words found in titles, H1s, headings and meta descriptions. */
  spamHits: number;
  /** Which ones (at most 5), for the administrator. */
  spamTerms: string[];
  /**
   * Outbound-link spam: Partner Network links this website hosted over the
   * last 90 days per article of its that went live in that time. A site that
   * carries several partner links in every article is what a link farm looks
   * like. Null when nothing went live in that time.
   */
  outboundPerArticle: number | null;
  /** RepGet articles of this website that went live (articles.first_live_at). */
  liveArticles: number;
  /** How the website is connected to RepGet. */
  connection: "plugin" | "cms" | "none";
  /** When that connection was last seen working (ISO); null when never. */
  connectionSeenAt: string | null;
  /** Newest of: connection seen, an article live, a crawl (ISO); null when none. */
  lastActivityAt: string | null;
  /** Share of this website's hosted partner links that are still on the page (live / live + missing); null with none. */
  keptRatio: number | null;
};

/** A page under this many words is thin. */
export const THIN_WORDS = 300;

/**
 * Words that mark a website as spam or as a market no partner should be
 * linked from. Matched as whole words in titles, H1s, headings and meta
 * descriptions - never in body text, where an article may discuss them.
 */
export const SPAM_WORDS = [
  "casino", "casinos", "betting", "bet365", "slots", "poker", "gambling", "viagra", "cialis", "porn", "porno", "xxx",
  "escort", "escorts", "replica", "replicas", "payday", "keygen", "torrent", "torrents", "nulled",
];

const SPAM_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(${SPAM_WORDS.join("|")})(?![\\p{L}\\p{N}])`, "giu");

/** The spam words in a set of texts: how many hits, and which words (at most 5). */
export function spamWords(texts: readonly (string | null | undefined)[]): { hits: number; terms: string[] } {
  let hits = 0;
  const found = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(SPAM_PATTERN)) {
      hits += 1;
      found.add(match[1].toLowerCase());
    }
  }
  return { hits, terms: [...found].sort().slice(0, 5) };
}

/* ------------------------------------------------------------------------ */
/* Eligibility                                                              */
/* ------------------------------------------------------------------------ */

/** Crawled (or inventory) pages a website needs: fewer is too small a site to vouch for anyone. */
export const MIN_INDEXED_PAGES = 10;
/** The RepGet plugin / CMS connection must have been seen within this many days. */
export const CONNECTION_FRESH_DAYS = 30;
/** Articles that actually went live. */
export const MIN_LIVE_ARTICLES = 1;
/** Spam-word hits at or above this make a site spammy. */
export const MAX_SPAM_HITS = 3;
/** More than this share of thin pages is a thin site. */
export const MAX_THIN_SHARE = 0.8;
/** More partner links than this per live article (90 days) is a link farm. */
export const MAX_OUTBOUND_PER_ARTICLE = 3;

export type EligibilityReason =
  | "not_connected"
  | "connection_stale"
  | "too_few_pages"
  | "no_live_articles"
  | "spam_words"
  | "thin_content"
  | "link_farm";

/** For the admin screens (English, like the rest of the admin). */
export const ELIGIBILITY_TEXT: Record<EligibilityReason, string> = {
  not_connected: "Not connected to RepGet (no plugin or CMS connection)",
  connection_stale: `Connection not seen in the last ${CONNECTION_FRESH_DAYS} days`,
  too_few_pages: `Fewer than ${MIN_INDEXED_PAGES} indexed pages`,
  no_live_articles: "No article has gone live yet",
  spam_words: "Spam words in its titles or headings",
  thin_content: `Mostly thin pages (under ${THIN_WORDS} words)`,
  link_farm: `More than ${MAX_OUTBOUND_PER_ARTICLE} partner links per live article`,
};

const DAY_MS = 86_400_000;

/** Days since an ISO time; null when there is none. */
export function daysSince(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? Math.max(0, (now.getTime() - at) / DAY_MS) : null;
}

/** Whether the website may take part in v2 matching, and every reason it may not. */
export function eligibility(quality: SiteQuality, now: Date = new Date()): { eligible: boolean; reasons: EligibilityReason[] } {
  const reasons: EligibilityReason[] = [];
  if (quality.connection === "none") reasons.push("not_connected");
  else {
    const seen = daysSince(quality.connectionSeenAt, now);
    if (seen === null || seen > CONNECTION_FRESH_DAYS) reasons.push("connection_stale");
  }
  if (Math.max(quality.pages, quality.inventoryPosts) < MIN_INDEXED_PAGES) reasons.push("too_few_pages");
  if (quality.liveArticles < MIN_LIVE_ARTICLES) reasons.push("no_live_articles");
  if (quality.spamHits >= MAX_SPAM_HITS) reasons.push("spam_words");
  if (quality.thinShare !== null && quality.pages >= MIN_INDEXED_PAGES && quality.thinShare > MAX_THIN_SHARE) reasons.push("thin_content");
  if (quality.outboundPerArticle !== null && quality.outboundPerArticle > MAX_OUTBOUND_PER_ARTICLE) reasons.push("link_farm");
  return { eligible: reasons.length === 0, reasons };
}

/** A stored quality object read back defensively (older or partial rows). */
export function readQuality(value: unknown): SiteQuality {
  const q = (value && typeof value === "object" ? value : {}) as Partial<SiteQuality>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    authority: num(q.authority),
    traffic28d: num(q.traffic28d),
    pages: num(q.pages) ?? 0,
    inventoryPosts: num(q.inventoryPosts) ?? 0,
    thinShare: num(q.thinShare),
    avgWords: num(q.avgWords),
    avgHeadings: num(q.avgHeadings),
    metaShare: num(q.metaShare),
    spamHits: num(q.spamHits) ?? 0,
    spamTerms: Array.isArray(q.spamTerms) ? q.spamTerms.filter((t): t is string => typeof t === "string") : [],
    outboundPerArticle: num(q.outboundPerArticle),
    liveArticles: num(q.liveArticles) ?? 0,
    connection: q.connection === "plugin" || q.connection === "cms" ? q.connection : "none",
    connectionSeenAt: str(q.connectionSeenAt),
    lastActivityAt: str(q.lastActivityAt),
    keptRatio: num(q.keptRatio),
  };
}
