/**
 * What a website's articles are doing, in one short line for Admin → Websites
 * (client, 2026-12-05: pyrexxai.com's first article was ready 10 minutes after
 * sign-up, but the list showed only "1" and "Not connected", which read as
 * "nothing happened").
 */

/**
 * One state per article (lib/admin/article-facts.ts), in the order the line
 * says them, each with its words. "empty" is a row that has no text and is
 * not being written: nothing to publish.
 */
const FACT_WORDS = {
  live: "live",
  draft: "sent as a draft",
  scheduled: "scheduled on the website",
  offline: "taken off the website",
  unconfirmed: "sent, not confirmed live",
  ready: "ready",
  held: "with the team",
  writing: "being written",
  queued: "queued",
  failed: "failed",
  empty: "without text",
} as const;

export type ArticleFact = keyof typeof FACT_WORDS;
export type ArticleCounts = Record<ArticleFact, number>;

const FACTS = Object.keys(FACT_WORDS) as ArticleFact[];

export function isArticleFact(value: unknown): value is ArticleFact {
  return FACTS.includes(value as ArticleFact);
}

export function emptyArticleCounts(): ArticleCounts {
  return { live: 0, draft: 0, scheduled: 0, offline: 0, unconfirmed: 0, ready: 0, held: 0, writing: 0, queued: 0, failed: 0, empty: 0 };
}

export type ArticleStateInput = {
  counts: ArticleCounts;
  /** The last daily look at the website got no answer. */
  lookupFailed?: boolean;
  firstReadyAt: Date | null;
  createdAt: Date;
  /** lib/admin/website-cms.ts cmsConnectionSql: "none" when nothing can publish. */
  cms: string;
};

/**
 * "1 written, 1 deleted": said only where articles were deleted, as the count
 * beside it has them no more and a website whose only article was deleted
 * read as one RepGet never wrote for (December 2026). `written` counts the
 * deleted ones too. `deletedByTeam`: how many of them the team deleted.
 */
export function deletedLine(input: { articlesWritten: number; articlesDeleted: number; deletedByTeam?: number }): string | null {
  if (input.articlesDeleted <= 0) return null;
  const line = `${input.articlesWritten + input.articlesDeleted} written, ${input.articlesDeleted} deleted`;
  return input.deletedByTeam ? `${line} (${input.deletedByTeam} by the team)` : line;
}

/** "10 min", "3 h", "2 days": how long from a website's sign-up to its first ready article. */
export function waitText(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}

export function articleStateLines(input: ArticleStateInput): string[] {
  const { counts } = input;
  const said = FACTS.filter((fact) => counts[fact] > 0);
  if (said.length === 0) return [];
  const lines: string[] = [];
  if (input.firstReadyAt) {
    lines.push(`First ready in ${waitText(input.firstReadyAt.getTime() - input.createdAt.getTime())}`);
  }
  lines.push(said.map((fact) => `${counts[fact]} ${FACT_WORDS[fact]}`).join(" · "));
  if (counts.ready > 0 && counts.live === 0 && input.cms === "none") lines.push("Not published: no CMS connected");
  // An article the owner may have published by hand since: nobody could look.
  if (input.lookupFailed && counts.draft + counts.scheduled + counts.offline + counts.unconfirmed + counts.ready > 0) {
    lines.push("Live or not is unknown: the website did not answer the last check");
  }
  return lines;
}
