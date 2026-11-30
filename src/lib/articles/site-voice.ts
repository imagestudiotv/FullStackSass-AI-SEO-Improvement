import { load } from "cheerio";
import { and, desc, eq, isNotNull, or, sql } from "drizzle-orm";

import type { StyleExample } from "./voice-prompt";
import { inScope, siteScope } from "@/lib/articles/link-guard";
import { fetchWithinScope, type VerifyDeps } from "@/lib/articles/link-verify";
import { db } from "@/lib/db";
import { articles, brandVoice, publishLogs, sitePosts, websites } from "@/lib/db/schema";

/**
 * The site's own voice (quality plan, Step 3.3): two or three short excerpts
 * of posts the business wrote itself, given to the writer as style examples.
 *
 * Where they come from, cheapest first, nothing new stored:
 *  - the example articles the customer named ("An article the customer is
 *    happy with": brand voice and article settings);
 *  - the site's own posts RepGet already knows from its WordPress inventory
 *    (site_posts, lib/sites/inventory.ts), newest first, in the article's
 *    language, never one RepGet wrote.
 *
 * Bounded: at most MAX_FETCHES pages, each through the SSRF-safe, same-site
 * fetch the link checks use (8 s, 256 KB), and only on the website's own
 * address. Anything that fails is skipped; none found means no examples, and
 * the article is written without them. Only for websites on the quality
 * switch (lib/quality/switch.ts).
 */

export type { StyleExample };

export const MAX_EXAMPLES = 3;
const MAX_FETCHES = 5;
const MAX_PAGE_BYTES = 256 * 1024;
/** An excerpt: a few paragraphs, enough to hear the voice, cheap to send. */
const MIN_EXCERPT = 250;
const MAX_EXCERPT = 900;

/** The site's language as the inventory records it ("it"), from the website's language name. */
const LANGUAGE_CODES: Record<string, string> = {
  English: "en", Spanish: "es", French: "fr", Italian: "it", German: "de", Portuguese: "pt", Dutch: "nl", Polish: "pl", Romanian: "ro",
};

/**
 * The opening prose of a post: its paragraphs of real sentences, in order,
 * from the article body when the page marks one. Navigation, footers, forms
 * and link lists are not the voice. Null when the page has too little prose.
 */
export function voiceExcerpt(html: string): string | null {
  const $ = load(html);
  $("script, style, noscript, nav, header, footer, aside, form, figure, .sharedaddy, .comments-area, #comments").remove();
  const body = [".entry-content", "article .post-content", "article", "main", "body"].map((selector) => $(selector).first()).find((node) => node.length > 0);
  if (!body) return null;
  let excerpt = "";
  for (const el of body.find("p").toArray()) {
    const paragraph = $(el);
    const text = paragraph.text().replace(/\s+/g, " ").trim();
    const linked = paragraph.find("a").text().length;
    // A sentence, not a caption, a button or a list of links.
    if (text.length < 80 || linked > text.length / 3 || !/[.!?…]/.test(text)) continue;
    excerpt = excerpt ? `${excerpt}\n\n${text}` : text;
    if (excerpt.length >= MAX_EXCERPT) break;
  }
  if (excerpt.length < MIN_EXCERPT) return null;
  if (excerpt.length <= MAX_EXCERPT) return excerpt;
  // Cut at the last full sentence inside the limit.
  const cut = excerpt.slice(0, MAX_EXCERPT);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf(".\n"));
  return end >= MIN_EXCERPT ? cut.slice(0, end + 1) : cut;
}

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** Pages worth reading for the site's voice, in order: the customer's own choices, then its newest posts. */
export async function voiceCandidates(websiteId: string): Promise<{ scope: ReturnType<typeof siteScope>; urls: string[] } | null> {
  const [site] = await db
    .select({ url: websites.url, domain: websites.domain, language: websites.language, siteLanguages: websites.siteLanguages, exampleArticleUrl: websites.exampleArticleUrl })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return null;
  let scope: ReturnType<typeof siteScope>;
  try {
    scope = siteScope({ url: site.url, domain: site.domain });
  } catch {
    return null;
  }
  const [voice] = await db.select({ urls: brandVoice.exampleArticleUrls }).from(brandVoice).where(eq(brandVoice.websiteId, websiteId)).limit(1);
  const chosen = [...stringList(voice?.urls), ...(site.exampleArticleUrl ? [site.exampleArticleUrl] : [])];

  // Posts RepGet delivered are its own writing, not the site's voice.
  const ours = await db
    .select({ url: articles.publishedUrl, remoteUrl: publishLogs.remoteUrl, remoteId: publishLogs.remoteId })
    .from(articles)
    .leftJoin(publishLogs, eq(publishLogs.articleId, articles.id))
    .where(and(eq(articles.websiteId, websiteId), or(isNotNull(articles.publishedUrl), isNotNull(publishLogs.remoteId))));
  const ourUrls = new Set(ours.flatMap((row) => [row.url, row.remoteUrl]).filter((url): url is string => Boolean(url)));
  const ourIds = new Set(ours.map((row) => Number(row.remoteId)).filter((id) => Number.isInteger(id) && id > 0));

  const languages = site.siteLanguages ?? [];
  const code = languages.length ? (LANGUAGE_CODES[site.language ?? ""] ?? languages[0]) : null;
  const posts = await db
    .select({ url: sitePosts.url, remoteId: sitePosts.remoteId })
    .from(sitePosts)
    .where(and(eq(sitePosts.websiteId, websiteId), code ? or(eq(sitePosts.language, code), sql`${sitePosts.language} is null`) : undefined))
    .orderBy(desc(sql`coalesce(${sitePosts.publishedAt}, ${sitePosts.createdAt})`))
    .limit(20);
  const own = posts.filter((post) => !ourUrls.has(post.url) && !ourIds.has(post.remoteId)).map((post) => post.url);

  const urls = [...new Set([...chosen, ...own])].filter((url) => inScope(url, scope) && !ourUrls.has(url));
  return { scope, urls };
}

/** Up to MAX_EXAMPLES excerpts of the site's own posts; empty when none can be read. Never throws. */
export async function siteVoiceExamples(websiteId: string, deps: VerifyDeps = {}): Promise<StyleExample[]> {
  let candidates: Awaited<ReturnType<typeof voiceCandidates>>;
  try {
    candidates = await voiceCandidates(websiteId);
  } catch {
    return [];
  }
  if (!candidates) return [];
  const examples: StyleExample[] = [];
  for (const url of candidates.urls.slice(0, MAX_FETCHES)) {
    if (examples.length >= MAX_EXAMPLES) break;
    try {
      const page = await fetchWithinScope(url, candidates.scope, { maxBytes: MAX_PAGE_BYTES, readBody: (type) => /html/i.test(type) }, deps);
      if (!page.ok || !page.body) continue;
      const text = voiceExcerpt(page.body);
      if (text && !examples.some((example) => example.text === text)) examples.push({ url: page.finalUrl, text });
    } catch {
      // One unreadable page is skipped, never the article.
    }
  }
  return examples;
}
