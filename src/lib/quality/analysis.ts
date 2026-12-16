import { paidCall, type Reservation } from "@/lib/billing/spend-quota";
import type { BusinessFact, BusinessMarket } from "@/lib/quality/facts";
import { googleView, type GoogleView } from "@/lib/quality/google-view";
import { shouldAsk } from "@/lib/quality/questions";
import { saveSiteSheet } from "@/lib/quality/sheet-store";
import { extractSiteProfile, SiteProfileUnusable } from "@/lib/quality/site-profile";
import { readKeyPages, type SitePage } from "@/lib/quality/site-reader";
import { prefillBrandVoice } from "@/lib/quality/voice-prefill";
import { llmCostUsd, track } from "@/lib/usage";
import type { PageSnapshot } from "@/lib/websites/crawl";
import { extractProfile, type ExtractedProfile } from "@/lib/websites/extract";
import { MODELS } from "@/lib/ai/client";

/**
 * The quality v2 analysis, step by step, for analyze-website
 * (REPORT.md 2026-11-29, Step 1). Each function is one Inngest step there,
 * so a retry never re-reads the site or re-bills a model call that already
 * succeeded. Used only when isQualityV2(website); without it analyze-website
 * runs exactly as before and none of this is called.
 */

export type SiteReadV2 = {
  profile: ExtractedProfile;
  facts: BusinessFact[];
  market: BusinessMarket | null;
  voice: { tone: string | null; usps: string[] };
  model: string;
  /** True when the profile model's answer was unusable and today's homepage extraction was used instead. */
  fellBack: boolean;
  dropped: number;
  pagesRead: string[];
};

type Ctx = { websiteId: string; organizationId: string; reservations?: Reservation[] };

/** Step "read-key-pages": the homepage and up to ten key pages. */
export async function readSitePages(snapshot: PageSnapshot): Promise<SitePage[]> {
  return readKeyPages(snapshot);
}

/**
 * Step "extract-site-profile": the profile and the facts sheet from the
 * pages, with the profile model, under the analysis's spend reservation. An
 * unusable answer (a refusal, broken JSON) falls back to today's homepage
 * extraction, so the customer is never left worse off than without v2.
 */
export async function profileFromPages(pages: SitePage[], snapshot: PageSnapshot, ctx: Ctx): Promise<SiteReadV2> {
  const pagesRead = pages.map((page) => page.url);
  return paidCall(ctx.reservations, async () => {
    try {
      const read = await extractSiteProfile(pages);
      await track(ctx.organizationId, {
        kind: "llm",
        websiteId: ctx.websiteId,
        provider: "anthropic",
        model: read.model,
        quantity: 1,
        costUsd: llmCostUsd(read.model, read.usage.inputTokens, read.usage.outputTokens) ?? undefined,
        metadata: { purpose: "onboarding_site_profile", pages: pages.length, inputTokens: read.usage.inputTokens, outputTokens: read.usage.outputTokens },
      });
      return { profile: read.profile, facts: read.facts, market: read.market, voice: read.voice, model: read.model, fellBack: false, dropped: read.dropped, pagesRead };
    } catch (error) {
      if (!(error instanceof SiteProfileUnusable)) throw error;
      const profile = await extractProfile(snapshot);

      await track(ctx.organizationId, {
        kind: "llm",
        websiteId: ctx.websiteId,
        provider: "anthropic",
        model: MODELS.EXTRACTION,
        quantity: 1,
        costUsd: llmCostUsd(MODELS.EXTRACTION, snapshot.text.length / 4, 500) ?? undefined,
        metadata: { purpose: "onboarding_extraction", fallbackFrom: "onboarding_site_profile", reason: error.message },
      });
      return {
        profile,
        facts: [],
        market: profile.country ? { country: profile.country, area: null, language: profile.language, servesWidely: false } : null,
        voice: { tone: null, usps: [] },
        model: MODELS.EXTRACTION,
        fellBack: true,
        dropped: 0,
        pagesRead,
      };
    }
  });
}


/** Step "google-view": Google's view, or null. Never fails the analysis; its cost is recorded when it ran. */
export async function lookUpGoogle(read: SiteReadV2, site: { domain: string }, ctx: Ctx): Promise<GoogleView | null> {
  const view = await googleView({
    brandName: read.profile.brandName,
    domain: site.domain,
    industry: read.profile.industry,
    country: read.profile.country,
    area: read.market?.area ?? null,
    language: read.profile.language,
  });
  if (view) {
    await track(ctx.organizationId, {
      kind: "llm",
      websiteId: ctx.websiteId,
      provider: "google",
      model: view.model,
      quantity: 1,
      costUsd: view.costUsd,
      metadata: { purpose: "onboarding_google_view", searches: view.searches, inputTokens: view.usage.inputTokens, outputTokens: view.usage.outputTokens },
    }).catch(() => undefined);
  }
  return view;
}

/** The market, with Google's city where the site named no area (and the business is local). */
export function marketWithGoogle(read: SiteReadV2, view: GoogleView | null): BusinessMarket | null {
  const market = read.market ?? (read.profile.country ? { country: read.profile.country, area: null, language: read.profile.language, servesWidely: false } : null);
  if (!view?.city) return market;
  if (market?.area || market?.servesWidely) return market;
  return { country: market?.country ?? read.profile.country, area: view.city, language: market?.language ?? read.profile.language, servesWidely: false };
}

/**
 * Step "save-business-sheet": the facts sheet, the market, Google's
 * competitors and view, the brand voice where it is empty, and whether to
 * ask the two short questions. Returns what it did, for the run's log.
 */
export async function storeSiteRead(
  websiteId: string,
  read: SiteReadV2,
  view: GoogleView | null,
  saved: { industry: string | null; country: string | null },
): Promise<{ facts: number; voiceFilled: string[]; asked: boolean }> {
  const market = marketWithGoogle(read, view);
  const asked = shouldAsk(saved, market);
  const google = view ? { listing: view.listing, city: view.city, model: view.model, searches: view.searches, sources: view.sources, costUsd: view.costUsd } : null;
  await saveSiteSheet(websiteId, {
    facts: read.facts,
    market,
    competitors: view?.competitors ?? [],
    google,
    pagesRead: read.pagesRead,
    profileModel: read.model,
    askQuestions: asked,
    incomplete: read.fellBack,
  });
  const voiceFilled = await prefillBrandVoice(websiteId, {
    tone: read.voice.tone,
    usps: read.voice.usps,
    facts: read.facts.map((fact) => fact.text),
  });
  return { facts: read.facts.length, voiceFilled, asked };
}
