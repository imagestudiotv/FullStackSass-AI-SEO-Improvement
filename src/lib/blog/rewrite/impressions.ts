import { RESERVED_SLUGS } from "@/lib/blog/post-fields";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";

/**
 * Which of RepGet's own blog posts Google shows, for the rewrite tool
 * (Admin -> Blog -> Rewrite posts; Daniel, 2026-12-12: "rewrite posts that
 * get Google impressions").
 *
 * Two sources, the same shape: Search Console's page rows the app already
 * imports when repget.com is connected as one of the workspace's websites
 * (gsc_page_metrics, lib/blog/rewrite/store.ts), or - when it is not - the
 * administrator's own export from Search Console (Performance -> Pages ->
 * Export -> CSV), pasted or uploaded. Either way each row is a page address
 * with its clicks and impressions, matched to a post by its address:
 * /blog/<slug> in English, /<locale>/blog/<slug> in another language.
 *
 * Pure: text and addresses in, numbers per post out.
 */

export type PageRow = { url: string; clicks: number; impressions: number };

export type CsvRead = { rows: PageRow[]; problem: string | null };

export type CsvDelimiter = "," | ";" | "\t";

/**
 * The file's delimiter, from its header line: the one of comma, semicolon and
 * tab found most often outside quotes (Search Console exports commas, but a
 * file saved again from a spreadsheet in Italian or German uses semicolons,
 * whose counts may then hold commas: "1,234").
 */
export function csvDelimiter(header: string): CsvDelimiter {
  const counts: Record<CsvDelimiter, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const char of header) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === "," || char === ";" || char === "\t")) counts[char] += 1;
  }
  return (["\t", ";", ","] as const).reduce((best, next) => (counts[next] > counts[best] ? next : best), "," as CsvDelimiter);
}

/** A CSV line's cells, split on the file's delimiter, with "quoted, cells" and "" for a quote inside one. */
export function csvCells(line: string, delimiter: CsvDelimiter = ","): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      cells.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

/** "1,234", "1.234", "1 234" are all 1234: Search Console exports counts in the account's own format. */
function count(cell: string | undefined): number {
  const digits = String(cell ?? "").replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

/** The most rows read from one export: Search Console exports at most 1,000. */
export const CSV_MAX_ROWS = 5_000;

/**
 * Reads Search Console's "Pages" export: a header with a page column ("Top
 * pages", "Page", "URL" - in any of the languages the export comes in, the
 * column whose cells are addresses) and "Impressions" / "Clicks" columns
 * (found by name in English, Italian, Spanish, French, German and Romanian;
 * else the export's order: page, clicks, impressions).
 */
export function readSearchConsoleCsv(text: string): CsvRead {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return { rows: [], problem: "Paste the CSV of Search Console's Pages report: a header line, then one line per page." };
  const delimiter = csvDelimiter(lines[0]);
  const header = csvCells(lines[0], delimiter).map((cell) => cell.toLowerCase());
  const find = (pattern: RegExp) => header.findIndex((cell) => pattern.test(cell));
  const first = csvCells(lines[1], delimiter);
  let page = first.findIndex((cell) => /^https?:\/\//i.test(cell));
  if (page < 0) page = find(/page|pagin|url|seite|adres/);
  if (page < 0) return { rows: [], problem: "No column of page addresses was found. Export Search Console's Pages report (not Queries) as CSV." };
  let impressions = find(/impre|impr\.|afi[sș]/);
  let clicks = find(/click|clic|klick|cli[cș]/);
  if (impressions < 0 || clicks < 0) {
    // Search Console's own order: page, clicks, impressions, CTR, position.
    clicks = page + 1;
    impressions = page + 2;
  }
  const rows: PageRow[] = [];
  for (const line of lines.slice(1, CSV_MAX_ROWS + 1)) {
    const cells = csvCells(line, delimiter);
    const url = cells[page] ?? "";
    if (!/^https?:\/\//i.test(url)) continue;
    rows.push({ url, clicks: count(cells[clicks]), impressions: count(cells[impressions]) });
  }
  if (rows.length === 0) return { rows, problem: "No page addresses were found in that CSV." };
  return { rows, problem: null };
}

const LOCALE_PREFIXES = new Set<string>(LOCALES.filter((locale) => locale !== DEFAULT_LOCALE));

/** The post an address is, by its path: { locale, slug }, or null for any other page (or another website). */
export function postAddress(url: string, hosts: ReadonlySet<string>): { locale: Locale; slug: string } | null {
  let parsed: URL;
  let parts: string[];
  try {
    parsed = new URL(url);
    // A malformed escape ("%E0%A4%A") is that one address unreadable, not the whole file.
    parts = parsed.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part).toLowerCase());
  } catch {
    return null;
  }
  if (hosts.size > 0 && !hosts.has(parsed.hostname.toLowerCase())) return null;
  const locale = LOCALE_PREFIXES.has(parts[0]) ? (parts.shift() as Locale) : DEFAULT_LOCALE;
  if (parts.length !== 2 || parts[0] !== "blog" || RESERVED_SLUGS.has(parts[1])) return null;
  return { locale, slug: parts[1] };
}

export type PostImpressions = { impressions: number; clicks: number };

/**
 * Impressions and clicks per post id: every row whose address is one of the
 * posts (by language and slug), added up - an address with and without
 * "www", or with a query string, is the same post.
 */
export function impressionsByPost(rows: PageRow[], posts: { id: string; slug: string; locale: string }[], hosts: ReadonlySet<string>): Map<string, PostImpressions> {
  const byAddress = new Map(posts.map((post) => [`${post.locale}/${post.slug.toLowerCase()}`, post.id]));
  const totals = new Map<string, PostImpressions>();
  for (const row of rows) {
    const address = postAddress(row.url, hosts);
    if (!address) continue;
    const id = byAddress.get(`${address.locale}/${address.slug}`);
    if (!id) continue;
    const total = totals.get(id) ?? { impressions: 0, clicks: 0 };
    total.impressions += row.impressions;
    total.clicks += row.clicks;
    totals.set(id, total);
  }
  return totals;
}
