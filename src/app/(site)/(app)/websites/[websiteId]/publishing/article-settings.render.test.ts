import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Article Settings by behaviour, rendered to static markup (no DOM, so no
 * clicks or dialogs - the browser check covers those): what a viewer can
 * touch, which bar an editor gets, the image-style radio groups, the
 * derived "Match article images" preview, the brand colour's empty state,
 * and the publishing notices.
 */

vi.mock("@/lib/websites/article-settings", () => ({ saveArticleSettings: vi.fn() }));
vi.mock("@/lib/brand/look-actions", () => ({ readWebsiteColours: vi.fn() }));
import { ARTICLE_DELIVERY } from "@/lib/i18n/article-delivery";

vi.mock("@/lib/websites/actions", () => ({ setGenerationMode: vi.fn(), setFinishedMode: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));

import { getMessages } from "@/lib/i18n/messages";
import { STYLE_SAMPLE_VERSION } from "@/lib/websites/style-samples";
import type { SiteLook } from "@/lib/brand/site-look";
import { LOCALES } from "@/lib/i18n/config";
import { SITE_COLOURS_COPY } from "@/lib/i18n/dec18-banners";
import { ArticleSettingsForm, type StoredArticleSettings } from "../article-settings-form";
import { GenerationPanel } from "../generation-panel";

const t = getMessages("en").app;

const STORED: StoredArticleSettings = {
  articleStyle: "expert",
  internalLinkTarget: 3,
  targetWordCount: null,
  sitemapUrl: "",
  blogUrl: "",
  exampleArticleUrl: "",
  brandColor: "",
  imageStyle: "realistic",
  featuredImageStyle: "match",
  imageBrief: "",
  imageInstructions: "",
  tableOfContents: true,
  youtubeVideo: false,
  authorPerspective: true,
  mentionSimilarProducts: true,
  comparisonTable: true,
  bodyImages: 3,
  pictureSource: "generate",
  extraLanguages: "",
  faqSection: true,
  articleTldr: true,
  articleGraphic: false,
  articleMap: false,
  articleContactCard: false,
  articleSources: false,
  articleRecommended: false,
  articleBanners: true,
  articleBannerHeader: true,
  articleBannerFooter: true,
  bannerButtonText: "",
  bannerButtonUrl: "",
  bannerHeaderHeadline: "",
  bannerHeaderLine: "",
  bannerFooterHeadline: "",
  bannerFooterLine: "",
  bannerColor: "",
  bannerButtonColor: "",
  poweredByLink: true,
  authorName: "",
  authorBio: "",
  tone: "",
  vocabulary: "",
  avoid: "",
  usps: "",
  facts: "",
  articleInstructions: "",
};

function form(props: Partial<ComponentProps<typeof ArticleSettingsForm>> = {}) {
  return renderToStaticMarkup(
    createElement(ArticleSettingsForm, {
      websiteId: "site_1",
      initial: STORED,
      reviewed: true,
      canEdit: true,
      t: t.article,
      tCommon: t.common,
      tWorkspace: t.workspace,
      length: { free: null, standard: "Standard", standardHint: "About 1,500 words. Choose Custom to set your own length." },
      // A made-up business, for the banners' preview.
      banner: { name: "Bright Smile Dental", homeUrl: "https://brightsmile.example/", language: "English", logo: null },
      ...props,
    }),
  );
}

describe("words per article", () => {
  it("on a paid plan: the standard length, or the customer's own number", () => {
    const html = form();
    expect(html).toContain("About 1,500 words.");
    expect(html).not.toContain("data-free-length");
    expect(form({ initial: { ...STORED, targetWordCount: 2400 } })).toContain('value="2400"');
  });

  it("on Free: the range, the way to longer articles, and no field, whatever is saved", () => {
    const free = { range: "800 to 1,000 words", hint: "Articles on the Free plan have this length.", upgrade: "Write longer articles", href: "/growth-plan?website=site_1" };
    const html = form({ length: { free, standard: "Standard", standardHint: "" }, initial: { ...STORED, targetWordCount: 2400 } });
    expect(html).toContain("800 to 1,000 words");
    expect(html).toContain("Write longer articles");
    expect(html).toContain('href="/growth-plan?website=site_1"');
    expect(html).not.toContain('id="word-count"');
  });
});

function panel(props: Partial<ComponentProps<typeof GenerationPanel>> = {}) {
  return renderToStaticMarkup(
    createElement(GenerationPanel, {
      websiteId: "site_1",
      mode: "automatic",
      days: [],
      finishedMode: "review",
      hasIntegration: true,
      canEdit: true,
      firstArticleSent: true,
      inPartnerNetwork: false,
      t: t.common,
      tArticle: t.article,
      tWorkspace: t.workspace,
      ...props,
    }),
  );
}

/** The markup of one style radio group: from its opening tag to the next group, or the note under both. */
/** One section of the form, by its id (SECTION_IDS): from its start to the next section. */
function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  const end = html.indexOf("<section", start + 1);
  return html.slice(start, end === -1 ? undefined : end);
}

