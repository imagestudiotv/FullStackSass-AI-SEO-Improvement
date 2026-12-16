/**
 * What a website's articles are doing, in one short line for Admin → Websites
 * (client, 2026-12-05: pyrexxai.com's first article was ready 10 minutes after
 * sign-up, but the list showed only "1" and "Not connected", which read as
 * "nothing happened").
 */

export type ArticleStateInput = {
  articleCount: number;
  articlesLive: number;
  articlesHeld: number;
  firstReadyAt: Date | null;
  createdAt: Date;
  /** lib/admin/website-cms.ts cmsConnectionSql: "none" when nothing can publish. */
  cms: string;
};

/**
 * "1 written, 1 deleted": said only where articles were deleted, as the count
 * beside it has them no more and a website whose only article was deleted
 * read as one RepGet never wrote for (December 2026). `written` counts the
 * deleted ones too.
 */
export function deletedLine(input: { articlesWritten: number; articlesDeleted: number }): string | null {
  if (input.articlesDeleted <= 0) return null;
  return `${input.articlesWritten + input.articlesDeleted} written, ${input.articlesDeleted} deleted`;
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
  if (input.articleCount === 0) return [];
  const lines: string[] = [];
  if (input.firstReadyAt) {
    lines.push(`First ready in ${waitText(input.firstReadyAt.getTime() - input.createdAt.getTime())}`);
  }
  const ready = Math.max(0, input.articleCount - input.articlesLive - input.articlesHeld);
  const parts: string[] = [];
  if (input.articlesLive > 0) parts.push(`${input.articlesLive} live`);
  if (ready > 0) parts.push(`${ready} ready`);
  if (input.articlesHeld > 0) parts.push(`${input.articlesHeld} with the team`);
  if (parts.length > 0) lines.push(parts.join(" · "));
  if (ready > 0 && input.articlesLive === 0 && input.cms === "none") lines.push("Not published: no CMS connected");
  return lines;
}
