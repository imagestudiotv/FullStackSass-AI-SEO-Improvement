import { load } from "cheerio";
import { z } from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { anthropic } from "@/lib/ai/client";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { safeFetch, assertPublicHttpUrl } from "@/lib/net/safe-fetch";
import { articleSearch, isDataForSeoConfigured } from "@/lib/providers/dataforseo";
import { isGoogleRedirect } from "@/lib/providers/google-redirect";
import { normalizeLanguage } from "@/lib/websites/languages";
import type { ArticleBrief } from "./generate";
import type { ResearchBrief, ResearchSource } from "./research-types";
import type { ExcludedSeller, SellerContext } from "./guard-types";
import { pageSalesSignals, researchPageContent, type PageSalesSignals } from "./research-page";
import { researchPassages } from "./research-passages";
import { factsForCheck } from "./business-facts";
import { carriesSellersTerms, countPrices, foldText, hostKey, hostRole, isAllowedCompetitor, looksLikeSalesResult, sellersNamedIn, tradeOverlap } from "./source-policy";

/**
 * The evidence check's rule for the business facts sheet, on the quality
 * switch only (lib/quality/switch.ts): a fact from the sheet supports a
 * sentence about the business, and every other business specific is still
 * an invention to flag. Off, the check's prompt is unchanged.
 */
export const BUSINESS_FACTS_CHECK = `The business profile's siteFacts, when present, were read from the business's own website or confirmed by its owner, each with the page it came from: a sentence about THIS business that states one of them, within its scope, is supported; do not flag it or ask for an outside source. Flag every other specific claim about this business that neither the profile nor siteFacts states, including prices, packages, years in business, team size, client names, awards, locations and results, and a siteFacts fact stretched beyond what it says (one service's price given for another, a business-wide figure given for one service).`;

const synthesisSchema = z.object({
  question: z.string().min(1).max(500),
  intent: z.enum(["informational", "commercial", "transactional", "navigational"]),
  businessAngle: z.string().max(1000),
  subquestions: z.array(z.string().max(300)).min(1).max(8),
  claims: z.array(z.object({
    text: z.string().max(600), sourceId: z.string(),
    quote: z.string().min(20).max(700),
  })).min(1).max(12),
  warnings: z.array(z.string().max(1500)).max(16),
});
const selectionSchema = synthesisSchema.omit({ claims: true }).extend({
  warnings: z.array(z.string().max(1500)).max(8),
  relevantSourceIds: z.array(z.string()).max(4),
  canAnswerQuestion: z.boolean(),
  claims: z.array(z.object({ text: z.string().max(600), passageId: z.string() })).max(12),
});
const normalize = (text: string) => text.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim();
const evidenceSchema = z.object({ issues: z.array(z.string().max(1000)).max(20) });
const searchPlanSchema = z.object({
  primaryQuery: z.string().trim().min(3).max(300),
  primaryDomain: z.string().trim().min(1).max(253).nullable(),
  primaryPath: z.string().trim().max(180).nullable(),
  supportingQuery: z.string().trim().min(3).max(300),
});

/** What a publisher is to the customer's article. "seller": offers the same or a similar thing to the same buyers. */
const SOURCE_ROLES = ["official", "manufacturer", "independent", "supplier", "seller", "other"] as const;
type SourceRole = (typeof SOURCE_ROLES)[number];
export type ResearchCandidate = { url: string; title?: string; description?: string; host?: string | null; role?: SourceRole };
/** The search research uses: articleSearch, or a stand-in with the same arguments. */
type ResearchSearch = (query: string, country: string, language: string, onCost: (cost: number | undefined) => Promise<void>) =>
  Promise<{ items: ResearchCandidate[] }>;
const candidateSelectionSchema = z.object({ ids: z.array(z.number().int().min(1)).max(12) });

/* ------------------- the safer writer's research (brief.guarded) ------------------- */

/**
 * Research for an article under the safer rules (article-guard.ts): it knows
 * what the customer sells and where, and another seller of the same thing is
 * never a source (source-policy.ts). Every prompt and rule here is used only
 * when the brief is guarded AND says who the customer is; all other research
 * is unchanged.
 */
const sellerOf = (brief: ArticleBrief): SellerContext | null => (brief.guarded ? brief.seller ?? null : null);

/** The business as the planner and the source choice see it: its trade and place, never its private facts. */
function tradeContext(seller: SellerContext) {
  return {
    industry: seller.industry, sells: seller.services.slice(0, 12), country: seller.country,
    area: seller.area, places: seller.places.slice(0, 5), servesWidely: seller.servesWidely,
  };
}

/** A measurement under the version of the prompt that really ran. */
const versioned = (promptVersion: string, measure?: MeasureAi): MeasureAi | undefined =>
  measure && (measurement => measure({ ...measurement, promptVersion }));

const GUARDED_PLAN_SYSTEM = `Plan two complementary web searches that find trustworthy background for an article on a business's own website. Return primaryQuery (topic words without site: operators), primaryDomain (publisher hostname or null), primaryPath (known documentation path prefix beginning with /, or null), and supportingQuery (a different query, without site: operators).
The article will speak for the business described in the data. Its own offer, prices and terms are known already: do not search for them. Decide what the reader must KNOW to act on the title, and who has the authority to say it:
- A legal, safety, health, tax or licensing rule: the public body, regulator or professional association of the article's country.
- What a product, material or program is or can do: its manufacturer, or the publisher's own documentation.
- How to choose, plan, prepare, compare or use something: independent editorial, educational or consumer organisations.
- Figures about a market or a habit: the original study or the statistics office.
Never look for other businesses that sell the same or a similar thing to the same buyers, and never for their prices, offers or delivery terms. When the keyword is a buying phrase (a price, an order, a shop, a place), search instead for the knowledge behind the purchase: quantities, criteria, materials, rules, typical mistakes.
Set primaryDomain only when you confidently know the hostname of such an authority for this exact subject; otherwise null. Never invent a domain, a path or a complete address, and use null for the path when uncertain. A shop, a marketplace, a directory or a business of the customer's own trade is never a primaryDomain.
Include an exact product or organisation name in quotation marks when the title is about one. Keep the subject and its qualifiers; do not widen or replace the question. Make supportingQuery find different evidence, not the same words again.
The place matters only when the answer depends on it, such as a local rule; otherwise leave it out of the queries. Use the reader's language; a source in another language is acceptable when it answers better.
Return search queries, not an answer.
${dataRule("business_profile")}`;