function group(html: string, labelId: string): string {
  const start = html.indexOf(`role="radiogroup" aria-labelledby="${labelId}"`);
  expect(start).toBeGreaterThan(-1);
  const ends = [html.indexOf('role="radiogroup"', start + 1), html.indexOf(t.article.samplesNote, start)].filter((i) => i > -1);
  return html.slice(start, ends.length > 0 ? Math.min(...ends) : undefined);
}

describe("sections and save rules", () => {
  it("renders sections A-F with their anchors, each saying it is kept by the Save button", () => {
    const html = form();
    for (const id of ["writing-seo", "content-sources", "images-branding", "enhancements", "article-banners", "brand-voice", "author"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html.split(t.workspace.savedWithButton)).toHaveLength(8);
    expect(html).not.toContain(t.workspace.savesImmediately);
  });

  it("marks Writing and publishing as saving immediately, never as part of the Save button", () => {
    const html = panel();
    expect(html).toContain('id="writing-publishing"');
    expect(html).toContain(t.workspace.savesImmediately);
    expect(html).not.toContain(t.workspace.savedWithButton);
  });

  it("gives an editor the save bar, which says what it covers and never claims 'Save all'", () => {
    const html = form();
    expect(html).toContain(t.workspace.noChanges);
    expect(html).toContain(t.article.saveBarNote);
    expect(html).not.toMatch(/save all/i);
  });

  it("lists the six article enhancements of Daniel's benchmark, each with its own switch and one-line description", () => {
    const html = form({ initial: { ...STORED, articleTldr: true, articleSources: true } });
    for (const key of ["articleTldr", "articleGraphic", "articleMap", "articleContactCard", "articleSources", "articleRecommended"] as const) {
      expect(html).toContain(`id="${key}-label"`);
      expect(html).toContain(`aria-describedby="${key}-hint"`);
      expect(html).toContain(t.article[`${key}Hint`].replace(/'/g, "&#x27;"));
    }
    expect(t.article.articleMapHint).toMatch(/^Only for a business with a physical address/);
    expect(t.article.articleGraphicHint).toMatch(/^A branded graphic built from your business's own numbers/);
    // TL;DR and Sources on, the rest off, as stored.
    expect(html).toMatch(/aria-checked="true"[^>]*aria-labelledby="articleTldr-label"|aria-labelledby="articleTldr-label"[^>]*aria-checked="true"/);
    expect(html).toMatch(/aria-checked="false"[^>]*aria-labelledby="articleMap-label"|aria-labelledby="articleMap-label"[^>]*aria-checked="false"/);
  });

  it("offers 'Keep the defaults' while the settings have never been saved", () => {
    expect(form({ reviewed: false })).toContain(t.common.keepDefaults);
    expect(form({ reviewed: true })).not.toContain(t.common.keepDefaults);
  });
});

describe("the colours read from the customer's website", () => {
  const copy = SITE_COLOURS_COPY.en;
  const siteLook: SiteLook = {
    version: 1, host: "brightsmile.example", color: "#0f766e", colorFrom: "button", second: "#f59e0b", dark: false, background: null,
    logo: { url: "https://brightsmile.example/logo.png", width: 400, height: 100, tone: null },
    phone: { text: "020 7946 0958", href: "tel:+442079460958" }, language: "en", links: [],
    picture: { url: "https://brightsmile.example/room.jpg", width: 720, height: 480, alt: "", pageUrl: "https://brightsmile.example/services" },
    page: { url: "https://brightsmile.example/services", text: "Our treatments" },
  };
  const banners = (html: string) => section(html, "article-banners");

  it("has its button, shows what was found, and draws the preview with it", () => {
    const html = form({ siteLook, tColours: copy });
    for (const words of [copy.read, copy.found, copy.main, copy.second, "#0f766e", "#f59e0b"]) expect(html).toContain(words);
    expect(html).not.toContain(copy.yoursWins);
    for (const shown of ["background-color:#0f766e", "https://brightsmile.example/logo.png", "https://brightsmile.example/room.jpg", "Our treatments", "tel:+442079460958"]) expect(banners(html)).toContain(shown);
  });

  it("gives way to the brand colour the customer chose", () => {
    const html = form({ siteLook, tColours: copy, initial: { ...STORED, brandColor: "#c2410c" } });
    expect(html).toContain(copy.yoursWins);
    expect(banners(html)).toContain("background-color:#c2410c");
    expect(banners(html)).not.toMatch(/#0f766e|#f59e0b/);
  });

  it("is only the button before the first read, and the preview keeps its neutral look", () => {
    const html = form({ tColours: copy });
    expect(html).toContain(copy.read);
    expect(html).not.toContain(copy.found);
    expect(banners(html)).toContain('data-repget-block="banner-footer"');
    expect(banners(html)).not.toMatch(/tel:|<img/);
    expect(form({ tColours: copy, canEdit: false })).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Read colours from my website/);
  });

  it("is said in every language of the app", () => {
    const keys = Object.keys(copy).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(SITE_COLOURS_COPY[locale]).sort()).toEqual(keys);
      expect(Object.values(SITE_COLOURS_COPY[locale]).every((text) => text.trim() !== "")).toBe(true);
      if (locale !== "en") expect(SITE_COLOURS_COPY[locale].read).not.toBe(copy.read);
    }
  });
});

describe("a viewer", () => {
  it("gets read-only controls and no save or confirm bar", () => {
    const html = form({ canEdit: false, reviewed: false });
    expect(html).not.toContain(t.common.keepDefaults);
    expect(html).not.toContain(t.workspace.noChanges);
    // Every text field, select, switch and style card is disabled.
    expect(html).toMatch(/<button[^>]*role="combobox"[^>]*disabled=""[^>]*id="article-style"/);
    expect(html).toMatch(/id="tone"[^>]*disabled=""|disabled=""[^>]*id="tone"/);
    expect(html).toMatch(/role="switch"[^>]*disabled=""/);
    expect(html).toMatch(/role="radio"[^>]*disabled=""/);
    expect(html).not.toMatch(/role="switch"(?![^>]*disabled="")[^>]*>/);
  });

  it("is not told how sections are saved, having no Save button and no live controls", () => {
    expect(form({ canEdit: false })).not.toContain(t.workspace.savedWithButton);
    expect(panel({ canEdit: false })).not.toContain(t.workspace.savesImmediately);
    // Editors still see both rules.
    expect(form()).toContain(t.workspace.savedWithButton);
    expect(panel()).toContain(t.workspace.savesImmediately);
  });

  it("cannot change writing or publishing either", () => {
    const html = panel({ canEdit: false });
    expect(html).toMatch(/role="switch"[^>]*disabled=""/);
    expect(html).toMatch(/aria-pressed="true"[^>]*disabled=""/);
    expect(html).not.toMatch(/role="radio"(?![^>]*disabled="")[^>]*>/);
  });
});

describe("image style pickers", () => {
  it("are radio groups with one Tab stop on the selected card, marked in words as well as colour", () => {
    const html = form();
    const body = group(html, "image-style-label");
    expect(body).toContain('role="radiogroup"');
    expect(body.match(/role="radio"/g)).toHaveLength(5);
    expect(body.match(/tabindex="0"/g)).toHaveLength(1);
    expect(body).toMatch(/aria-checked="true" tabindex="0"/);
    expect(body).toContain(t.workspace.selected);
  });

  it("show the versioned 16:9 thumbnails in cards, never the large file", () => {
    const html = form();
    expect(html).toContain(`/style-samples/body-realistic.webp?v=${STYLE_SAMPLE_VERSION}`);
    expect(html).toContain(`/style-samples/featured-sketch.webp?v=${STYLE_SAMPLE_VERSION}`);
    expect(html).not.toContain("-large.webp");
    expect(html).toMatch(/width="640" height="360"/);
  });

  it("give every example its own labelled preview button, separate from the radio", () => {
    const html = form();
    expect(html).toContain('aria-label="Preview the Sketch example"');
    expect(html).toContain('aria-label="Preview the Brand &amp; Text example"');
  });

  it("show 'Match article images' as the CURRENT image style, keeping the stored value 'match'", () => {
    const realistic = group(form({ initial: { ...STORED, imageStyle: "realistic" } }), "cover-style-label");
    expect(realistic).toContain("Currently follows: Realistic");
    expect(realistic).toContain(`/style-samples/body-realistic.webp?v=${STYLE_SAMPLE_VERSION}`);

    const sketch = group(form({ initial: { ...STORED, imageStyle: "sketch" } }), "cover-style-label");
    expect(sketch).toContain("Currently follows: Sketch");
    expect(sketch).toContain(`/style-samples/body-sketch.webp?v=${STYLE_SAMPLE_VERSION}`);
    // "match" is still the selected card.
    expect(sketch).toMatch(/role="radio" aria-checked="true"(?:(?!role="radio")[\s\S])*Match article images/);
  });

  it("describe what production makes: one image per article, Brand & Text without a headline", () => {
    // The images section: the banners' own "headline" fields are another section.
    const html = section(form(), "images-branding");
    expect(html).toContain(t.article.imageStyleHint);
    expect(html).toContain("A photo with a bold colour panel along one edge.");
    expect(html).not.toMatch(/headline/i);
    expect(html).not.toContain("inside the article body");
    expect(html).not.toContain("Your colours");
  });

  it("say so when the stored style is not one of the cards, and leave it selected as stored", () => {
    const html = form({ initial: { ...STORED, imageStyle: "legacy-style" } });
    expect(html).toContain("Your saved choice (legacy-style) is not one of these styles.");
    expect(group(html, "image-style-label")).not.toContain('aria-checked="true"');
  });
});

describe("article banners", () => {
  it("are on by default, with both banners, their fields and a live preview of both", () => {
    const html = section(form(), "article-banners");
    expect(html).toContain(t.article.sectionBanners);
    expect(html).toContain('id="articleBanners-label"');
    expect(html).toContain('id="banner-button-url"');
    expect(html).toContain(t.article.bannerPreview);
    expect(html).toContain('data-repget-block="banner-header"');
    expect(html).toContain('data-repget-block="banner-footer"');
  });

  it("preview the customer's own words and colours", () => {
    const html = section(
      form({ initial: { ...STORED, bannerButtonText: "Book a cleaning", bannerFooterHeadline: "Smile again", bannerColor: "#1d4ed8" } }),
      "article-banners",
    );
    expect(html).toContain("Book a cleaning");
    expect(html).toContain("Smile again");
    expect(html).toContain("background-color:#1d4ed8");
  });

  it("hide their fields and say so in the preview when switched off", () => {
    const html = section(form({ initial: { ...STORED, articleBanners: false } }), "article-banners");
    expect(html).not.toContain('id="banner-button-url"');
    expect(html).not.toContain("data-repget-block");
    expect(html).toContain(t.article.bannerPreviewOff);
  });
});

describe("brand colour", () => {
  it("shows an explicit 'No colour set' instead of a black swatch beside a placeholder colour", () => {
    const html = form({ initial: { ...STORED, brandColor: "" } });
    expect(html).toContain(t.article.noColour);
    expect(html).not.toContain("#003388\"");
    expect(html).not.toContain("background-color:#000000");
  });

  it("draws the swatch from the same value as the text box", () => {
    // The brand colour's own field: the banners' colours, empty here, are another section.
    const html = section(form({ initial: { ...STORED, brandColor: "#00aaff" } }), "images-branding");
    expect(html).toContain("background-color:#00aaff");
    expect(html).not.toContain(t.article.noColour);
  });

  it("marks a stored value that is not a colour instead of painting it black", () => {
    const html = form({ initial: { ...STORED, brandColor: "#038" } });
    expect(html).toContain(t.article.invalidColour);
    expect(html).not.toContain("background-color:#000000");
  });
});

describe("publishing notices", () => {
  it("mentions the first-article rule only while the first article is still to come", () => {
    expect(panel({ firstArticleSent: false })).toContain(t.article.firstArticleOnly);
    expect(panel({ firstArticleSent: true })).not.toContain(t.article.firstArticleOnly);
  });

  it("says what is true of the first article under the two-step flow", () => {
    const note = ARTICLE_DELIVERY.en.firstArticleTwoStep;
    const html = panel({ firstArticleSent: false, firstArticleNote: note });
    expect(html).toContain(note);
    expect(html).not.toContain(t.article.firstArticleOnly);
    expect(panel({ firstArticleSent: true, firstArticleNote: note })).not.toContain(note);
  });

  it("names the manual mode for what it is under the two-step flow", () => {
    const html = panel({ finishedManualLabel: ARTICLE_DELIVERY.en.finishedManual });
    expect(html).toContain(ARTICLE_DELIVERY.en.finishedManual);
    expect(html).not.toContain(t.common.finishedReview);
    expect(panel()).toContain(t.common.finishedReview);
  });

  it("mentions the Partner Network review only for a website in it", () => {
    expect(panel({ inPartnerNetwork: true })).toContain(t.article.networkReview);
    expect(panel({ inPartnerNetwork: false })).not.toContain(t.article.networkReview);
  });

  it("links to Integrations when nothing is connected", () => {
    const html = panel({ hasIntegration: false });
    expect(html).toContain(t.common.connectWebsiteFirst);
    expect(html).toContain('href="/websites/site_1/integrations"');
    expect(panel({ hasIntegration: true })).not.toContain(t.common.connectWebsiteFirst);
  });

  it("names writing days in full for screen readers and says they follow UTC", () => {
    const html = panel({ days: [1, 2] });
    expect(html).toContain('aria-label="Monday"');
    expect(html).toContain(t.article.daysUtc);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Monday"|aria-label="Monday"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*aria-label="Sunday"|aria-label="Sunday"[^>]*aria-pressed="false"/);
  });
});

describe("every language", () => {
  it("has every Article Settings string, none of them empty", () => {
    const paths = (value: unknown, prefix = ""): string[] =>
      Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
        typeof child === "object" && child !== null ? paths(child, `${prefix}${key}.`) : [`${prefix}${key}`],
      );
    const english = paths(getMessages("en").app.article).sort();
    for (const locale of ["es", "fr", "it", "de", "ro"] as const) {
      const article = getMessages(locale).app.article;
      expect(paths(article).sort(), locale).toEqual(english);
      for (const path of english) {
        const text = path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], article);
        expect(typeof text === "string" && text.trim().length > 0, `${locale} ${path}`).toBe(true);
      }
    }
  });

  it("has a label and hint for every image style id", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const article = getMessages(locale).app.article;
      for (const id of ["sketch", "watercolour", "realistic", "illustration", "brand-text"]) {
        expect(article.bodyImageStyles[id]?.label, `${locale} body ${id}`).toBeTruthy();
        expect(article.bodyImageStyles[id]?.hint, `${locale} body ${id}`).toBeTruthy();
      }
      for (const id of ["sketch", "watercolour", "illustration", "match"]) {
        expect(article.coverImageStyles[id]?.label, `${locale} cover ${id}`).toBeTruthy();
      }
    }
  });
});

