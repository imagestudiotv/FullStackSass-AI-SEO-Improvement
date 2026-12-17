"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { queueJob } from "@/inngest/send";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { mergeBannerCustom, type BannerCustom } from "@/lib/articles/blocks/banner-html";
import { extraLanguageChoices } from "@/lib/articles/translation-languages";
import { updateBrandVoice } from "@/lib/brand/actions";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { requireEditor } from "@/lib/websites/require-editor";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Every article setting, saved in one call.
 *
 * WHY ONE ACTION AND NOT TWENTY SETTERS: the client asked for a single save.
 * "I think we can have a Save button fixed here, so once we scroll we can
 * save the setting each time we want, instead of having save buttons on each
 * section we scroll." Twenty per-field actions would mean twenty round trips
 * for one press, twenty chances to half-save, and a screen that can end up in
 * a state the customer never chose — some fields written, some not, with
 * nothing saying which.
 *
 * The existing setFinishedMode and setGenerationMode stay. They are used by
 * toggles elsewhere that write immediately and have no Save button of their
 * own; this is the form path, not a replacement.
 */

/** What the form sends. Every field optional: a partial save is legitimate. */
export type ArticleSettingsInput = {
  articleStyle?: string;
  internalLinkTarget?: number;
  /** Null means adaptive — chosen per article rather than fixed. */
  targetWordCount?: number | null;

  sitemapUrl?: string | null;
  blogUrl?: string | null;
  exampleArticleUrl?: string | null;

  brandColor?: string | null;
  imageStyle?: string;
  featuredImageStyle?: string;
  imageBrief?: string | null;
  imageInstructions?: string | null;

  tableOfContents?: boolean;
  youtubeVideo?: boolean;
  authorPerspective?: boolean;
  mentionSimilarProducts?: boolean;
  comparisonTable?: boolean;
  /** Pictures inside the article, besides the cover: 0-3. */
  bodyImages?: number;
  /** "generate" (new pictures) or "library" (the site's own media library; lib/sites/pictures.ts). */
  pictureSource?: string;
  /** A "Frequently asked questions" section at the end. */
  faqSection?: boolean;
  /*
    Article enhancements from Daniel's benchmark article (2026-11-30): the
    six on/off settings of migration 0102. A block that needs facts the
    website does not have is left out of the article even when on.
  */
  /** A "TL;DR" of 4-5 short practical points after the intro. */
  articleTldr?: boolean;
  /** One branded graphic built from the business's own numbers. */
  articleGraphic?: boolean;
  /** A map card with the business's address; only for a business with a physical address. */
  articleMap?: boolean;
  /** A contact card (name, email, phone) after the FAQ. */
  articleContactCard?: boolean;
  /** A "Sources" list of the outside pages the article cites. */
  articleSources?: boolean;
  /** A "Recommended" list of the website's own related articles. */
  articleRecommended?: boolean;
  /*
    The article banners (migration 0106; lib/articles/blocks/banner-html.ts):
    on by default. The texts, link and colours are the customer's own
    overrides; "" or null clears one back to "written for each article"
    (texts), the home page (link) or the brand colour (colours).
  */
  articleBanners?: boolean;
  articleBannerHeader?: boolean;
  articleBannerFooter?: boolean;
  bannerButtonText?: string | null;
  bannerButtonUrl?: string | null;
  bannerHeaderHeadline?: string | null;
  bannerHeaderLine?: string | null;
  bannerFooterHeadline?: string | null;
  bannerFooterLine?: string | null;
  bannerColor?: string | null;
  bannerButtonColor?: string | null;
  poweredByLink?: boolean;
  /** "Also publish in": the site's other languages, as codes ("it", "es"; lib/articles/translations.ts). */
  extraLanguages?: string[];

  authorName?: string | null;
  authorBio?: string | null;

  /* --- Brand voice, merged in from the old "How we write" panel ------ */

  /**
   * These live in brand_voice, not websites, and are written by
   * updateBrandVoice rather than the update below.
   *
   * WHY DELEGATE INSTEAD OF INLINING: that action already validates social
   * and example URLs properly — they are fetched server-side when an article
   * is written and embedded in published pages, so an unchecked value is a
   * request our server makes to wherever somebody typed, and a link on the
   * customer's live site. Re-implementing that here would be a second copy
   * of a security check, and the copy is the one that rots.
   */
  tone?: string | null;
  vocabulary?: string | null;
  avoid?: string | null;
  /** One per line in the UI; the action splits them. */
  usps?: string;
  facts?: string;
  articleInstructions?: string | null;
};