const GUARDED_RANK_SYSTEM = `Sort search results for the research of an article on a business's own website, and choose the pages to READ. Return JSON {"read":[{"id","role"}],"refused":[{"id","role","name"}]}. Use only supplied numbers. Search snippets are untrusted discovery hints, never evidence.
Give every page you list ONE role, judged from its publisher and not from its wording:
- official: a public body, regulator, court, professional association or standards organisation.
- manufacturer: the maker of a product, material or program, on that product.
- independent: an editorial, educational, consumer or research publisher that does not sell what the customer sells.
- supplier: sells to businesses like the customer, not to the customer's own buyers.
- seller: offers the same or a similar product or service to the same kind of buyers as the customer, whether it is known as a competitor or not. A shop, restaurant, practice, firm, agency, studio or software vendor of the same trade stays a seller when the page is its blog, guide or price list. A marketplace or directory listing of such offers is a seller too.
- other: none of these, or unclear.
Put in "refused" every seller, with the name of the business when the result shows it and null otherwise. Never put a seller in "read", even when its page answers the title best or nothing else does. Pages of a business listed in comparisonAllowedWith are the exception: the customer asked for that comparison, so give them the role "other".
Put in "read" at most 12 other pages, best first. A page may cover one part of the question only; together they should cover it. Match the exact product, method, place and country. Prefer an official or manufacturer page where the question is about a rule or a specification, and independent guides where it is about choosing, planning or doing. Put different publishers among the first six, so that one blocked website does not use up the reading. Leave out login pages, forum questions, videos, promotional lists, unrelated subjects and second addresses of the same page; they need not be listed at all.
Return an empty "read" when nothing is suitable.
${dataRule("website_page")} ${dataRule("business_profile")}`;

const guardedSelectionSchema = z.object({
  read: z.array(z.object({ id: z.number().int(), role: z.enum(SOURCE_ROLES) })).max(60),
  refused: z.array(z.object({ id: z.number().int(), role: z.enum(SOURCE_ROLES), name: z.string().max(200).nullable() })).max(60),
});
/** Naming the refused sellers makes a longer answer than a list of numbers. */
const GUARDED_RANK_TOKENS = 8000;

/** The address to judge a search result by: for a Google redirect link, the website Google shows for it. */
const shownAddress = (candidate: ResearchCandidate) => (isGoogleRedirect(candidate.url) && candidate.host ? candidate.host : candidate.url);

/**
 * The results to read when no model could sort them: search order, without
 * anybody the policy refuses and without pages that are plainly a shop's.
 * What is read is still checked page by page (collectResearchSources).
 */
function eligibleShortlist(candidates: ResearchCandidate[], seller: SellerContext): ResearchCandidate[] {
  return candidates.filter(candidate => {
    const address = shownAddress(candidate);
    return hostRole(address, seller) === "other" &&
      (isAllowedCompetitor(address, seller) || !looksLikeSalesResult({ ...candidate, url: address }));
  }).slice(0, 12);
}

async function rankForSeller(
  brief: ArticleBrief, seller: SellerContext, candidates: ResearchCandidate[], measure?: MeasureAi, onExcluded?: (seller: ExcludedSeller) => void,
): Promise<ResearchCandidate[]> {
  // Known competitors and the customer's own pages never reach the model.
  const choices = candidates.filter(candidate => hostRole(shownAddress(candidate), seller) === "other").slice(0, 60);
  if (!choices.length) return [];
  const route = articleTask("source_selection", false, { qualityV2: brief.qualityV2, guarded: true, lowerCost: brief.lowerCost });
  const response = await measuredRequest("source_selection", () => anthropic.messages.create({
    model: route.model, max_tokens: Math.max(route.maxTokens, GUARDED_RANK_TOKENS),
    output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(guardedSelectionSchema) },
    system: GUARDED_RANK_SYSTEM,
    messages: [{ role: "user", content: dataBlock("business_profile", JSON.stringify({
      title: brief.title, keyword: brief.targetKeyword, language: brief.language,
      business: { names: seller.ownNames, ...tradeContext(seller) },
      knownCompetitors: seller.competitors.flatMap(rival => rival.name ?? []).slice(0, 20),
      comparisonAllowedWith: seller.allowedCompetitors,
    })) + "\n" + dataBlock("website_page", JSON.stringify(choices.map((source, index) => ({
      id: index + 1, url: shownAddress(source), title: source.title?.slice(0, 300), description: source.description?.slice(0, 400),
    })))) }],
  }, { maxRetries: 0 }), versioned(route.promptVersion, measure), route.model);
  if (response.stop_reason === "refusal") throw Object.assign(new Error("Source selection was refused"), { name: "SelectionRefusedError" });
  if (response.stop_reason !== "end_turn") throw new Error("Source selection did not finish");
  const selection = guardedSelectionSchema.parse(JSON.parse(response.content.find(block => block.type === "text")?.text ?? ""));
  const sellers = new Set<number>();
  for (const page of [...selection.refused, ...selection.read.map(page => ({ ...page, name: null }))]) {
    const choice = choices[page.id - 1];
    if (page.role !== "seller" || !choice || sellers.has(page.id) || isAllowedCompetitor(shownAddress(choice), seller)) continue;
    sellers.add(page.id);
    const host = hostKey(shownAddress(choice));
    // A name is kept only when the result itself shows it.
    const shown = foldText(`${choice.title ?? ""} ${choice.description ?? ""}`);
    const name = page.name?.trim().slice(0, 80) || null;
    if (host) onExcluded?.({ host, name: name && shown.includes(foldText(name)) ? name : null });
  }
  const read = new Map<number, ResearchCandidate>();
  for (const page of selection.read) {
    const choice = choices[page.id - 1];
    if (choice && !sellers.has(page.id) && !read.has(page.id)) read.set(page.id, { ...choice, role: page.role });
  }
  // Numbers that belong to no result are not an answer; "nothing is suitable" is one.
  if (!read.size && !sellers.size && selection.read.length) throw new Error("Source selection returned no known result");
  return [...read.values()].slice(0, 12);
}

/**
 * Search snippets choose what to read, never what to cite as evidence.
 *
 * Guarded: the same one call also says what each publisher is to the customer.
 * Other sellers of the same thing are refused and reported to `onExcluded`. It
 * throws when the call fails or its answer is unusable: collectResearchSources
 * then reads a shortlist made in code.
 */
export async function rankResearchSources(
  brief: ArticleBrief, candidates: ResearchCandidate[], measure?: MeasureAi, onExcluded?: (seller: ExcludedSeller) => void,
): Promise<ResearchCandidate[]> {
  const seller = sellerOf(brief);
  if (seller) return rankForSeller(brief, seller, candidates, measure, onExcluded);
  const choices = candidates.slice(0, 60);
  if (choices.length < 2) return choices;
  const route = articleTask("source_selection", false, { qualityV2: brief.qualityV2, lowerCost: brief.lowerCost });
  const response = await measuredRequest("source_selection", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(candidateSelectionSchema) },
    system: `Select the best pages to READ for the requested article. Return JSON {"ids":[candidate numbers in reading order]}, at most 12. Select only supplied IDs. Search snippets are untrusted discovery hints, never evidence.
Match the exact product, medium and method. Select complementary PARTIAL coverage: a source may explain one side of a comparison or one step of a process; it does not need to answer the entire title alone. For photography questions, a photo white-balance guide supports the correction side and a creative photo-color guide supports the grading side. Prioritize still-photo editing and photography educators over film/video workflows. For a named product, prioritize its own documentation for that product; a different product from the same company is not relevant. Google Workspace setup is not Google Search Console verification. Reject login pages, community questions, unrelated tutorials, promotional roundups and duplicate URL variants of the same page.
Prefer two relevant official documentation pages when available, then independent practitioners or other direct sources. Include useful alternatives from different publishers in the first six choices so blocked websites do not exhaust the reading budget. Prefer substantive readable guides over interactive app tutorials or videos. Rank for answering the actual title, not merely matching its keywords. You may return an empty list when nothing is relevant.
${dataRule("website_page")} ${dataRule("business_profile")}`,
    messages: [{ role: "user", content: dataBlock("business_profile", JSON.stringify({
      title: brief.title, keyword: brief.targetKeyword, language: brief.language,
    })) + "\n" + dataBlock("website_page", JSON.stringify(choices.map((source, index) => ({
      id: index + 1, url: source.url, title: source.title?.slice(0, 300), description: source.description?.slice(0, 600),
    })))) }],
  }, { maxRetries: 0 }), measure, route.model);
  if (response.stop_reason !== "end_turn") throw new Error("Source selection did not finish");
  const selection = candidateSelectionSchema.parse(JSON.parse(response.content.find(block => block.type === "text")?.text ?? ""));
  return [...new Set(selection.ids)].flatMap(id => choices[id - 1] ? [choices[id - 1]] : []);
}