describe("where pictures come from (client, 2026-10-20)", () => {
  it("offers new pictures or the website's own photos, new ones by default", () => {
    const html = form();
    expect(html).toContain(t.article.pictureSourceLabel);
    // React writes value and checked last, so the attributes are matched in any order.
    expect(html).toMatch(/<input(?=[^>]*name="picture-source")(?=[^>]*value="generate")(?=[^>]*checked="")[^>]*>/);
    expect(html).toMatch(/<input(?=[^>]*name="picture-source")(?=[^>]*value="library")(?![^>]*checked="")[^>]*>/);
    expect(html).toContain(t.article.pictureSourceLibraryHint);
    // Nothing about the library while new pictures are chosen.
    expect(html).not.toContain("found in your media library");
  });

  it("says what was found in the site's library, or why it could not be read", () => {
    const library = (status: "ok" | "not_wordpress" | "failed" | null, readOn: string | null = "20 October 2026") =>
      form({ initial: { ...STORED, pictureSource: "library" }, library: { photos: 863, readOn, status } });
    expect(library("ok")).toContain("863 photos found in your media library, read on 20 October 2026.");
    expect(library("not_wordpress")).toContain("this works with WordPress sites whose public REST API is on");
    expect(library("failed")).toContain("did not let us read its media library on 20 October 2026");
    expect(library(null, null)).toContain(t.article.libraryNotRead);
  });
});

