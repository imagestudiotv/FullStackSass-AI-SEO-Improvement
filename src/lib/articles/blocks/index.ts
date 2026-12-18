import type { MeasureAi } from "@/lib/ai/article-tasks";
import type { ExcludedSeller, SellerContext, VerifiedOffer, VoicePlan } from "@/lib/articles/guard-types";

import { contactCardHtml, graphicFigureHtml, mapCardHtml, placeVisualBlocks, type BlockBrand, type GraphicFigure } from "./cards";
import type { BlocksContext } from "./context";
import { comparable, type GraphicSpec } from "./graphic";
import { namesOtherSeller, offerStatement, type OwnWords } from "./own-words";
import { ownBlockWords } from "./own-words-i18n";
import { planVisualBlocks, type BlocksPlan, type PlanFact } from "./plan";

/**
 * The article's visual blocks from Daniel's benchmark article
 * (review-reports/2026-11-30/reference-article), each behind its own
 * Article Settings switch (websites.article_graphic, article_map,
 * article_contact_card; off by default) AND only with the data it needs:
 *
 *  - the branded graphic: the business's own numbers or steps, from its
 *    facts sheet (graphic.ts checks every number), drawn as a PNG
 *    (graphic-image.tsx, make-graphic.ts) and placed as a figure;
 *  - the map card: only with a street address - the business's own site's
 *    (a location or contact fact) or its Google Maps listing's - with a
 *    "Get directions" link to Google Maps (a Maps URL: no key). No map
 *    picture yet: no provider whose terms allow one is set up (cards.ts);
 *  - the contact card: after the FAQ, only with a real email address or
 *    telephone number written in the facts sheet.
 *
 * Generate-article calls planArticleBlocks once (one small model call,
 * memoized as a step), makes the graphic in its own step, then
 * assembleVisualBlocks - pure, so a replay builds the same HTML.
 */

export type PlannedBlocks = {
  brand: BlockBrand;
  language: string | null;
  logoUrl: string | null;
  graphic: { spec: GraphicSpec; h2: number } | null;
  map: { address: string; h2: number | null; heading: string | null; line: string | null } | null;
  contact: { email: string | null; phone: string | null; heading: string | null; line: string | null } | null;
};

const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63})*\.[A-Za-z]{2,24}/;
const PHONE = /\+?\d[\d\s().\/-]{5,22}\d/g;

/** The business's email address and telephone number, as its facts sheet writes them; null for each it does not give. */
export function contactFromFacts(facts: readonly PlanFact[]): { email: string | null; phone: string | null } {
  const contacts = facts.filter((fact) => fact.kind === "contact");
  const email = [...contacts, ...facts].map((fact) => EMAIL.exec(fact.text)?.[0] ?? null).find(Boolean) ?? null;
  let phone: string | null = null;
  for (const fact of contacts) {
    // Only contact facts: a price or a year elsewhere is never read as a number to call.
    const found = [...fact.text.matchAll(PHONE)].map((m) => m[0].trim()).find((n) => n.replace(/\D/g, "").length >= 7);
    if (found) {
      phone = found;
      break;
    }
  }
  return { email, phone };
}

/** The <h2> headings of an article, in order, as plain text. */
export function sectionHeadings(html: string): string[] {
  return [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim(),
  );
}

/** A guarded article's blocks (lib/articles/article-guard.ts): absent or false, everything is as before. */
export type BlocksGuard = {
  guarded?: boolean;
  /** The customer's offers that match the article (lib/quality/offers.ts). */
  offers?: VerifiedOffer[];
  seller?: SellerContext;
  /** What else the business states about itself. Never the article's own text: a price in it can be another seller's. */
  ownStatements?: string[];
  voice?: VoicePlan;
  /** Sellers this article's research refused, when known. */
  excludedSellers?: ExcludedSeller[];
};

const squash = (name: string) => comparable(name).normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

/** Google's listing carries the business's own name, so its address is the business's. */
function ownListing(listing: string | null | undefined, names: readonly string[]): boolean {
  const found = squash(listing ?? "");
  return found.length > 2 && names.map(squash).some((name) => name.length > 2 && (found.includes(name) || name.includes(found)));
}