/** Trims, and turns an empty field into null rather than an empty string. */
function text(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * A URL, or null. Anything unparseable is rejected rather than stored.
 *
 * These are read by the writer to find pages worth linking to, so a typo
 * here is a broken link in a published article rather than a cosmetic
 * problem in a form.
 */
function url(
  value: string | null | undefined,
  label: string,
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  const cleaned = text(value);
  if (cleaned === undefined || cleaned === null) return { ok: true, value: cleaned };
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: `${label} must start with http:// or https://` };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: `${label} is not a valid address` };
  }
}

/** The form's banner fields, by the stored object's keys (BannerCustom). */
const BANNER_FIELDS = {
  bannerButtonText: "buttonText",
  bannerButtonUrl: "buttonUrl",
  bannerHeaderHeadline: "headerHeadline",
  bannerHeaderLine: "headerLine",
  bannerFooterHeadline: "footerHeadline",
  bannerFooterLine: "footerLine",
  bannerColor: "color",
  bannerButtonColor: "buttonColor",
} as const satisfies Record<string, keyof BannerCustom>;

/**
 * websites.article_banner after this save: the stored overrides with the
 * fields that were sent written over them (a field not sent keeps its
 * value), checked by readBannerCustom. Undefined when none was sent.
 */
function bannerCustomAfterSave(stored: unknown, input: ArticleSettingsInput): BannerCustom | undefined {
  const sent = (Object.keys(BANNER_FIELDS) as (keyof typeof BANNER_FIELDS)[]).filter((key) => input[key] !== undefined);
  if (sent.length === 0) return undefined;
  return mergeBannerCustom(stored, Object.fromEntries(sent.map((key) => [BANNER_FIELDS[key], input[key] ?? null])));
}

/** Hex colour, or null. */
function hex(value: string | null | undefined): string | null | undefined {
  const cleaned = text(value);
  if (cleaned === undefined || cleaned === null) return cleaned;
  return /^#[0-9a-f]{6}$/i.test(cleaned) ? cleaned.toLowerCase() : undefined;
}

