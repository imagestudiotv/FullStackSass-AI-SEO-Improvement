import "server-only";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import type { MeasureAi } from "@/lib/ai/article-tasks";
import type { ExcludedSeller, SellerContext, VerifiedOffer, VoicePlan } from "@/lib/articles/guard-types";
import { siteScope } from "@/lib/articles/link-guard";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { safeFetch } from "@/lib/net/safe-fetch";
import { businessFactsFor } from "@/lib/quality/facts";

import { bannerOffer, groundedBannerWords, type BannerGuard } from "./banner-guard";
import { bannerContents, bannerHtml, bannerWordsNeeded, readBannerCustom, type BannerLogo, type BannerSettings, type BannerWords } from "./banner-html";
import { writeBannerWords, type BannerTextInput } from "./banner-text";
import { graphicLogoUrl } from "./context";
import { normalHex } from "./look";
import { namesOtherSeller } from "./own-words";

/**
 * The two banners of one new article (banner-html.ts), built from the
 * website as it is now: its Article Settings (migration 0106), its name,
 * home page, brand colour and logo, and the words written for this article
 * (banner-text.ts, one small model call; none when the customer set every
 * text). Called once by the generation job, as its own memoized step, for
 * every website on either quality path; the placing (banner.ts) is pure.
 *
 * THE LOGO is the one the branded graphic would use (context.ts
 * graphicLogoUrl: the customer's upload, the customer story's, the site's
 * own), and only when it is VERIFIED: fetched from a public address within
 * the size and time limits, an image that decodes, at least 16 pixels each
 * way. A copy fitted to the banner is stored with the article's pictures,
 * so the banner does not depend on the site's file staying where it is.
 * Anything else: the clean name badge.
 *
 * GUARDED (lib/articles/article-guard.ts): the words are about the customer's
 * own verified offer, each one checked in code (banner-guard.ts), and the
 * button opens that offer's page when the customer set no address. Without a
 * matching offer or a statement of its own there is nothing to promote: no
 * model call, the neutral banner.
 */

export type ArticleBannersInput = {
  websiteId: string;
  articleId: string;
  title: string;
  targetKeyword: string | null;
  language: string | null;
  /** From the brief: the business's own statements (brand voice selling points and confirmed facts). */
  points: string[];
  /** The website is on the quality switch (lib/quality/switch.ts): its facts sheet is read too. Off, nothing new is read. */
  factsSheet?: boolean;
  /** The safer article writer (ArticleBrief.guarded). Absent or false: exactly as before, and the fields below are not read. */
  guarded?: boolean;
  /** The customer's offers that match the article, the best first (lib/quality/offers.ts). */
  offers?: VerifiedOffer[];
  seller?: SellerContext;
  voice?: VoicePlan;
  /** Sellers this article's research refused, when known: never named either. */
  excludedSellers?: ExcludedSeller[];
};

export type ArticleBannersDeps = {
  measure?: MeasureAi;
  /** Wraps the paid model call: the job's entitlement check and reservation. */
  paid?: <T>(call: () => Promise<T>) => Promise<T>;
  write?: typeof writeBannerWords;
  /** The logo's bytes, or null when it cannot be fetched; safeFetch by default. */
  fetchImage?: (url: string) => Promise<Buffer | null>;
  /** Stores the fitted logo; without it the verified address itself is used. */
  store?: (data: Buffer, contentType: string, name: string) => Promise<string>;
};

export type ArticleBanners = { header: string | null; footer: string | null; siteHosts: string[] };

const DOWNLOAD = { maxBytes: 4 * 1024 * 1024, timeoutMs: 15_000 };