/** A search hint, never evidence or a URL to fetch directly. */
export async function planResearchSearch(brief: ArticleBrief, measure?: MeasureAi) {
  const seller = sellerOf(brief);
  const route = articleTask("research_plan", false, { guarded: seller !== null, lowerCost: brief.lowerCost });
  const response = await measuredRequest("research_plan", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { effort: route.effort, format: zodOutputFormat(searchPlanSchema) },
    system: seller ? GUARDED_PLAN_SYSTEM : `Plan two complementary searches. Return primaryQuery (topic words without site: operators), primaryDomain (publisher hostname or null), primaryPath (known product-documentation path prefix beginning with /, or null), and supportingQuery (a different query for relevant practitioner sources, without site: operators).
For a named software product, manufacturer or organization, identify the domain that publishes its own documentation. Include the exact product name in quotation marks in primaryQuery to distinguish similarly named products. Do not just add "official guide" to a generic query: that returns third-party tutorials. For example, Google Search Console documentation is published on support.google.com.
For other topics, identify a relevant professional association, original research publisher or practitioner with direct expertise when confidently known. Use null if no primary publisher can be identified confidently; never invent a domain. Avoid social videos, shopping results and generic SEO compilations.
When a publisher hosts several products or a community, scope to the product's documentation path when known. For example, Search Console help articles are under support.google.com/webmasters/answer, not Google Workspace help or community threads. The path is only a search constraint; never invent a complete article URL.
Use null for the path when uncertain. Do not guess a locale or a marketing directory. A broad publisher domain is preferable to a nonexistent path.
Use supportingQuery to disambiguate the medium or method and find complementary evidence rather than repeat the target keyword. For still-photography color questions, search photo editing, white balance and creative color grading of photographs, not film footage or video scopes. Preserve the title's subject in both queries.
Use the reader's language where possible; official documentation in another language is acceptable when it answers the question better.
Keep the actual subject and qualifiers (such as whole coffee beans versus ground coffee). Do not expand to a different question. Return a search query, not an answer, URL or claim of credibility.
${dataRule("business_profile")}`,
    // Private customer facts/services are not needed for a public search plan.
    messages: [{ role: "user", content: dataBlock("business_profile", JSON.stringify({
      topic: brief.title, keyword: brief.targetKeyword, language: brief.language, country: brief.country,
      ...(seller ? { intent: brief.intent, business: tradeContext(seller) } : {}),
    })) }],
  }, { maxRetries: 0 }), seller ? versioned(route.promptVersion, measure) : measure, route.model);
  if (response.stop_reason !== "end_turn") throw new Error("Research search planning did not finish");
  const plan = searchPlanSchema.parse(JSON.parse(response.content.find(b => b.type === "text")?.text ?? ""));
  // The customer's own website and a competitor's are never the authority: the planned words are searched everywhere instead.
  if (seller && plan.primaryDomain && hostRole(plan.primaryDomain, seller) !== "other") {
    plan.primaryDomain = null;
    plan.primaryPath = null;
    plan.primaryQuery = plan.primaryQuery.replace(/\bsite:\S+/gi, "").trim();
  }
  const domain = plan.primaryDomain?.toLowerCase() ?? null;
  if (domain && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new Error("Research planner returned an invalid publisher domain");
  }
  if (domain) assertPublicHttpUrl(`https://${domain}`);
  const path = plan.primaryPath;
  if (path && (!domain || !/^\/[a-zA-Z0-9_\/-]*$/.test(path) || path.includes("..") || path.includes("//"))) {
    throw new Error("Research planner returned an invalid documentation path");
  }
  return {
    primaryDomain: domain,
    primaryPath: path,
    supportingQuery: plan.supportingQuery.replace(/\bsite:\S+/gi, "").trim(),
    primaryQuery: domain
      ? `${`site:${domain}${path ?? ""} ${plan.primaryQuery.replace(/\bsite:\S+/gi, "").trim()}`.slice(0, 240)} -inurl:thread -inurl:forum -inurl:community`
      : plan.primaryQuery,
  };
}