export async function saveArticleSettings(
  websiteId: string,
  input: ArticleSettingsInput,
): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;

  const sitemap = url(input.sitemapUrl, "Sitemap URL");
  if (!sitemap.ok) return { ok: false, error: sitemap.error };
  const blog = url(input.blogUrl, "Main blog address");
  if (!blog.ok) return { ok: false, error: blog.error };
  const example = url(input.exampleArticleUrl, "Example article URL");
  if (!example.ok) return { ok: false, error: example.error };
  const bannerLink = url(input.bannerButtonUrl, "Banner button link");
  if (!bannerLink.ok) return { ok: false, error: bannerLink.error };
  const articleBanner = bannerCustomAfterSave(site.articleBanner, input);

  /**
   * Bounded rather than trusted. These come from a form a customer can edit,
   * and both feed the writer directly: a word count of 100,000 is a bill, and
   * forty internal links in one article is a penalty.
   */
  const links =
    input.internalLinkTarget === undefined
      ? undefined
      : Math.min(Math.max(Math.round(input.internalLinkTarget), 0), 20);

  /*
    Free: every article has the Free length (lib/articles/article-length.ts),
    so a number sent here is not stored, and one saved on a paid plan stays
    for later. The writer applies the limit itself, whatever is stored.
  */
  const lengthFixed = input.targetWordCount !== undefined && (await isFreePlanWebsite(websiteId).catch(() => false));
  const words = lengthFixed
    ? undefined
    : input.targetWordCount === undefined || input.targetWordCount === null
      ? input.targetWordCount
      : Math.min(Math.max(Math.round(input.targetWordCount), 300), 5000);

  // 0-3: each picture is a paid image, and more would crowd the text.
  const pictures =
    input.bodyImages === undefined || !Number.isFinite(input.bodyImages)
      ? undefined
      : Math.min(Math.max(Math.round(input.bodyImages), 0), 3);

  // Anything else is ignored rather than stored: the writer reads only these two.
  const pictureSource = input.pictureSource === "library" || input.pictureSource === "generate" ? input.pictureSource : undefined;

  /*
    Only languages the site itself publishes in (its inventory) and RepGet
    writes. A language newly chosen starts now: articles that went live
    before are not translated (lib/articles/translations.ts).
  */
  const choices = extraLanguageChoices({ language: site.language, siteLanguages: site.siteLanguages ?? [], pluginLanguages: site.pluginLanguages ?? [] });
  const extraLanguages = input.extraLanguages === undefined ? undefined : [...new Set(input.extraLanguages)].filter((code) => choices.includes(code));
  const languageAdded = extraLanguages?.some((code) => !(site.extraLanguages ?? []).includes(code)) ?? false;

  /**
   * Brand voice first, because it is the half that can REFUSE.
   *
   * updateBrandVoice rejects a malformed URL, and a save that wrote the
   * website row and then failed here would leave the screen reporting an
   * error while half the form had already been stored — the customer presses
   * Save again and cannot tell what did or did not land.
   *
   * Only called when at least one voice field was sent, so a save from a
   * form that does not carry them cannot blank the row.
   */
  const touchesVoice =
    input.tone !== undefined ||
    input.vocabulary !== undefined ||
    input.avoid !== undefined ||
    input.usps !== undefined ||
    input.facts !== undefined ||
    input.articleInstructions !== undefined;

  if (touchesVoice) {
    const voice = await updateBrandVoice(websiteId, {
      tone: input.tone,
      vocabulary: input.vocabulary,
      avoid: input.avoid,
      usps: input.usps,
      facts: input.facts,
      articleInstructions: input.articleInstructions,
    });
    if (!voice.ok) return voice;
  }

  await db
    .update(websites)
    .set({
      /*
        Records that the settings were reviewed, whatever was in the form.
        The checklist reads this instead of demanding a brand_voice row -
        keeping every default is a choice, and it used to leave the step
        open forever. See onboarding/launch.ts, the "preferences" step.
      */
      articleSettingsReviewedAt: new Date(),
      articleStyle: input.articleStyle,
      internalLinkTarget: links,
      targetWordCount: words,
      sitemapUrl: sitemap.value,
      blogUrl: blog.value,
      exampleArticleUrl: example.value,
      brandColor: hex(input.brandColor),
      imageStyle: input.imageStyle,
      featuredImageStyle: input.featuredImageStyle,
      imageBrief: text(input.imageBrief),
      imageInstructions: text(input.imageInstructions),
      tableOfContents: input.tableOfContents,
      youtubeVideo: input.youtubeVideo,
      authorPerspective: input.authorPerspective,
      mentionSimilarProducts: input.mentionSimilarProducts,
      comparisonTable: input.comparisonTable,
      bodyImages: pictures,
      pictureSource,
      faqSection: input.faqSection,
      articleTldr: input.articleTldr,
      articleGraphic: input.articleGraphic,
      articleMap: input.articleMap,
      articleContactCard: input.articleContactCard,
      articleSources: input.articleSources,
      articleRecommended: input.articleRecommended,
      articleBanners: input.articleBanners,
      articleBannerHeader: input.articleBannerHeader,
      articleBannerFooter: input.articleBannerFooter,
      articleBanner,
      poweredByLink: input.poweredByLink,
      extraLanguages,
      ...(languageAdded ? { extraLanguagesSince: new Date() } : {}),
      authorName: text(input.authorName),
      authorBio: text(input.authorBio),
      updatedAt: new Date(),
    })
    .where(eq(websites.id, site.id));

  /*
    Pictures from the site's library need the library read: the first time,
    it is read now rather than at the next daily run, so the next article
    already has it (lib/sites/inventory.ts).
  */
  if (pictureSource === "library") {
    const [row] = await db.select({ checkedAt: websites.inventoryCheckedAt }).from(websites).where(eq(websites.id, site.id)).limit(1);
    if (!row?.checkedAt) await queueJob({ name: "sites/inventory.requested", data: { websiteId: site.id } });
  }

  revalidatePath(`/websites/${site.id}/publishing`);
  return { ok: true, data: null };
}