describe("also publish in (client, 2026-10-20)", () => {
  const CHOICES = [{ code: "it", name: "Italian" }, { code: "es", name: "Spanish" }];

  it("is offered only when the site publishes in more than one language", () => {
    expect(form()).not.toContain(t.article.extraLanguagesLabel);
    const html = form({ languages: { choices: CHOICES, pluginReady: true } });
    expect(html).toContain(t.article.extraLanguagesLabel);
    // React escapes the apostrophe in "plan's": the sentence up to it.
    expect(html).toContain(t.article.extraLanguagesHint.split("'")[0]);
    expect(html).toMatch(/<input(?=[^>]*name="extra-languages")(?=[^>]*value="it")(?![^>]*checked="")[^>]*>/);
  });

  it("shows what is ticked, and says when the plugin must be updated first", () => {
    const ticked = (pluginReady: boolean) => form({ initial: { ...STORED, extraLanguages: "es,it" }, languages: { choices: CHOICES, pluginReady } });
    expect(ticked(true)).toMatch(/<input(?=[^>]*name="extra-languages")(?=[^>]*value="es")(?=[^>]*checked="")[^>]*>/);
    expect(ticked(true)).not.toContain(t.article.extraLanguagesNeedPlugin);
    expect(ticked(false)).toContain(t.article.extraLanguagesNeedPlugin);
  });
});
