import "server-only";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import type { MeasureAi } from "@/lib/ai/article-tasks";
import type { ExcludedSeller, SellerContext, VerifiedOffer, VoicePlan } from "@/lib/articles/guard-types";
import { siteScope } from "@/lib/articles/link-guard";
import { readLogoPixels } from "@/lib/brand/page-images";
import { lookReaders, type LookReaders } from "@/lib/brand/read-site-look";
import type { SiteLook } from "@/lib/brand/site-look";
import { siteLookFor, type LookSite } from "@/lib/brand/site-look-store";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { safeFetch } from "@/lib/net/safe-fetch";
import { businessFactsFor } from "@/lib/quality/facts";

import { bannerExtras } from "./banner-extras";
import { bannerOffer, groundedBannerWords, type BannerGuard } from "./banner-guard";
import { bannerContents, bannerHtml, bannerVariant, bannerWordsNeeded, readBannerCustom, type BannerLogo, type BannerSettings, type BannerWords } from "./banner-html";
import { bannerLanguage, bannerOfferKey, bannerTarget, savableBannerWords, type BannerWordsKey } from "./banner-reuse";
import { reuseBannersOn, saveBannerWords, takeSavedBannerWords } from "./banner-reuse-store";
import { bannerWordsPass, checkedBannerText, groundingFor, writeBannerWords, type BannerTextInput } from "./banner-text";
import { graphicLogoUrl } from "./context";
import { normalHex } from "./look";
import { claimsNothing, namesOtherSeller, ownWordsProblem } from "./own-words";

/**
 * The two banners of one new article (banner-html.ts), built from the
 * website as it is now: its Article Settings (migration 0106), its name,
 * home page, brand colour and logo, and the words written for this article
 * (banner-text.ts, one small model call; none when the customer set every
 * text). Called once by the generation job, as its own memoized step, for
 * every website on either quality path; the placing (banner.ts) is pure.
 *
 * THE LOOK is the business's own (17 Dec 2026): the colour it typed in
 * Article Settings always wins; without one, the colours read from its
 * website (lib/brand/site-look-store.ts, at most once per period, no model
 * call). With neither, the neutral look. The layout is one of three, always
 * the same one for a website (bannerVariant). The footer's second button,
 * picture and telephone number come from its own pages (banner-extras.ts),
 * each only when it is really there.
 *
 * THE LOGO is the one the branded graphic would use (context.ts
 * graphicLogoUrl: the customer's upload, the customer story's, the site's
 * own), and only when it is VERIFIED: fetched from a public address within
 * the size and time limits, an image that decodes, at least 16 pixels each
 * way. A copy fitted to the banner is stored with the article's pictures,
 * so the banner does not depend on the site's file staying where it is.
 * Anything else: the clean name badge.
 *
 * SAVED WORDS ("Reuse article banners", Admin > Spending, off by default;
 * banner-reuse.ts): while the switch covers the website, words that passed
 * every check are kept, and a later article of the same website, language,
 * button address and offer uses them instead of a model call, when they pass
 * this article's checks too. Such an article records no banner-words cost.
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
  /** "Lower-cost articles": the words are asked of the cheaper model. Absent or false: as before. */
  lowerCost?: boolean;
};

export type ArticleBannersDeps = {
  measure?: MeasureAi;
  /** Wraps the paid model call: the job's entitlement check and reservation. */
  paid?: <T>(call: () => Promise<T>) => Promise<T>;
  write?: typeof writeBannerWords;
  /** The logo's bytes, or null when it cannot be fetched; safeFetch by default. */
  fetchImage?: (url: string) => Promise<Buffer | null>;
  /** The website's look; siteLookFor by default. */
  look?: (site: LookSite) => Promise<SiteLook | null>;
  /** Reads one of the website's pages; the real reader by default. */
  fetchPage?: LookReaders["page"];
  /** "Reuse article banners" covers the website (banner-reuse-store.ts reuseBannersOn by default). */
  reuseOn?: (websiteId: string) => Promise<boolean>;
  /** Stores the fitted logo; without it the verified address itself is used. */
  store?: (data: Buffer, contentType: string, name: string) => Promise<string>;
};

export type ArticleBanners = { header: string | null; footer: string | null; siteHosts: string[] };

/** One deadline for the pages and the picture an article's footer banner looks for. */
const EXTRAS_DEADLINE_MS = 40_000;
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
    const tone = (await readLogoPixels(data))?.tone;
    const reads = tone ? { tone } : {};
    if (!deps.store) return { url, width: meta.width, height: meta.height, ...reads };
    // Twice the banner's height (40 px), for sharp screens.
    const { data: png, info } = await image.resize(480, 80, { fit: "inside", withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    const stored = await deps.store(png, "image/png", "logo");
    return { url: stored, width: info.width, height: info.height, ...reads };
  } catch {
    return null;
  }
}

