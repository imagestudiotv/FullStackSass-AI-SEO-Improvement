import type { ToolBannerVariant } from "@/lib/i18n/blog-page-blocks";

/**
 * Which version of the tool banner a post shows (Daniel, 2026-12-02,
 * repget-blog-banner.html: "AI citations article" and "General blog posts").
 *
 * THE RULE: a post about AI search - AI crawlers and bots, robots.txt or
 * llms.txt, AI assistants and answers (ChatGPT, Claude, Gemini, Perplexity,
 * AI Overviews), AI citations or visibility, GEO/AEO - shows the RepGet
 * Network (Daniel, 2026-12-08: "the graphic is good, but promote the new
 * network here instead of crawler tool"; it showed the AI Crawler Checker
 * until then). Every other post shows the free website audit.
 *
 * Read from the post's title, primary and secondary keywords and slug, in any
 * of the blog's languages (the words for "AI" there: IA, KI). The same post
 * always shows the same version: no randomness, so the page is the same for
 * every reader and every crawler.
 */

/** Words that make a post an AI-search post. Matched case-insensitively on word boundaries. */
const AI_SEARCH = new RegExp(
  [
    // Crawlers, bots and the files that steer them.
    String.raw`(?:ai|ia|ki)[\s-]*(?:crawler|bot|scraper|rastreador|robot)s?`,
    String.raw`crawlers?\s+(?:ai|ia|ki)`,
    String.raw`rastreadores?\s+de\s+ia`,
    String.raw`robots?\s+d['’]ia`,
    String.raw`gptbot|claudebot|perplexitybot|google-extended|oai-searchbot`,
    String.raw`robots\.txt|llms\.txt`,
    // AI assistants and their answers.
    String.raw`chatgpt|openai|claude|anthropic|gemini|perplexity|llms?`,
    String.raw`ai\s+overviews?|ai\s+mode|sge`,
    String.raw`(?:ai|ia|ki)[\s-]*(?:search|suche|búsqueda|busqueda|recherche|ricerca|answers?|antworten|respuestas|réponses|risposte|assistants?|assistenten|asistentes|assistenti|citations?|citas|citazioni|zitate|visibility|visibilidad|visibilité|visibilità|sichtbarkeit)`,
    String.raw`(?:search|búsqueda|busqueda|recherche|ricerca|assistants?|asistentes|assistenti|réponses|respuestas|risposte|citations?|citas|citazioni)\s+(?:with\s+|de\s+(?:la\s+)?|par\s+|con\s+|dell['’]|d['’]|della\s+)?(?:l['’])?(?:ai|ia|ki)`,
    String.raw`(?:web\s+)?scraping|scrapers?`,
    String.raw`generative\s+engine|answer\s+engine|aeo`,
  ].join("|"),
  "i",
);

/** Word boundaries that also hold next to accented letters and hyphens. */
const BOUNDED = new RegExp(String.raw`(?:^|[^\p{L}\p{N}])(?:${AI_SEARCH.source})(?=$|[^\p{L}\p{N}])`, "iu");

export type BannerPost = {
  title: string;
  slug?: string;
  primaryKeyword?: string | null;
  secondaryKeywords?: string[];
};

export function toolBannerVariant(post: BannerPost): ToolBannerVariant {
  const text = [post.title, post.primaryKeyword ?? "", ...(post.secondaryKeywords ?? []), (post.slug ?? "").replace(/-/g, " ")].join(" \n ");
  return BOUNDED.test(text) ? "network" : "audit";
}