/** The facts the blocks may use in a guarded article: the matching offers first, then the facts sheet, then its other statements; none that names another seller. */
function ownFacts(context: BlocksContext, guard: BlocksGuard): { facts: PlanFact[]; own: OwnWords } {
  const offers = guard.offers ?? [];
  const seller = guard.seller ?? null;
  const seen = new Set<string>();
  const facts = [
    ...offers.map((offer): PlanFact => ({ kind: "price", text: offerStatement(offer) })),
    ...context.facts,
    ...(guard.ownStatements ?? []).map((text): PlanFact => ({ kind: "other", text })),
  ].filter((fact) => {
    const key = comparable(fact.text);
    if (!key || seen.has(key) || namesOtherSeller(fact.text, { seller, excluded: guard.excludedSellers })) return false;
    seen.add(key);
    return true;
  });
  return {
    facts,
    // The offers are among the facts already.
    own: { offers: [], statements: facts.map((fact) => fact.text), seller, excluded: guard.excludedSellers, voice: guard.voice ?? null, language: context.language },
  };
}

/**
 * What goes in this article, or null when nothing does (no switch on, or no
 * data for any switched-on block). `paid` wraps the one model call (the job
 * passes paidCall with its entitlement check); without the model, or when
 * it fails, the cards still go in with their plain wording when their data
 * needs no model (an email or phone number; Google's address).
 */
export async function planArticleBlocks(
  context: BlocksContext,
  article: { title: string; html: string; faq: boolean },
  options: { measure?: MeasureAi; paid?: <T>(call: () => Promise<T>) => Promise<T>; plan?: typeof planVisualBlocks; /** "Lower-cost articles": the plan on the cheaper model. */ lowerCost?: boolean } & BlocksGuard = {},
): Promise<PlannedBlocks | null> {
  const { settings } = context;
  const guarded = options.guarded ? ownFacts(context, options) : null;
  const facts = guarded?.facts ?? context.facts;
  // Guarded: an email address in any other fact may be someone else's.
  const contactData = contactFromFacts(guarded ? facts.filter((fact) => fact.kind === "contact") : facts);
  const googleAddress = guarded && !ownListing(context.googleName, options.seller?.ownNames ?? [context.brandName]) ? null : context.googleAddress;
  const hasLocationFact = facts.some((fact) => fact.kind === "location" || fact.kind === "contact");
  const wants = {
    graphic: settings.graphic && facts.length > 0,
    map: settings.map && (Boolean(googleAddress) || hasLocationFact),
    contact: settings.contact && Boolean(contactData.email || contactData.phone),
  };
  if (!wants.graphic && !wants.map && !wants.contact) return null;

  const sections = sectionHeadings(article.html);
  const plan = options.plan ?? planVisualBlocks;
  const input = { title: article.title, language: context.language, brandName: context.brandName, sections, faq: article.faq, facts, area: context.area, wants, ...(guarded ? { own: guarded.own } : {}), ...(options.lowerCost ? { lowerCost: true } : {}) };
  let planned: BlocksPlan | null = null;
  try {
    planned = await (options.paid ? options.paid(() => plan(input, options.measure)) : plan(input, options.measure));
  } catch {
    planned = null;
  }

  // The site's own address first; Google's listing when the site gives none.
  const address = planned?.address ?? googleAddress;
  // Guarded: the cards' own words are in no person, so they fit an article in any voice, and in the article's language.
  const plain = guarded ? ownBlockWords(context.language) : null;
  const name = context.brandName;
  const result: PlannedBlocks = {
    brand: { name: context.brandName, color: context.brandColor },
    language: context.language,
    logoUrl: context.logoUrl,
    graphic: wants.graphic ? (planned?.graphic ?? null) : null,
    map: wants.map && address ? { address, h2: planned?.mapH2 ?? null, heading: planned?.mapHeading ?? plain?.neutral?.mapHeading(name) ?? null, line: planned?.mapLine ?? plain?.mapLine ?? null } : null,
    contact: wants.contact ? { ...contactData, heading: planned?.contactHeading ?? plain?.neutral?.contactHeading(name) ?? null, line: planned?.contactLine ?? plain?.contactLine ?? null } : null,
  };
  return result.graphic || result.map || result.contact ? result : null;
}

/** The article with its blocks in place (cards.ts placeVisualBlocks). Pure. */
export function assembleVisualBlocks(html: string, planned: PlannedBlocks | null, graphic: GraphicFigure | null, options: { faq: boolean }): string {
  if (!planned) return html;
  const figure = planned.graphic && graphic ? graphicFigureHtml(graphic) : null;
  const map = planned.map ? mapCardHtml({ brand: planned.brand, language: planned.language, ...planned.map }) : null;
  const contact = planned.contact ? contactCardHtml({ brand: planned.brand, language: planned.language, ...planned.contact }) : null;
  return placeVisualBlocks(
    html,
    {
      graphic: figure && planned.graphic ? { html: figure, h2: planned.graphic.h2 } : null,
      map: map && planned.map ? { html: map, h2: planned.map.h2 } : null,
      contact,
    },
    options,
  );
}