/** Which saved words an article may share (banner-reuse.ts): the address its button opens, as bannerContents picks it. */
function bannerKey(input: ArticleBannersInput, buttonUrl: string, guard: BannerGuard | null): BannerWordsKey {
  return { websiteId: input.websiteId, language: bannerLanguage(input.language), target: bannerTarget(buttonUrl), offerKey: bannerOfferKey(guard) };
}

/** A saved-words failure is logged and the article goes on as before: new words, nothing saved. */
const logged =
  <T,>(what: string, value: T) =>
  (error: unknown): T => {
    console.error(`[banner-reuse] could not ${what} the saved banner words; the article goes on as before`, error instanceof Error ? error.message : error);
    return value;
  };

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
    ...(input.lowerCost ? { lowerCost: true } : {}),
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
  if (bannerWordsNeeded(settings)) {
    const write = deps.write ?? writeBannerWords;
    // Guarded, with neither an offer nor a statement of its own: nothing to promote, so nothing is asked.
    if (!guard || guard.offer || textInput.points.length > 0) {
      const key = (await (deps.reuseOn ?? reuseBannersOn)(input.websiteId).catch(() => false))
        ? bannerKey(input, settings.custom.buttonUrl ?? offerUrl ?? site.url, guard)
        : null;
      const saved = key ? await takeSavedBannerWords(key, input.articleId, (one) => bannerWordsPass(one, textInput)).catch(logged("read", null)) : null;
      let written: BannerWords | null = null;
      if (saved) {
        words = saved.words;
      } else {
        try {
          written = await (deps.paid ? deps.paid(() => write(textInput, deps.measure)) : write(textInput, deps.measure));
        } catch {
          written = null;
        }
        words = written;
      }
      if (guard) words = groundedBannerWords(words, guard, input.language);
      const keep = key && !saved ? savableBannerWords(written, words) : null;
      if (key && keep) await saveBannerWords(key, input.articleId, keep).catch(logged("save", undefined));
    } else if (guard) {
      words = groundedBannerWords(words, guard, input.language);
    }
  }

  const look = await (deps.look ?? siteLookFor)({ id: input.websiteId, url: site.url, domain: site.domain, brandName: site.brandName }).catch(() => null);
  const logo = (await verifiedLogo(await graphicLogoUrl(input.websiteId, site).catch(() => null), deps)) ?? (await verifiedLogo(look?.logo?.url ?? null, deps));
  const readers = lookReaders(AbortSignal.timeout(EXTRAS_DEADLINE_MS));
  const grounding = groundingFor(textInput);
  const extras = settings.footer
    ? await bannerExtras(
        {
          look,
          about: `${input.title} ${input.targetKeyword ?? ""}`,
          brandName: name,
          language: input.language,
          buttonUrl: settings.custom.buttonUrl ?? offerUrl ?? site.url,
          homeUrl: site.url,
          offerUrl: promoted?.url ?? null,
          // A menu entry or a page's heading promises nothing: no price, no "free", no other seller, and the article's voice.
          accepts: (text) =>
            guard
              ? claimsNothing(text) && ownWordsProblem(text, { ...guard.own, statements: [...guard.own.statements, text] }) === null
              : // A product's name may have a number in it; a discount may not.
                !/[%€$£]/.test(text) && checkedBannerText(text.replace(/\d+/g, " "), 120, grounding) !== null,
        },
        { page: deps.fetchPage ?? readers.page, image: deps.fetchImage ?? readers.image, store: deps.store },
      ).catch(() => undefined)
    : undefined;

  const typed = normalHex(site.brandColor);
  const contents = bannerContents({
    settings,
    brand: {
      name,
      // The customer's own colour first; its second one only beside the colour it was read with.
      color: typed ?? look?.color ?? null,
      second: typed || settings.custom.color ? null : (look?.second ?? null),
      background: look?.dark ? look.background : null,
      variant: bannerVariant(input.websiteId),
      logo,
    },
    language: input.language,
    // The website's address as added: its home page.
    homeUrl: site.url,
    words,
    ...(offerUrl ? { offerUrl } : {}),
    ...(extras ? { extras } : {}),
  });
  const options = { siteHosts: scope.hosts };
  return {
    header: contents.header ? bannerHtml(contents.header, options) : null,
    footer: contents.footer ? bannerHtml(contents.footer, options) : null,
    siteHosts: [...scope.hosts],
  };
}