async function download(url: string): Promise<Buffer | null> {
  try {
    const response = await safeFetch(url, DOWNLOAD);
    if (!response.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}

/** The logo checked as described above, or null. */
export async function verifiedLogo(
  url: string | null,
  deps: Pick<ArticleBannersDeps, "fetchImage" | "store"> = {},
): Promise<BannerLogo | null> {
  if (!url || !/^https:\/\//i.test(url)) return null;
  const data = await (deps.fetchImage ?? download)(url);
  if (!data || data.length === 0) return null;
  try {
    const image = sharp(data, { limitInputPixels: 40_000_000, failOn: "error" });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || meta.width < 16 || meta.height < 16) return null;
    if (!deps.store) return { url, width: meta.width, height: meta.height };
    // Twice the banner's height (40 px), for sharp screens.
    const { data: png, info } = await image.resize(480, 80, { fit: "inside", withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    const stored = await deps.store(png, "image/png", "logo");
    return { url: stored, width: info.width, height: info.height };
  } catch {
    return null;
  }
}

/** The banner settings on a website row. */
export function bannerSettingsOf(row: { articleBanners: boolean; articleBannerHeader: boolean; articleBannerFooter: boolean; articleBanner: unknown }): BannerSettings {
  return { enabled: row.articleBanners, header: row.articleBannerHeader, footer: row.articleBannerFooter, custom: readBannerCustom(row.articleBanner) };
}

/** Both banners as HTML (each null when off), or null when the banners are off or the website is gone. */
export async function articleBanners(input: ArticleBannersInput, deps: ArticleBannersDeps = {}): Promise<ArticleBanners | null> {
  const [site] = await db
    .select({
      brandName: websites.brandName,
      domain: websites.domain,
      url: websites.url,
      brandColor: websites.brandColor,
      description: websites.description,
      services: websites.services,
      articleBanners: websites.articleBanners,
      articleBannerHeader: websites.articleBannerHeader,
      articleBannerFooter: websites.articleBannerFooter,
      articleBanner: websites.articleBanner,
    })
    .from(websites)
    .where(eq(websites.id, input.websiteId))
    .limit(1);
  if (!site) return null;
  const settings = bannerSettingsOf(site);
  if (!settings.enabled || (!settings.header && !settings.footer)) return null;

  const name = site.brandName?.trim() || site.domain.replace(/^www\./, "");
  const scope = siteScope({ url: site.url, domain: site.domain });

  const seller = input.seller ?? null;
  // The customer's own address wins, so the offer's page is only used without one.
  const promoted = input.guarded ? bannerOffer((input.offers ?? []).filter((offer) => !namesOtherSeller(`${offer.name}. ${offer.quote}`, { seller, excluded: input.excludedSellers })), scope.hosts) : null;
  const offerUrl = settings.custom.buttonUrl ? null : (promoted?.url ?? null);

  let words: BannerWords | null = null;
  if (bannerWordsNeeded(settings)) {
    // The facts sheet's statements too (prices, packages, awards): only to allow what the business itself says.
    const sheet = input.factsSheet ? await businessFactsFor(input.websiteId).catch(() => null) : null;
    const textInput: BannerTextInput = {
      title: input.title,
      targetKeyword: input.targetKeyword,
      language: input.language,
      brandName: name,
      description: site.description,
      services: Array.isArray(site.services) ? (site.services as unknown[]).filter((s): s is string => typeof s === "string") : [],
      points: [...input.points, ...(sheet?.facts ?? []).filter((fact) => fact.kind !== "contact").map((fact) => fact.text)].slice(0, 20),
    };
    let guard: BannerGuard | null = null;
    if (promoted) {
      const statements = [...input.points, ...(sheet?.facts ?? []).filter((fact) => fact.kind !== "contact").map((fact) => fact.text), ...textInput.services];
      guard = {
        brandName: name,
        offer: promoted.offer,
        toOfferPage: offerUrl !== null,
        own: { offers: promoted.offer ? [promoted.offer] : [], statements, seller, excluded: input.excludedSellers, voice: input.voice ?? null, language: input.language },
      };
      textInput.guard = guard;
    }
    const write = deps.write ?? writeBannerWords;
    // Guarded, with neither an offer nor a statement of its own: nothing to promote, so nothing is asked.
    if (!guard || guard.offer || textInput.points.length > 0) {
      try {
        words = await (deps.paid ? deps.paid(() => write(textInput, deps.measure)) : write(textInput, deps.measure));
      } catch {
        words = null;
      }
    }
    if (guard) words = groundedBannerWords(words, guard, input.language);
  }

  const logo = await verifiedLogo(await graphicLogoUrl(input.websiteId, site).catch(() => null), deps);
  const contents = bannerContents({
    settings,
    brand: { name, color: normalHex(site.brandColor), logo },
    language: input.language,
    // The website's address as added: its home page.
    homeUrl: site.url,
    words,
    ...(offerUrl ? { offerUrl } : {}),
  });
  const options = { siteHosts: scope.hosts };
  return {
    header: contents.header ? bannerHtml(contents.header, options) : null,
    footer: contents.footer ? bannerHtml(contents.footer, options) : null,
    siteHosts: [...scope.hosts],
  };
}