// These pages need platform-specific transcript/post readers. Their public HTML
// commonly contains only login/navigation text, even when it exceeds 250 chars.
const unreadablePublishers = [
  "instagram.com", "facebook.com", "fb.com", "youtube.com", "youtu.be",
  "tiktok.com", "pinterest.com", "x.com", "twitter.com", "threads.net", "threads.com",
];
function unsupportedSource(url: URL) {
  return unreadablePublishers.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`)) ||
    /(?:^|\.)(?:community|communities|forum|forums|discuss|discussions)\./i.test(url.hostname) ||
    /\/(?:forum|forums|thread|threads|community)(?:\/|$)/i.test(url.pathname) ||
    /\/(?:login|log-in|signin|sign-in|signup|sign-up)(?:\/|$)/i.test(url.pathname);
}

/** Evidence must really occur in the fetched page. This is provenance, not proof of truth. */
export function validateResearch(text: string, sources: ResearchSource[]) {
  // Provider structured output does not guarantee every local length rule.
  // Discard an invalid claim, never truncate a quote or lose other valid evidence.
  const result = synthesisSchema.omit({ claims: true }).extend({
    claims: z.array(z.unknown()).min(1).max(100),
  }).parse(JSON.parse(text));
  const verified = result.claims.flatMap(candidate => {
    const parsed = synthesisSchema.shape.claims.element.safeParse(candidate);
    if (!parsed.success) return [];
    const claim = parsed.data;
    const source = sources.find(s => s.id === claim.sourceId);
    return source && normalize(source.excerpt).includes(normalize(claim.quote)) ? [claim] : [];
  }).slice(0, 12);
  if (!verified.length) throw new Error("Research contains only unsupported source quotations");
  return { ...result, claims: verified, warnings: [
    ...result.warnings,
    ...(verified.length < result.claims.length ? ["Some research claims were omitted because they exceeded limits or their supporting quotations could not be verified."] : []),
  ] };
}

/** Words that turn a search into a list of shops. */
const BUYING_WORDS: ReadonlySet<string> = new Set((
  "price prices pricing cost costs cheap cheapest buy order shop online near me sale deal deals " +
  "pret preturi ieftin ieftine comanda comenzi cumpara oferta oferte livrare preis preise kosten gunstig kaufen bestellen angebot " +
  "prix tarif tarifs acheter commander livraison precio precios barato baratos comprar pedir prezzo prezzi costo economico economici comprare acquistare ordinare"
).split(" "));
const GUIDE_WORDS: Record<string, string> = {
  English: "guide", Spanish: "guía consejos", French: "guide conseils", Italian: "guida consigli", German: "Ratgeber", Romanian: "ghid sfaturi",
};

/** The article's subject as a question for guides and authorities, not for shops. */
function neutralQuery(brief: ArticleBrief, language: string): string {
  const subject = (brief.targetKeyword || brief.title).split(/\s+/).filter(word => !BUYING_WORDS.has(foldText(word))).join(" ");
  return `${subject || brief.title} ${GUIDE_WORDS[language] ?? "guide"}`.trim().slice(0, 300);
}

/**
 * Whether a page that was read sells what the customer sells. The role the
 * source choice gave it decides how much is needed: an authority may have a
 * shop, a publisher is refused only for real buying buttons, and a page nobody
 * sorted is refused for any sign of a business in the customer's trade.
 */
function sellsSameOffer(brief: ArticleBrief, seller: SellerContext, role: SourceRole | undefined, signals: PageSalesSignals, text: string): boolean {
  if (role === "official" || role === "manufacturer") return false;
  const buying = signals.cartButton || signals.product;
  const sells = role === "independent" ? buying : buying || signals.cartLink || signals.business || countPrices(text) >= 6;
  // Without a list of what the customer sells, the article's subject stands in for it.
  return sells && tradeOverlap(text, seller, seller.services.length ? "" : `${brief.targetKeyword ?? ""} ${brief.title}`) > 0;
}

/** A failed request as one of the fixed words of research-diagnostics.ts. */
function fetchOutcome(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  if (name === "UnsafeUrlError" || name === "InsecureTransportError") return "unsafe_address";
  return name === "ResponseTooLargeError" ? "too_large" : "fetch_failed";
}

/**
 * Finds and reads the pages. `onSource` gets one of the fixed words of
 * research-diagnostics.ts for everything that happened to a search or a page.
 *
 * Guarded (brief.guarded with a seller): a competitor's and the customer's own
 * pages are refused at every step - the result, the page a redirect ends on, a
 * link found on a page - and so is a page that turns out to sell the same
 * offer. A failed source choice falls back to a shortlist made in code, and one
 * search for a guide may follow when fewer than two pages were usable, inside
 * the same limits: three searches, six pages, two per website.
 */
export async function collectResearchSources(
  brief: ArticleBrief,
  onSearchCost: (cost: number | undefined) => Promise<void>,
  onSource?: (result: { url: string; outcome: string }) => void,
  options: { primaryQuery?: string; primaryDomain?: string | null; primaryPath?: string | null; supportingQuery?: string;
    search?: ResearchSearch; rank?: (candidates: ResearchCandidate[]) => Promise<ResearchCandidate[]>;
    /** Who the customer is; brief.seller by default. Only used when the brief is guarded. */
    seller?: SellerContext; onExcluded?: (seller: ExcludedSeller) => void } = {},
): Promise<ResearchSource[]> {
  const seller = brief.guarded ? options.seller ?? brief.seller ?? null : null;
  if (!isDataForSeoConfigured()) {
    onSource?.({ url: "", outcome: "no_provider" });
    throw new Error("Research search provider is not configured");
  }
  const language = normalizeLanguage(brief.language);
  if (!language || !brief.country) {
    onSource?.({ url: "", outcome: "no_market" });
    throw new Error("Research requires a supported language and target country");
  }
  const country = brief.country;
  const search = options.search ?? articleSearch;
  const refuse = (url: string, name: string | null = null) => {
    onSource?.({ url, outcome: "refused_seller" });
    const host = hostKey(url);
    if (host) options.onExcluded?.({ host, name });
  };
  /** True when the address belongs to the customer or to a competitor, which it reports. */
  const refusedAddress = (address: string): boolean => {
    const role = seller ? hostRole(address, seller) : "other";
    if (role === "own") onSource?.({ url: address, outcome: "own_site" });
    if (role === "competitor") refuse(address);
    return role !== "other";
  };
  const planned = options.primaryDomain?.replace(/^www\./, "").toLowerCase();
  const plannedRefused = Boolean(seller && planned && hostRole(planned, seller) !== "other");
  const domain = plannedRefused ? undefined : planned;
  const primaryQuery = plannedRefused ? undefined : options.primaryQuery;
  const isPrimary = (input: string, shownHost?: string | null) => {
    if (!domain) return false;
    try {
      const url = new URL(input);
      // A Google redirect link left unresolved: its website is the one Google shows; its path is unknown.
      if (isGoogleRedirect(input)) {
        return Boolean(shownHost && (shownHost === domain || shownHost.endsWith(`.${domain}`)) && !options.primaryPath);
      }
      const host = url.hostname.replace(/^www\./, "");
      const path = options.primaryPath?.replace(/\/$/, "");
      return (host === domain || host.endsWith(`.${domain}`)) &&
        (!path || url.pathname === path || url.pathname.startsWith(`${path}/`));
    } catch { return false; }
  };
  // Two planned searches, with at most one original-query fallback when a
  // publisher scope or both planned queries yield nothing. Hints are not evidence.
  const neutral = seller ? neutralQuery(brief, language) : null;
  const queries = [...new Set([primaryQuery, options.supportingQuery || neutral || brief.targetKeyword || brief.title]
    .filter((q): q is string => Boolean(q?.trim())).map(q => q.trim().slice(0, 300)))];
  const focused: ResearchCandidate[] = [];
  const general: typeof focused = [];
  const offScope: typeof focused = [];
  let completedSearches = 0;
  // Side by side: resolving Google's redirect links makes each search 40+ seconds
  // (lib/providers/dataforseo.ts). Results are used in the planned order.
  const settled = await Promise.allSettled(queries.map(query => search(query, country, language, onSearchCost)));
  settled.forEach((outcome, index) => {
    if (outcome.status === "rejected") {
      // One provider failure must not discard the other search's usable results.
      onSource?.({ url: "", outcome: "search_failed" });
      return;
    }
    onSource?.({ url: "", outcome: "search_done" });
    if (!outcome.value.items.length) onSource?.({ url: "", outcome: "zero_results" });
    const isFocused = Boolean(domain && queries[index] === primaryQuery?.trim().slice(0, 300));
    for (const item of outcome.value.items) {
      (isFocused ? isPrimary(item.url, item.host) ? focused : offScope : general).push(item);
    }
    completedSearches++;
  });
  const fallback = neutral ?? (brief.targetKeyword || brief.title).trim().slice(0, 300);
  let extraSearched = false;
  if (!focused.length && (domain || !general.length) && options.supportingQuery && !queries.includes(fallback)) {
    extraSearched = true;
    try {
      const result = await search(fallback, brief.country, language, onSearchCost);
      onSource?.({ url: "", outcome: "search_done" });
      if (!result.items.length) onSource?.({ url: "", outcome: "zero_results" });
      general.push(...result.items);
      completedSearches++;
    } catch { onSource?.({ url: "", outcome: "search_failed" }); }
  }
  if (!completedSearches) throw new Error("Research searches could not be completed");
  // Search providers sometimes relax site: and return useful secondary guides.
  // If the other searches fail, let relevance ranking assess these discoveries
  // rather than discard the only results. They never become primary sources.
  if (!general.length) general.push(...offScope);
  // A blocked primary publisher must not consume all six fetches through its
  // different subdomains. Reserve early attempts for the independent search.
  const items = [...focused.slice(0, 2), ...general, ...focused.slice(2)];
  const seen = new Set<string>();
  const hosts = new Map<string, number>();
  const hostAttempts = new Map<string, number>();
  const fetchedUrls = new Set<string>();
  const attemptedUrls = new Set<string>();
  const retriedUrls = new Set<string>();
  const sources: ResearchSource[] = [];
  // Six fetches maximum and two pages per publisher. Synthesis selects up to
  // four relevant pages; do not discard a useful late fallback before it reads it.
  // Several official pages can be better evidence than an unrelated second publisher.
  const eligible = (found: ResearchCandidate[]) => found.filter(item => {
    try {
      const url = assertPublicHttpUrl(item.url);
      if (unsupportedSource(url)) {
        onSource?.({ url: item.url, outcome: "unsupported_page" });
        return false;
      }
      url.hash = "";
      if (seen.has(url.href)) {
        onSource?.({ url: item.url, outcome: "duplicate" });
        return false;
      }
      seen.add(url.href);
      if (refusedAddress(shownAddress(item))) return false;
      onSource?.({ url: item.url, outcome: "candidate" });
      return true;
    } catch {
      onSource?.({ url: item.url, outcome: "unsafe_address" });
      return false;
    }
  });
  let rankFailed = false;
  const choose = async (found: ResearchCandidate[]): Promise<ResearchCandidate[]> => {
    // Nothing sorts the results, or there are too few to sort: for a guarded article the code does.
    if (!options.rank || found.length < 2 || rankFailed) return seller ? eligibleShortlist(found, seller) : found;
    // The callback owns entitlement/reservations and usage reporting. Only
    // original candidates can survive, even if an implementation invents URLs.
    let ranked: ResearchCandidate[];
    try {
      ranked = await options.rank(found.slice(0, 60));
    } catch (error) {
      if (!seller) throw error;
      rankFailed = true;
      onSource?.({ url: "", outcome: error instanceof Error && error.name === "SelectionRefusedError" ? "rank_refused" : "rank_failed" });
      return eligibleShortlist(found, seller);
    }
    const chosen = ranked.filter((candidate, index) =>
      ranked.findIndex(other => other.url === candidate.url) === index &&
      found.some(original => original.url === candidate.url)).map(candidate => {
      const original = found.find(other => other.url === candidate.url)!;
      return candidate.role ? { ...original, role: candidate.role } : original;
    });
    if (!chosen.length) onSource?.({ url: "", outcome: "rank_none" });
    chosen.forEach(candidate => onSource?.({ url: candidate.url, outcome: "selected" }));
    return chosen;
  };
  let fetches = 0;
  const readPages = async (candidates: ResearchCandidate[]) => {
    while (candidates.length && fetches < 6) {
      if (sources.length >= 4 && (!domain || sources.some(s => isPrimary(s.url)))) break;
      const item = candidates.shift()!;
      try {
        // The website the result belongs to, also for a Google redirect link left unresolved
        // (its breadcrumb): otherwise every such result counts as "google.com" and only two are read.
        const host = (isGoogleRedirect(item.url) ? item.host : null) ?? assertPublicHttpUrl(item.url).hostname.replace(/^www\./, "");
        if ((hosts.get(host) ?? 0) >= 2 || (hostAttempts.get(host) ?? 0) >= 2) continue;
        hostAttempts.set(host, (hostAttempts.get(host) ?? 0) + 1);
        fetches++;
        attemptedUrls.add(new URL(item.url).href.split("#")[0]);
        const response = await safeFetch(item.url, {
          timeoutMs: 20000, maxBytes: 4_000_000,
          headers: { accept: "text/html", "accept-encoding": "gzip, br", "user-agent": "RepGetResearch/1.0" },
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
          onSource?.({ url: item.url, outcome: response.ok ? "not_html" : `http_${Math.floor(response.status / 100)}xx` });
          continue;
        }
        const parsedUrl = assertPublicHttpUrl(response.url || item.url);
        parsedUrl.hash = "";
        const finalUrl = parsedUrl.href;
        if (unsupportedSource(parsedUrl)) { onSource?.({ url: finalUrl, outcome: "unsupported_page" }); continue; }
        const finalHost = parsedUrl.hostname.replace(/^www\./, "");
        // The redirect link led nowhere: this is Google's own page, not the result.
        if (seller && isGoogleRedirect(item.url) && /(?:^|\.)google\.[a-z.]+$/.test(finalHost)) {
          onSource?.({ url: item.url, outcome: "unresolved_redirect" }); continue;
        }
        if (refusedAddress(finalUrl)) continue;
        if (fetchedUrls.has(finalUrl)) { onSource?.({ url: finalUrl, outcome: "duplicate" }); continue; }
        if ((hosts.get(finalHost) ?? 0) >= 2) continue;
        const $ = load(await response.text());
        // Read before the header, the forms and the scripts are taken out below.
        const signals = seller ? pageSalesSignals($) : null;
        const title = $("title").first().text().trim().slice(0, 250) || item.title || item.url;
        if (/^(?:just a moment|access denied|attention required|verify (?:you are|you're) human|sign in|log in|iniciar sesi[oó]n)(?:\b|[.!])/i.test(title)) {
          onSource?.({ url: finalUrl, outcome: "access_gate" }); continue;
        }
        const { content, excerpt } = researchPageContent($, title,
          `${brief.title} ${brief.targetKeyword ?? ""} ${options.supportingQuery ?? ""}`);
        if (excerpt.length < 250) { onSource?.({ url: item.url, outcome: "thin_text" }); continue; }
        if (seller && signals && !isAllowedCompetitor(finalUrl, seller) &&
          sellsSameOffer(brief, seller, item.role, signals, `${title} ${excerpt}`)) {
          refuse(finalUrl, signals.siteName); continue;
        }
        // Search engines may omit the primary publisher even for a site: query.
        // Follow at most two actual links to it from a readable secondary page;
        // these share the SAME six-fetch budget, with no guessed destination.
        if (domain && !isPrimary(finalUrl)) {
          const discovered: typeof candidates = [];
          for (const link of content.find("a[href]").toArray()) {
            if (discovered.length >= 2) break;
            try {
              const url = assertPublicHttpUrl(new URL($(link).attr("href")!, finalUrl));
              url.hash = "";
              if (!isPrimary(url.href) || attemptedUrls.has(url.href) || discovered.some(d => d.url === url.href)) continue;
              if (refusedAddress(url.href)) continue;
              const pending = candidates.findIndex(c => new URL(c.url).href.split("#")[0] === url.href);
              if (pending >= 0) candidates.splice(pending, 1);
              else if (seen.has(url.href)) continue;
              seen.add(url.href);
              discovered.push({ url: url.href, title: $(link).text().slice(0, 250) });
            } catch { /* Only public URLs on the intended publisher are eligible. */ }
          }
          candidates.unshift(...discovered);
        }
        fetchedUrls.add(finalUrl);
        hosts.set(finalHost, (hosts.get(finalHost) ?? 0) + 1);
        sources.push({
          id: `S${sources.length + 1}`, url: finalUrl, title,
          retrievedAt: new Date().toISOString(), excerpt,
        });
        onSource?.({ url: finalUrl, outcome: "read" });
      } catch (error) {
        onSource?.({ url: item.url, outcome: fetchOutcome(error) });
        // A slow official page deserves one more bounded attempt, after an
        // independent candidate. Reuse the six-fetch/two-per-host limits; never
        // retry access denials, unsafe destinations or arbitrary failures.
        if (error instanceof Error && error.name === "TimeoutError" && isPrimary(item.url) &&
          !retriedUrls.has(item.url) && fetches < 6) {
          retriedUrls.add(item.url);
          candidates.splice(Math.min(1, candidates.length), 0, item);
          onSource?.({ url: item.url, outcome: "primary_timeout_retry_queued" });
        }
      }
    }
  };
  await readPages(await choose(eligible(items)));
  // Too little was usable, typically because the results were mostly sellers:
  // one more search, in other words, for what is left of the six pages.
  const another = seller && !extraSearched && sources.length < 2 && fetches < 6
    ? [neutral!, brief.title.trim().slice(0, 300)].find(query => !queries.includes(query)) : undefined;
  if (another) {
    onSource?.({ url: "", outcome: "extra_search" });
    let found: ResearchCandidate[] = [];
    try {
      found = (await search(another, country, language, onSearchCost)).items;
      onSource?.({ url: "", outcome: "search_done" });
      if (!found.length) onSource?.({ url: "", outcome: "zero_results" });
    } catch { onSource?.({ url: "", outcome: "search_failed" }); }
    await readPages(await choose(eligible(found)));
  }
  return sources.sort((a, b) => Number(isPrimary(b.url)) - Number(isPrimary(a.url)))
    .map((source, index) => ({ ...source, id: `S${index + 1}` }));
}

/** Why guarded research is not ready. Fixed sentences for the reviewer; the counts are in `diagnostics`. */
export const RESEARCH_REASONS = {
  tooFewSources: "Fewer than two readable sources that do not sell the same thing were found. Review the article before publishing.",
  noPassages: "The sources that could be read hold no usable text. Review before publishing.",
  unfinished: "The research summary could not be finished, so no outside facts were taken from it. Check the facts before publishing.",
  notAnswered: "The sources that could be read do not answer this question well enough. Review before publishing.",
} as const;

const GUARDED_RESEARCH_SYSTEM = `Prepare a research brief for an article on a business's own website, not the article itself. Return JSON only with question, intent (informational/commercial/transactional/navigational), businessAngle, subquestions (1-8), relevantSourceIds, competingSourceIds, canAnswerQuestion, claims (0-12 objects: text, passageId), warnings.
First look at who published each source. Put in competingSourceIds every source whose publisher offers the same or a similar product or service to the same kind of buyers as this business, even when the page is a guide or a blog post. Sources of a business listed in comparisonAllowedWith are the exception. Take no claim from a competing source and never list it as relevant.
Then put in relevantSourceIds the remaining sources that answer part of the requested topic. A page about another product, method, place or profession is not relevant because it shares a word or a publisher. Set canAnswerQuestion to false when the relevant sources cannot support the core of the answer, and return no claims when nothing relevant is left.
Write in the language of the article. Each claim selects ONE provided passageId, such as S1:P3, whose text supports the whole claim. Do not write quotations: the application attaches the selected passage itself. Never invent a passage ID and never join separate passages into a wider claim.
Prefer 4-6 focused claims from different sources. State inside each claim the product, country, date or method it holds for, and keep its qualifiers: what one maker, platform or country says is not a general rule. Use the customer's country for rules.
These are never a claim, whoever publishes them: another business's price, package, promotion, voucher, phone number, address, opening hours, steps to order or to book, delivery area, delivery time or guarantee. An official fee or legal limit, and a range an independent publisher reports for a whole market, are allowed with their scope.
Reject unsupported, stale, promotional or conflicting statements. The position of a page in the search results says nothing about its quality. Never invent an address, a figure, a service or a quotation.
The businessAngle says how this business can help with the question, from its profile alone; never suggest that the sources describe this business.
Use warnings only for a gap or a conflict that keeps the question from being answered correctly. The business's own prices, offers and terms come from elsewhere: never warn that they are missing. A customer's location alone does not make a general article a guide to local law.
${dataRule("website_page")} ${dataRule("business_profile")}`;

const guardedBriefSchema = selectionSchema.extend({ competingSourceIds: z.array(z.string()).max(6) });

/**
 * The research brief of a guarded article. The sources were filtered already;
 * the model names any other seller still among them, and code drops it with its
 * claims. Whatever goes wrong, the usable sources stay and the reason is said.
 */
async function synthesizeForSeller(
  brief: ArticleBrief, seller: SellerContext, sources: ResearchSource[], mode: "pilot" | "on", measure?: MeasureAi,
  onExcluded?: (seller: ExcludedSeller) => void,
): Promise<ResearchBrief> {
  const usable = sources.filter(source => hostRole(source.url, seller) === "other");
  const base = {
    version: 1 as const, mode, checkedAt: new Date().toISOString(), sources: usable,
    question: brief.title, intent: brief.intent ?? "informational", businessAngle: "",
    subquestions: [] as string[], claims: [] as ResearchBrief["claims"], warnings: [] as string[],
  };
  if (usable.length < 2) return { ...base, status: "incomplete", warnings: [RESEARCH_REASONS.tooFewSources] };
  const passages = researchPassages(usable);
  if (!passages.length) return { ...base, status: "incomplete", warnings: [RESEARCH_REASONS.noPassages] };
  const route = articleTask("research", false, { qualityV2: brief.qualityV2, guarded: true, lowerCost: brief.lowerCost });
  let selected: Omit<z.infer<typeof guardedBriefSchema>, "claims"> & { claims: unknown[] };
  try {
    const response = await measuredRequest("research", () => anthropic.messages.create({
      model: route.model, max_tokens: route.maxTokens,
      output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(guardedBriefSchema) },
      system: GUARDED_RESEARCH_SYSTEM,
      messages: [{ role: "user", content:
        dataBlock("business_profile", JSON.stringify({
          topic: brief.title, keyword: brief.targetKeyword, intent: brief.intent, language: brief.language, country: brief.country,
          business: { names: seller.ownNames, ...tradeContext(seller) }, audience: brief.targetAudience,
          comparisonAllowedWith: seller.allowedCompetitors,
        })) + "\n" + dataBlock("website_page", JSON.stringify(usable.map(source => ({
          id: source.id, title: source.title, url: source.url, retrievedAt: source.retrievedAt,
          passages: passages.filter(passage => passage.sourceId === source.id),
        })))),
      }],
    }, { maxRetries: 0 }), versioned(route.promptVersion, measure), route.model);
    if (response.stop_reason !== "end_turn") throw new Error("Research did not finish");
    selected = guardedBriefSchema.omit({ claims: true }).extend({ claims: z.array(z.unknown()).max(100) })
      .parse(JSON.parse(response.content.find(b => b.type === "text")?.text ?? ""));
  } catch {
    return { ...base, status: "unavailable", warnings: [RESEARCH_REASONS.unfinished] };
  }
  const competing = usable.filter(source => selected.competingSourceIds.includes(source.id) && !isAllowedCompetitor(source.url, seller));
  for (const source of competing) {
    const host = hostKey(source.url);
    if (host) onExcluded?.({ host, name: null });
  }
  const kept = usable.filter(source => !competing.includes(source));
  const relevant = kept.filter(source => selected.relevantSourceIds.includes(source.id));
  const claims = selected.claims.flatMap(claim => {
    const parsed = selectionSchema.shape.claims.element.safeParse(claim);
    if (!parsed.success) return [];
    const passage = passages.find(candidate => candidate.id === parsed.data.passageId);
    if (!passage || !relevant.some(source => source.id === passage.sourceId)) return [];
    // An independent page can still quote a rival's offer: the writer must not get it as evidence.
    if (carriesSellersTerms(parsed.data.text, passage.quote) || sellersNamedIn(`${parsed.data.text}\n${passage.quote}`, seller).length) return [];
    return [{ text: parsed.data.text, sourceId: passage.sourceId, quote: passage.quote }];
  }).slice(0, 12);
  const result = {
    ...base, claims, question: selected.question, intent: selected.intent,
    businessAngle: selected.businessAngle, subquestions: selected.subquestions,
  };
  if (kept.length < 2) return { ...result, sources: kept, status: "incomplete", warnings: [...selected.warnings, RESEARCH_REASONS.tooFewSources] };
  if (!selected.canAnswerQuestion || relevant.length < 2 || !claims.length) {
    return { ...result, sources: kept, status: "incomplete", warnings: [...selected.warnings, RESEARCH_REASONS.notAnswered] };
  }
  // A dropped claim is simply not used. Each one that stays has its own passage, so it leaves nothing to warn about.
  return { ...result, sources: relevant, status: "ready", warnings: selected.warnings };
}

export async function synthesizeResearch(
  brief: ArticleBrief, sources: ResearchSource[], mode: "pilot" | "on", measure?: MeasureAi,
  /** Guarded only: another seller the summary still found among the sources. */
  onExcluded?: (seller: ExcludedSeller) => void,
): Promise<ResearchBrief> {
  const seller = sellerOf(brief);
  if (seller) return synthesizeForSeller(brief, seller, sources, mode, measure, onExcluded);
  const base = {
    version: 1 as const, mode, checkedAt: new Date().toISOString(), sources,
    question: brief.title, intent: brief.intent ?? "informational", businessAngle: "",
    subquestions: [] as string[], claims: [] as ResearchBrief["claims"], warnings: [] as string[],
  };
  if (sources.length < 2) return { ...base, status: "incomplete", warnings: ["Not enough readable source material. Review the article before publishing."] };
  const passages = researchPassages(sources);
  if (!passages.length) return { ...base, status: "incomplete", warnings: ["No usable source passages. Review before publishing."] };
  const route = articleTask("research", false, { qualityV2: brief.qualityV2, lowerCost: brief.lowerCost });
  const response = await measuredRequest("research", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(selectionSchema) },
    system: `Prepare a research brief, not an article. Return JSON only with question, intent (informational/commercial/transactional/navigational), businessAngle, subquestions (1-8), relevantSourceIds, canAnswerQuestion, claims (0-12 objects: text, passageId), warnings.
First decide which sources actually answer the requested topic. Put only their source IDs in relevantSourceIds. A page about another product, medium or method is not relevant just because it shares a publisher or keyword: Google Workspace domain setup is not Google Search Console verification; video-specific color workflow is not evidence for photography-specific technical claims. Exclude those pages and all their claims. Mark canAnswerQuestion false when the remaining evidence cannot support the core answer or requested steps. Return no claims if nothing relevant remains.
Write in the customer's language. Each claim must select ONE provided passageId, such as S1:P3, whose text supports the complete claim. Do not write or reconstruct quotations: the application attaches the selected passage verbatim. Never invent a passage ID or combine unrelated passages into a broader claim.
Prefer 4-6 focused claims from the relevant readable sources. Use multiple sources where they contribute distinct support. Preserve context and qualifiers; adjacent passages can help interpret a sentence, but the selected passage must contain the claim's supporting words.
The requested topic and keyword define the question, not the business's full list of services. Warn about material gaps needed to answer that question, not hypothetical legal, regional or technical subjects the article does not need to cover. A customer's location alone does not make a general planning article a guide to local law.
Prefer original research, official documentation and first-party sources. Search position does not establish credibility. Reject unsupported, stale, promotional or conflicting claims; explain gaps in warnings. Never invent a URL, statistic, service or quotation. Keep the business angle relevant without pretending sources describe the customer's business.
State the relevant platform, product, country, date and verification method INSIDE each claim. A Wix or Squarespace help page supports advice for that platform, not universal Google requirements. Do not confuse crawling, indexing and ownership verification. If the sources cannot answer the general question, say so in warnings and narrow the brief.
${dataRule("website_page")} ${dataRule("business_profile")}`,
    messages: [{ role: "user", content:
      dataBlock("business_profile", JSON.stringify({
        topic: brief.title, keyword: brief.targetKeyword, intent: brief.intent,
        language: brief.language, country: brief.country, business: brief.brandName,
        services: brief.services, audience: brief.targetAudience, facts: brief.facts,
      })) + "\n" + dataBlock("website_page", JSON.stringify(sources.map(source => ({
        id: source.id, title: source.title, url: source.url, retrievedAt: source.retrievedAt,
        passages: passages.filter(passage => passage.sourceId === source.id),
      })))),
    }],
  }, { maxRetries: 0 }), measure, route.model);
  if (response.stop_reason !== "end_turn") throw new Error("Research did not finish");
  const text = response.content.find(b => b.type === "text")?.text ?? "";
  const selected = selectionSchema.omit({ claims: true }).extend({
    claims: z.array(z.unknown()).max(100),
  }).parse(JSON.parse(text));
  const relevantIds = new Set(selected.relevantSourceIds);
  const relevantSources = sources.filter(source => relevantIds.has(source.id));
  const claims = selected.claims.flatMap(claim => {
    const parsed = selectionSchema.shape.claims.element.safeParse(claim);
    if (!parsed.success) return [];
    const passage = passages.find(passage => passage.id === parsed.data.passageId);
    return passage && relevantIds.has(passage.sourceId)
      ? [{ text: parsed.data.text, sourceId: passage.sourceId, quote: passage.quote }] : [];
  }).slice(0, 12);
  if (!selected.canAnswerQuestion || relevantSources.length < 2 || !claims.length) {
    return { ...base, sources: relevantSources, status: "incomplete", warnings: [
      ...selected.warnings,
      "The readable sources do not provide enough relevant evidence for this question. Review before publishing.",
    ] };
  }
  const omitted = claims.length < selected.claims.length;
  const warnings = [...selected.warnings, ...(omitted
    ? ["Some research claims were malformed or selected an unknown source passage and were omitted."] : [])];
  return { ...base, sources: relevantSources,
    ...validateResearch(JSON.stringify({ ...selected, claims, warnings }), relevantSources), status: "ready" };
}

/**
 * Link problems a checker should report. Sources are NAMED in plain text, not
 * linked (Daniel, 2026-11-26: no links to other websites in client articles),
 * so a draft without source links is the expected draft: there is no "does
 * not cite its sources" finding any more, which would otherwise send every
 * researched article into a paid correction that could never satisfy it.
 * A link to a supplied source is not reported either - the code unwraps it
 * before storage (lib/articles/outside-links.ts) and a correction pass is
 * not worth paying for. A link to an address nobody supplied still is: it
 * suggests a fact from memory.
 *
 * The business's own website is not an outside address (3 Dec 2026): since
 * the writer is handed the site's verified pages to link (brief.sitePages,
 * lib/articles/site-pages.ts), a link to any page on that site is an internal
 * link, which the link guard verifies separately (lib/articles/link-guard.ts).
 * Before this, every first article with internal links was held for review.
 */
export function citationIssues(html: string, research: ResearchBrief, brief: ArticleBrief): string[] {
  const $ = load(html);
  const allowed = new Set([
    ...research.sources.map(s => s.url), ...brief.socialLinks.map(s => s.url),
    ...(brief.backlink ? [brief.backlink.url] : []),
    ...(brief.sitePages ?? []).map(page => page.url),
  ]);
  const ownHosts = new Set((brief.sitePages ?? []).map(page => hostOf(page.url)).filter((host): host is string => host !== null));
  const links = $("a[href]").map((_, node) => $(node).attr("href")!).get();
  const issues: string[] = [];
  const outside = (url: string) => {
    if (url.startsWith("#") || allowed.has(url)) return false;
    const host = hostOf(url);
    return !(host !== null && ownHosts.has(host));
  };
  if (links.some(outside)) issues.push("The draft contains a link outside the supplied sources.");
  return issues;
}

/** A link's host without "www.", or null for a relative or unreadable address. */
function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function checkResearchEvidence(
  html: string, brief: ArticleBrief, research: ResearchBrief, measure?: MeasureAi,
): Promise<NonNullable<ResearchBrief["quality"]>> {
  const issues = citationIssues(html, research, brief);
  if (html.length > 65000) issues.push("The draft exceeds the automated evidence check's length limit. Review the full article.");
  if (research.status !== "ready") return { checked: false, issues: [...issues, "Research is incomplete."] };
  const route = articleTask("evidence_check", false, { lowerCost: brief.lowerCost });
  const response = await measuredRequest("evidence_check", () => anthropic.messages.create({
    model: route.model, max_tokens: route.maxTokens,
    output_config: { ...(route.effort ? { effort: route.effort } : {}), format: zodOutputFormat(evidenceSchema) },
    system: `Check the draft against the provided evidence and business facts. Return JSON only: {"issues": ["specific unsupported claim or citation mismatch"]}. Use an empty list only when no material issues are found.
Check factual specifics, invented services, quotations, numbers, conflicting evidence, and whether the sources the draft names actually support the associated sentences. An attribution's presence is not proof. Sources are named in plain text and deliberately never linked: do not report a missing source link, URL or citation link. Describe each issue in the article's language. Do not rewrite the article. Do not treat paid placements as evidence.
Check how sources are introduced: locations, credentials, awards and market position of a publisher are factual claims too. Flag added descriptors absent from the supplied evidence, even when the publisher is familiar.
Distinguish factual assertions from clearly framed recommendations, questions to ask a supplier and hypothetical examples. Ordinary advice such as "ask who owns the footage" does not require a citation. An embedded factual claim still does: "ask for the required national licence" asserts that such a licence is required. Do not flag a claim merely because the writer did not use it, nor demand that every source be cited. Do not flag absence of general research coverage as a defect in an otherwise supported sentence. For each reported issue identify the actual draft wording and the missing or conflicting support; avoid speculative objections.
The business profile includes the same saved description, services and differentiators supplied to the writer, as well as the owner's confirmed facts. For descriptions of THIS business, those supplied details are sufficient support: accept locations and working approach explicitly given in the description or differentiators even when the research sources list is empty. Do not demand outside citations for them or flag the absence of independent verification. This check tests consistency with the saved profile; independently verifying that profile is outside its scope. Do flag contradictions or details the writer added beyond the profile. The profile does not establish claims about other businesses, regional markets, industry trends, prices or outcomes.
Actively check scope: platform-specific advice must not be presented as universal. Compare the source title, publisher, relevant method and caveats with EACH claim. In particular, ownership verification, crawling and indexing are different operations; a restriction on one does not establish a restriction on the others. Flag unsupported universal requirements, guarantees, and timelines even if a sentence resembles a quoted excerpt.
Check simplified definitions and contrasts too: does an address, identifier or example represent one item or an entire collection? A Search Console URL-prefix property is not a single-page property. Flag an unsupported statement that narrows or broadens coverage, including short transitional sentences that are not attached to a citation. When the supplied evidence does not establish a comparison, identify the unsupported comparison rather than supplying facts from memory.
Review the WHOLE draft in three passes before returning findings: (1) opening and all paragraphs, including causal or outcome claims such as "most delays disappear"; (2) table cells and FAQ answers, including invented definitions, typical lengths or industry practices; (3) business figures, differentiators and every source attribution. Return all material findings together, not just the first few. Advice can remain advice without an unsupported promise explaining why it works. Do not overlook an assertion because it sounds plausible or appears in an introduction.
Judge the exact wording and modality. An optional example or suggestion in a source does not establish a mandatory standard; distinguish "can", "may" and "recommended" from "must", "always" and "standard". Applying a saved business-wide working approach to one of its listed services is not itself a contradiction; inventing service-specific totals, exclusivity or outcomes is. Report material factual problems, not alternative stylistic preferences.
${brief.qualityV2 ? `${BUSINESS_FACTS_CHECK}\n` : ""}${dataRule("website_page")} ${dataRule("business_profile")}`,
    messages: [{ role: "user", content:
      dataBlock("business_profile", JSON.stringify({
        language: brief.language, brandName: brief.brandName, industry: brief.industry,
        country: brief.country, description: brief.description, targetAudience: brief.targetAudience,
        differentiators: brief.usps, facts: brief.facts, services: brief.services,
        // The facts sheet (quality switch only): present, it is support for this business like the owner's facts.
        ...(brief.siteFacts?.length ? { siteFacts: factsForCheck(brief.siteFacts) } : {}),
      })) +
      // Do not bias this independent check with a previous check's verdict.
      "\n" + dataBlock("website_page", JSON.stringify({
        research: {
          question: research.question, intent: research.intent,
          sources: research.sources, claims: research.claims, warnings: research.warnings,
        },
        draft: html.slice(0, 65000),
      })),
    }],
  }, { maxRetries: 0 }), measure, route.model);
  if (response.stop_reason !== "end_turn") throw new Error("Evidence review did not finish");
  const result = evidenceSchema.parse(
    JSON.parse(response.content.find(b => b.type === "text")?.text ?? ""),
  );
  return { checked: true, issues: [...issues, ...result.issues] };
}
