/**
 * RepGet Impact's fixed lists and limits (docs/impact.md). Pure and
 * browser-safe: the report, the jobs, the database checks and the tests read
 * these. The names and colours are the design's (RepGet-Impact-v11).
 */

/** platform_controls key: ON opens /impact/* and /network/impact to everybody. A missing row is OFF: administrators only. */
export const IMPACT_CONTROL_KEY = "impact_public";

/** Where a publication was made. "network" is RepGet Network; "article" is press and is never added to the social numbers. */
export const IMPACT_CHANNELS = [
  "instagram",
  "youtube",
  "facebook",
  "tiktok",
  "network",
  "linkedin",
  "pinterest",
  "x",
  "threads",
  "reddit",
  "quora",
  "bluesky",
  "google_business",
  "article",
  "other",
] as const;
export type ImpactChannel = (typeof IMPACT_CHANNELS)[number];

/**
 * Channels no longer offered (Daniel, 22 Dec 2026: Google Business Profile,
 * nothing can read its numbers). A project that already has rows or a
 * commitment on one keeps seeing it, so nothing saved is lost; new Google
 * Maps links go to "other".
 */
export const RETIRED_CHANNELS: readonly ImpactChannel[] = ["google_business"];

/** The channels to choose from: all but the retired ones, unless one of `kept` is. */
export const offeredChannels = (kept: readonly (string | null | undefined)[] = []): ImpactChannel[] => IMPACT_CHANNELS.filter((channel) => !RETIRED_CHANNELS.includes(channel) || kept.includes(channel));

/** The channel's name, symbol and colour. Brand names are the same in every language; "article" and "other" are named by the copy. */
export const CHANNEL_LOOK: Record<ImpactChannel, { name: string; symbol: string; colour: string }> = {
  instagram: { name: "Instagram", symbol: "◎", colour: "linear-gradient(135deg,#8324da,#f52669,#ffa420)" },
  youtube: { name: "YouTube", symbol: "▶", colour: "#f10c20" },
  facebook: { name: "Facebook", symbol: "f", colour: "#1877f2" },
  tiktok: { name: "TikTok", symbol: "♪", colour: "#141419" },
  network: { name: "RepGet Network", symbol: "R", colour: "#fc5617" },
  linkedin: { name: "LinkedIn", symbol: "in", colour: "#1266aa" },
  pinterest: { name: "Pinterest", symbol: "P", colour: "#cb1128" },
  x: { name: "X", symbol: "𝕏", colour: "#141419" },
  threads: { name: "Threads", symbol: "@", colour: "#141419" },
  reddit: { name: "Reddit", symbol: "r", colour: "#fa480e" },
  quora: { name: "Quora", symbol: "Q", colour: "#ac2422" },
  bluesky: { name: "Bluesky", symbol: "B", colour: "#0881fe" },
  google_business: { name: "Google Business Profile", symbol: "G", colour: "#3978d7" },
  article: { name: "Article", symbol: "▤", colour: "#67748a" },
  other: { name: "Other", symbol: "●", colour: "#65748a" },
};

/**
 * What a publication is to the project: the project's own; an independent
 * mention; a repost of one of its publications; a contributor's original
 * post; a paid or agreed partner placement; not said.
 */
export const IMPACT_RELATIONSHIPS = ["owned", "mention", "repost", "contributor", "placement", "unclassified"] as const;
export type ImpactRelationship = (typeof IMPACT_RELATIONSHIPS)[number];

/** "External": made by somebody else, without being paid for. Partner placements are left out. */
export const EXTERNAL_RELATIONSHIPS: readonly ImpactRelationship[] = ["mention", "repost", "contributor"];

/**
 * Who counted: RepGet (automatic), a person (manual), YouTube's own counter
 * (youtube, round 2), or the platform through the customer's account
 * connected on bundle.social (connected: Instagram, 21 Dec 2026; 0134).
 */
export const IMPACT_SOURCES = ["automatic", "manual", "youtube", "connected"] as const;
export type ImpactSource = (typeof IMPACT_SOURCES)[number];

export const IMPACT_APPROVALS = ["pending", "approved", "hidden"] as const;
export type ImpactApproval = (typeof IMPACT_APPROVALS)[number];

/** A publisher brief: a story idea, an agreed placement, or an article that should name its source. */
export const IMPACT_BRIEF_KINDS = ["pitch", "placement", "follow_up"] as const;
export type ImpactBriefKind = (typeof IMPACT_BRIEF_KINDS)[number];

export const IMPACT_BRIEF_STAGES = ["draft", "ready", "recorded"] as const;
export type ImpactBriefStage = (typeof IMPACT_BRIEF_STAGES)[number];

/** The longest texts a project keeps (characters). */
export const TEXT_MAX = { name: 160, subtitle: 200, preparedBy: 160, publisher: 120, handle: 120, title: 220, url: 2000, summary: 1000, note: 1500, audience: 200, body: 5000 } as const;

/** The highest number a field takes. */
export const COUNT_MAX = 999_999_999_999;

/** Links in one paste, publications entered by hand in one project, and briefs in one project. */
export const LINKS_PER_PASTE = 50;
export const PUBLICATIONS_MAX = 1000;
export const BRIEFS_MAX = 100;

export const IMPACT_VISIBILITIES = ["private", "public"] as const;
export type ImpactVisibility = (typeof IMPACT_VISIBILITIES)[number];

/** The report's sections, in the design's order; the key is the ?section= value. */
export const REPORT_SECTIONS = ["overview", "external", "publications", "press", "network", "sources"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

/** One report reads at most this many Network posts of its topic, the newest first. */
export const NETWORK_POSTS_MAX = 500;

/** /network/impact: reports per page. */
export const IMPACT_LIST_PAGE_SIZE = 12;

/** Addresses under /impact that pages take or will take (round 2), so no project may. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set(["admin", "api", "check", "dashboard", "edit", "impact", "network", "new", "pdf", "portfolio", "portfolios", "report", "reports", "sample", "settings", "verify"]);

/** The same rule as the database's check. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
