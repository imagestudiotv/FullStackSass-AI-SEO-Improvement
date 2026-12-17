import { and, count, eq, isNotNull, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import { cache } from "react";

import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/workspace/notice";
import { SaveBarSpacer } from "@/components/workspace/save-bar";
import { inManagedNetwork } from "@/lib/articles/review";
import { extraLanguageChoices } from "@/lib/articles/translation-languages";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { getBrandVoice } from "@/lib/brand/actions";
import { db } from "@/lib/db";
import { integrationKeys, siteImages } from "@/lib/db/schema";
import { twoStepArticles } from "@/lib/articles/review";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { ARTICLE_DELIVERY } from "@/lib/i18n/article-delivery";
import { DEC18_SPENDING } from "@/lib/i18n/dec18-spending";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { pluginTranslates } from "@/lib/plugin/protocol";
import { listIntegrations } from "@/lib/publishing/actions";
import { finishedModeOf } from "@/lib/publishing/policy";
import { requireWebsitePage } from "@/lib/tenant";
import { isQualityV2 } from "@/lib/quality/switch";
import { voicePrefilledFor } from "@/lib/quality/voice-prefill";

import { FREE_WORDS, STANDARD_WORDS } from "@/lib/articles/article-length";
import { bodyImageCount } from "@/lib/articles/article-shape";
import { ResearchStatus } from "@/components/articles/research-status";
import { researchMode } from "@/lib/articles/research-types";
import { readBannerCustom } from "@/lib/articles/blocks/banner-html";
import { storedSiteLook } from "@/lib/brand/site-look-store";
import { SITE_COLOURS_COPY } from "@/lib/i18n/dec18-banners";
import { graphicLogoUrl } from "@/lib/articles/blocks/context";
import { ArticleSettingsForm } from "../article-settings-form";
import { languageList } from "./settings-model";
import { GenerationPanel } from "../generation-panel";
import { ArticleSettingsSectionNav } from "./settings-section-nav";

export const dynamic = "force-dynamic";

/** The locale lookup, once per request for the title and the page. */
const messagesFor = cache((userId: string) => getAppMessages(userId));

export async function generateMetadata({
  params,
}: PageProps<"/websites/[websiteId]/publishing">): Promise<Metadata> {
  const { websiteId } = await params;
  // requireWebsite is request-cached, so this is the page's own guard, not a second one.
  const { userId } = await requireWebsitePage(websiteId);
  const { t } = await messagesFor(userId);
  return { title: t.app.article.pageTitle };
}

/**
 * Arrays are edited as one-per-line text, so they are joined for the form and
 * split again by the save action.
 */
const NEWLINE = String.fromCharCode(10);

/**
 * Article Settings: sections A-G in one page, with a section rail on wide
 * screens and the same links as a scrolling row on narrow ones.
 *
 * A-F (ArticleSettingsForm) are kept by the one Save bar; G (GenerationPanel)
 * saves each change immediately, as it always has. Each section says which.
 */
export default async function WebsitePublishingPage({
  params,
}: PageProps<"/websites/[websiteId]/publishing">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId, access } = ctx;
  const { t, locale } = await messagesFor(userId);

  // Paywall. See lib/billing/require-plan.ts. An owner gets requirePlan on
  // the workspace that pays for this site, exactly as before. A guest is
  // judged on this website alone and, if its owner's plan has lapsed, is
  // sent to the dashboard to be told so - never into the owner's checkout.
  await requireWebsitePlan(ctx);

  /*
    Only what this tab renders. Each query is bounded: the brand voice row
    and the plugin key are limit(1), the managed-network check is one row,
    and integrations is this website's connections.
  */
  const [integrations, voice, plugin, managedNetwork, [library]] = await Promise.all([
    listIntegrations(site.id),
    getBrandVoice(site.id),
    // A WordPress plugin that has checked in is a connection too; it keeps
    // no integrations row, so it is looked up on its own.
    db
      .select({ id: integrationKeys.id, siteInfo: integrationKeys.siteInfo })
      .from(integrationKeys)
      .where(
        and(
          eq(integrationKeys.websiteId, site.id),
          isNull(integrationKeys.revokedAt),
          isNotNull(integrationKeys.lastUsedAt),
        ),
      )
      .limit(1),
    // Whether every article is held for the RepGet team's review, which the
    // first-article note has to mention (and must not mention otherwise).
    inManagedNetwork(site.id),
    // The photos the site inventory found in its media library, for "Use photos from my website".
    db.select({ photos: count() }).from(siteImages).where(eq(siteImages.websiteId, site.id)),
  ]);

  // Viewers see every setting, read-only; the save actions refuse them anyway.
  const canEdit = access !== "viewer";
  // Quality v2: which voice fields the site analysis filled in, to mark them "From your site, please check". Not read otherwise.
  const fromSite = isQualityV2(site) ? await voicePrefilledFor(site.id) : undefined;
  // The article banners (lib/articles/blocks/banner-html.ts): the customer's overrides, and the logo for the live preview (no request to the site).
  const bannerCustom = readBannerCustom(site.articleBanner);
  const bannerLogo = await graphicLogoUrl(site.id, site).catch(() => null);
  // Its colours and so on, as read for its last article or with the button (lib/brand/site-look-store.ts): from the database only.
  const siteLook = await storedSiteLook(site);
  // How long its articles are (lib/articles/article-length.ts).
  const onFree = await isFreePlanWebsite(site.id).catch(() => false);
  const lengthCopy = DEC18_SPENDING[locale];
  const words = (value: number) => formatNumber(value, locale);
  const length = {
    free: onFree
      ? {
          range: format(lengthCopy.freeRange, { min: words(FREE_WORDS.min), max: words(FREE_WORDS.max) }),
          hint: lengthCopy.freeHint,
          upgrade: lengthCopy.writeLonger,
          href: `/billing?site=${encodeURIComponent(site.id)}#plan`,
        }
      : null,
    standard: lengthCopy.standard,
    standardHint: format(lengthCopy.standardHint, { words: words(STANDARD_WORDS) }),
  };

  // "Also publish in": the site's other languages, named in the page's language.
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const languageChoices = extraLanguageChoices({ language: site.language, siteLanguages: site.siteLanguages ?? [], pluginLanguages: site.pluginLanguages ?? [] }).map((code) => ({
    code,
    name: names.of(code) ?? code,
  }));
  const pluginVersion = /plugin ([0-9]+[.][0-9]+[.][0-9]+)/.exec(plugin[0]?.siteInfo ?? "")?.[1] ?? null;

  return (
    <>
      <PageHeader title={t.app.article.pageTitle} description={t.app.article.pageDescription} />

      {canEdit ? null : <Notice>{t.app.workspace.viewOnly}</Notice>}
      <ResearchStatus mode={researchMode(site.id)} locale={locale} />

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block">
          <ArticleSettingsSectionNav
            variant="rail"
            t={t.app.article}
            tCommon={t.app.common}
            tWorkspace={t.app.workspace}
          />
        </aside>

        <div className="min-w-0 space-y-6">
          <ArticleSettingsSectionNav
            variant="bar"
            className="lg:hidden"
            t={t.app.article}
            tCommon={t.app.common}
            tWorkspace={t.app.workspace}
          />

          <ArticleSettingsForm
            websiteId={site.id}
            length={length}
            /*
              Whether these settings have ever been saved. Drives the "keep
              the defaults" confirm bar, which exists so a customer who
              changes nothing can still close the checklist step.
            */
            reviewed={site.articleSettingsReviewedAt !== null}
            canEdit={canEdit}
            initial={{
              articleStyle: site.articleStyle,
              internalLinkTarget: site.internalLinkTarget,
              targetWordCount: site.targetWordCount,

              /*
                Null columns become empty strings for the form. A controlled
                input given null warns and then behaves as uncontrolled, and
                the save action turns "" back into null on the way out.
              */
              sitemapUrl: site.sitemapUrl ?? "",
              blogUrl: site.blogUrl ?? "",
              exampleArticleUrl: site.exampleArticleUrl ?? "",

              brandColor: site.brandColor ?? "",
              imageStyle: site.imageStyle,
              featuredImageStyle: site.featuredImageStyle,
              imageBrief: site.imageBrief ?? "",
              imageInstructions: site.imageInstructions ?? "",

              tableOfContents: site.tableOfContents,
              youtubeVideo: site.youtubeVideo,
              authorPerspective: site.authorPerspective,
              mentionSimilarProducts: site.mentionSimilarProducts,
              comparisonTable: site.comparisonTable,
              bodyImages: bodyImageCount(site.bodyImages),
              pictureSource: site.pictureSource === "library" ? "library" : "generate",
              extraLanguages: languageList(site.extraLanguages ?? []),
              faqSection: site.faqSection,
              articleTldr: site.articleTldr,
              articleGraphic: site.articleGraphic,
              articleMap: site.articleMap,
              articleContactCard: site.articleContactCard,
              articleSources: site.articleSources,
              articleRecommended: site.articleRecommended,
              articleBanners: site.articleBanners,
              articleBannerHeader: site.articleBannerHeader,
              articleBannerFooter: site.articleBannerFooter,
              bannerButtonText: bannerCustom.buttonText ?? "",
              bannerButtonUrl: bannerCustom.buttonUrl ?? "",
              bannerHeaderHeadline: bannerCustom.headerHeadline ?? "",
              bannerHeaderLine: bannerCustom.headerLine ?? "",
              bannerFooterHeadline: bannerCustom.footerHeadline ?? "",
              bannerFooterLine: bannerCustom.footerLine ?? "",
              bannerColor: bannerCustom.color ?? "",
              bannerButtonColor: bannerCustom.buttonColor ?? "",
              poweredByLink: site.poweredByLink,

              authorName: site.authorName ?? "",
              authorBio: site.authorBio ?? "",

              /*
                Brand voice, from its own table. Arrays become newline-
                separated text because that is how the customer edits them;
                the save action splits them back. Social links and example
                article URLs are not on this screen and are not sent, so the
                save keeps them (lib/brand/actions.ts).
              */
              tone: voice.tone ?? "",
              vocabulary: voice.vocabulary ?? "",
              avoid: voice.avoid ?? "",
              usps: voice.usps.join(NEWLINE),
              facts: voice.facts.join(NEWLINE),
              articleInstructions: voice.articleInstructions ?? "",
            }}
            languages={{ choices: languageChoices, pluginReady: pluginTranslates(pluginVersion) }}
            library={{
              photos: library?.photos ?? 0,
              readOn: site.inventoryCheckedAt ? formatDate(site.inventoryCheckedAt, locale, { day: "numeric", month: "long", year: "numeric" }) : null,
              status: site.inventoryStatus === "ok" || site.inventoryStatus === "not_wordpress" ? site.inventoryStatus : site.inventoryStatus ? "failed" : null,
            }}
            t={t.app.article}
            tCommon={t.app.common}
            tWorkspace={t.app.workspace}
            fromSite={fromSite}
            fromSiteLabel={t.app.quality.fromSite}
            siteLook={siteLook}
            tColours={SITE_COLOURS_COPY[locale]}
            banner={{
              name: site.brandName?.trim() || site.domain.replace(/^www\./, ""),
              homeUrl: site.url,
              language: site.language,
              // The logo an article's banner would try (it checks it loads first); the preview falls back to the name badge too.
              logo: bannerLogo ? { url: bannerLogo, width: 160, height: 40 } : null,
            }}
          />

          <GenerationPanel
            websiteId={site.id}
            mode={site.generationMode === "manual" ? "manual" : "automatic"}
            days={
              Array.isArray(site.publishingDays)
                ? (site.publishingDays as unknown[]).filter((d): d is number => Number.isInteger(d))
                : []
            }
            finishedMode={finishedModeOf(site)}
            hasIntegration={
              integrations.some((i) => i.status === "connected") ||
              plugin.length > 0
            }
            canEdit={canEdit}
            firstArticleSent={site.firstArticleSentAt !== null}
            firstArticleNote={(await twoStepArticles()) ? ARTICLE_DELIVERY[locale].firstArticleTwoStep : undefined}
            finishedManualLabel={(await twoStepArticles()) ? ARTICLE_DELIVERY[locale].finishedManual : undefined}
            inPartnerNetwork={managedNetwork}
            t={t.app.common}
            tArticle={t.app.article}
            tWorkspace={t.app.workspace}
          />

          {/*
            Room at the end so the fixed save bar never covers the last
            section - a little more on phones, where the bar's words and
            buttons stack and it is taller.
          */}
          {canEdit ? (
            <>
              <SaveBarSpacer />
              <div aria-hidden="true" className="h-8 sm:hidden" />
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
