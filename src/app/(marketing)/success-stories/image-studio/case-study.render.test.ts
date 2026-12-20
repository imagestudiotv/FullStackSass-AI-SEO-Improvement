import { existsSync } from "node:fs";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { CASE_STUDY_COPY, caseStudyReport, DEFAULT_REPORT, IMAGE_STUDIO, type CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";
import { imageStudioDefaults } from "@/lib/success-stories/image-studio-defaults";
import type { ImageStudioStory, MonthlyUpdate } from "@/lib/success-stories/image-studio-fields";

import LocalisedImageStudioCaseStudyPage from "@/app/(localized)/[locale]/(pages)/success-stories/image-studio/page";
import { SuccessStoriesContent } from "../../success-stories-content";
import { CaseStudyPage, caseStudyMetadata, clicksChart, dates } from "./case-study";
import { InlineText, plainText } from "./inline-text";

/**
 * The first case study (client, 2026-10-15): Image Studio, in every language,
 * with real numbers only, the same-owner line always shown, and the Success
 * Stories page leading with it. Since 2026-12-16 in the client's new design:
 * the latest report first, the October reading kept under "Original report".
 */

beforeAll(() => {
  process.env.NEXT_PUBLIC_APP_URL = "https://www.repget.com";
});
afterAll(() => {
  delete process.env.NEXT_PUBLIC_APP_URL;
});

const render = (locale: (typeof LOCALES)[number]) => renderToStaticMarkup(createElement(CaseStudyPage, { locale }));
const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const jsonLd = (html: string) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "[]");

describe("the Image Studio case study", () => {
  it("signs the owner's quote as the owner of Image Studio and RepGet, in every language", () => {
    for (const locale of LOCALES) {
      expect(CASE_STUDY_COPY[locale].quoteBy, locale).toMatch(/Image Studio.*RepGet/);
      expect(render(locale), locale).toContain(`>${esc(format(CASE_STUDY_COPY[locale].quoteBy, { name: IMAGE_STUDIO.owner }))}<`);
    }
  });

  it("claims no growth in the original report's title", () => {
    for (const locale of LOCALES) expect(CASE_STUDY_COPY[locale].title, locale).toMatch(/RepGet/);
    expect(CASE_STUDY_COPY.en.title).not.toMatch(/growth|grow/i);
    expect(CASE_STUDY_COPY.de.title).not.toMatch(/wächst/);
  });

  it("shows the real figures, formatted for the language", () => {
    const en = render("en");
    expect(en).toContain(">291<");
    expect(en).toContain("≈ 4,500");
    expect(en).toContain("About 1,400 words each.");
    expect(en).toContain("2 pages kept out of Google by a noindex tag.");
    expect(en).toContain("scored the site 94 out of 100 on the 25 pages it read");
    const it = render("it");
    // Italian groups digits from five up (CLDR): 4500, 12.500.
    expect(it).toContain("≈ 4500");
    expect(it).toContain("Circa 1400 parole ciascuno.");
    expect(it).toContain(">13,5<");
  });

  it("writes the first of the month the way each language does", () => {
    expect(dates("fr").long("2026-10-01")).toBe("1er octobre 2026");
    expect(dates("fr").long("2026-10-12")).toBe("12 octobre 2026");
    expect(dates("it").dayMonth("2026-10-01")).toBe("1° ottobre");
    expect(dates("en").long("2026-10-01")).toBe("1 October 2026");
    expect(render("fr")).toContain("Étude de cas · depuis le 1er octobre 2026");
  });

  it("draws the weekly clicks to scale, marking RepGet's first day", () => {
    const chart = clicksChart();
    expect(chart.axisMax).toBe(160);
    expect(chart.ticks).toEqual([40, 80, 120, 160]);
    // 1 October: three days into the ninth of ten weeks.
    expect(chart.startAt).toBeCloseTo(((8 + 3 / 7) / 10) * 100, 5);
    // The range before RepGet: whole weeks only.
    expect([chart.min, chart.max]).toEqual([41, 105]);
    // Only a week that began on or after the first day is highlighted.
    expect(chart.bars.filter((bar) => bar.after).map((bar) => bar.start)).toEqual(["2026-10-05"]);
    // The bars end on the last week's Sunday.
    expect(chart.end).toBe("2026-10-11");

    const html = render("en");
    const bars = [...html.matchAll(/data-week="([\d-]+)"[^>]*style="height:([\d.]+)%"/g)].map((match) => [match[1], Number(match[2])]);
    expect(bars).toHaveLength(IMAGE_STUDIO.weeks.length);
    expect(bars.at(-1)).toEqual(["2026-10-05", (146 / 160) * 100]);
    expect(html).toContain("Weekly clicks from Google, 3 August to 11 October 2026:");
    // Each month is named once, under its first week.
    const labels = /data-week-days=""[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
    expect([...labels.matchAll(/<br\/>([A-Za-z]+)<\/span>/g)].map((match) => match[1])).toEqual(["Aug", "Sept", "Oct"]);
    // Every value is also in the table under "Show the numbers".
    expect(html.match(/<tr data-row="/g)).toHaveLength(IMAGE_STUDIO.weeks.length);
  });

  it("keeps the starting point in line with the weeks it comes from", () => {
    const weeks = IMAGE_STUDIO.weeks.filter((week) => week.start >= IMAGE_STUDIO.baselineFrom && week.start <= IMAGE_STUDIO.baselineTo);
    expect(weeks).toHaveLength(8);
    const average = (pick: (week: (typeof weeks)[number]) => number) => weeks.reduce((sum, week) => sum + pick(week), 0) / weeks.length;
    expect(Math.round(average((week) => week.clicks))).toBe(IMAGE_STUDIO.baseline.clicks);
    expect(Math.round(average((week) => week.impressions) / 100) * 100).toBe(IMAGE_STUDIO.baseline.impressions);
    expect(Math.round(average((week) => week.position))).toBe(IMAGE_STUDIO.baseline.position);
  });

  /*
    The sentences written for this month's counts. When a count changes, its
    test fails until the words in every language are brought up to date
    (then change the expected value here).
  */
  it("has words that still match this month's counts", () => {
    const daysWriting = (Date.parse(IMAGE_STUDIO.writtenTo) - Date.parse(IMAGE_STUDIO.started)) / 86_400_000;
    expect(daysWriting, 'figures.written says "in two weeks"').toBeLessThanOrEqual(14);
    expect(IMAGE_STUDIO.aiMentions, 'figures.ai says "no mentions yet", aiStart "in none of"').toBe(0);
    expect(IMAGE_STUDIO.liveArticles, 'resultsBody says "the first two"').toHaveLength(2);
    expect(IMAGE_STUDIO.aiChecks).toBeGreaterThan(0);
  });

  it("quotes the owner by name, as the owner of both, with the first day's numbers", () => {
    const en = render("en");
    expect(en).toContain("291 keywords and a plan for 35 articles");
    expect(en).toContain(">Dimitri Kuliuk, owner of Image Studio and RepGet<");
    expect(render("it")).toContain(">Dimitri Kuliuk, proprietario di Image Studio e di RepGet<");
  });

  it("links the live articles, marked English on other languages and announced as opening a new tab", () => {
    const en = render("en");
    const it = render("it");
    const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const newTab = esc(getMessages("en").home.opensInNewTab);
    for (const article of IMAGE_STUDIO.liveArticles) {
      expect(en).toMatch(
        new RegExp(`<a href="${literal(article.url)}" target="_blank" rel="noopener"[^>]*><span>${literal(article.title)}</span><span class="sr-only"> ${literal(newTab)}</span></a>`),
      );
      expect(it).toContain(`<span lang="en">${article.title}</span>`);
    }
  });

  it("links within its language, with the same trail in the page and its structured data", () => {
    const html = render("it");
    expect(html).toContain('href="/it/success-stories"');
    expect(html).toContain('href="/it/@imagestudio"');
    expect(html).toContain('href="/sign-up"');
    const [article, breadcrumbs] = jsonLd(html);
    expect(article).toMatchObject({
      "@type": "Article",
      headline: "Un'attività creativa. Una presenza che cresce.",
      alternativeHeadline: CASE_STUDY_COPY.it.title,
      inLanguage: "it",
      url: "https://www.repget.com/it/success-stories/image-studio",
      datePublished: IMAGE_STUDIO.published,
      dateModified: IMAGE_STUDIO.report.published,
      about: {
        "@type": "Organization",
        name: "Image Studio",
        url: "https://imagestudio.com",
        // Both Organizations carry a logo (Ahrefs, 2026-12-08).
        logo: { "@type": "ImageObject", url: "https://www.repget.com/images/testimonials/image-studio.webp", width: 128, height: 128 },
      },
      publisher: { logo: { "@type": "ImageObject", url: "https://www.repget.com/icon-512.png" } },
      // Named here, not only by @id: on this page a bare reference is an author without a name.
      author: { "@type": "Organization", "@id": "https://www.repget.com/#organization", name: "RepGet", url: "https://www.repget.com/" },
    });
    expect(breadcrumbs.itemListElement.map((item: { item: string }) => item.item)).toEqual([
      "https://www.repget.com/it/success-stories",
      "https://www.repget.com/it/success-stories/image-studio",
    ]);
    // The names Google is given are the ones the visible trail shows.
    const trail = /<nav [^>]*>((?:(?!<\/nav>)[\s\S])*?aria-current="page"[\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
    const visible = [...trail.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((match) => match[1]).concat("Image Studio");
    expect(breadcrumbs.itemListElement.map((item: { name: string }) => item.name)).toEqual(visible);
  });

  it("is one page in every language for search engines", () => {
    const meta = caseStudyMetadata("it");
    expect(meta.title).toBe("Caso di studio: Image Studio");
    expect(meta.alternates?.canonical).toBe("/it/success-stories/image-studio");
    expect(Object.keys(meta.alternates?.languages ?? {}).sort()).toEqual(["de", "en", "es", "fr", "it", "ro", "x-default"]);
  });

  it("is a 404 under /en and under a language the site does not have", async () => {
    for (const locale of ["en", "xx"]) {
      await expect(LocalisedImageStudioCaseStudyPage({ params: Promise.resolve({ locale }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    }
  });

  it("has every placeholder of the English text in every language, and no other", () => {
    const placeholders = (value: unknown, path = ""): string[] =>
      typeof value === "string"
        ? [...value.matchAll(/\{(\w+)\}/g)].map((match) => `${path}:${match[1]}`)
        : Array.isArray(value)
          ? value.flatMap((entry, index) => placeholders(entry, `${path}[${index}]`))
          : value && typeof value === "object"
            ? Object.entries(value).flatMap(([key, entry]) => placeholders(entry, `${path}.${key}`))
            : [];
    const english = placeholders(CASE_STUDY_COPY.en).sort();
    for (const locale of LOCALES) expect(placeholders(CASE_STUDY_COPY[locale]).sort(), locale).toEqual(english);
  });
});

const numbers = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe("the 2026-12-16 design", () => {
  it("works every figure out from the report and the weeks before RepGet", () => {
    const report = caseStudyReport();
    // Eight weeks, brought to 28 days.
    expect(report.clicks.baseline).toBe(283);
    expect(report.impressions.baseline).toBe(18059);
    expect(report.clicks.multiple.toFixed(2)).toBe("2.34");
    expect(Math.round(report.clicks.increase * 100)).toBe(134);
    expect(Math.round(report.impressions.increase * 100)).toBe(216);
    expect((report.ctr * 100).toFixed(1)).toBe("1.2");
    expect(report.clicks.share).toBeCloseTo(42.6, 1);
    expect(report.impressions.share).toBeCloseTo(31.8, 1);
  });

  it("shows the report in the page's language", () => {
    const en = render("en");
    for (const shown of ["2.34×", "+134%", "+216%", "665", "56.8K", "14.4", "1.2%", "283", "18,059", "56,800", "94/100"]) expect(en, shown).toContain(`>${shown}<`);
    expect(en).toContain("↑ 134%");
    expect(en).toContain("Published 2 December 2026");
    expect(en).toContain("October 2026 – ongoing");
    const de = numbers(render("de"));
    for (const shown of ["2,34×", "+134 %", "+216 %", "14,4", "1,2 %", "18.059", "56.800"]) expect(de, shown).toContain(`>${shown}<`);
    expect(numbers(render("es"))).toContain("Octubre de 2026 – en curso");
  });

  it("has every part, one h1 and a heading order without gaps, in every language", () => {
    for (const locale of LOCALES) {
      const html = render(locale);
      const st = CASE_STUDY_COPY[locale].story;
      for (const id of ["business", "results", "video", "strategy", "journal", "evidence", "faq", "original-report"]) {
        expect(count(html, new RegExp(`\\sid="${id}"`, "g")), `${locale} #${id}`).toBe(1);
        expect(html, `${locale} link to #${id}`).toContain(`href="#${id}"`);
      }
      const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
      expect(levels[0], locale).toBe(1);
      expect(levels.filter((level) => level === 1), locale).toHaveLength(1);
      levels.reduce((before, level) => {
        expect(level - before, `${locale}: h${before} then h${level}`).toBeLessThanOrEqual(1);
        return level;
      });
      for (const words of [st.heroAccent, st.businessText, st.resultsTitle, st.videoTitle, st.strategyTitle, st.journalTitle, st.evidenceTitle, st.ownershipText, st.ctaNote.replace("{trial}", "3"), CASE_STUDY_COPY[locale].faqTitle, CASE_STUDY_COPY[locale].ctaTitle]) {
        expect(html, `${locale}: ${words}`).toContain(esc(words));
      }
      // No {marker} left in the text, and none of the design's preview notes.
      expect(html.replace(/<script[\s\S]*?<\/script>/g, ""), locale).not.toMatch(/\{\w+\}/);
      expect(html, locale).not.toMatch(/before publishing|Design preview|Preview uses/);
    }
  });

  it("says that Image Studio and RepGet share an owner, and does not credit RepGet alone", () => {
    const en = render("en");
    expect(en).toContain("Image Studio and RepGet share an owner.");
    expect(en).toContain("do not establish that RepGet alone caused the growth");
  });

  it("has the before and after tabs as radio buttons, with both comparisons in the HTML", () => {
    const en = render("en");
    expect(count(en, /<input type="radio"/g)).toBe(2);
    expect(count(en, /checked=""/g)).toBe(1);
    for (const id of ["metric-clicks", "metric-impressions"]) expect(en).toContain(`<label for="${id}"`);
    const panel = (key: string) => new RegExp(`data-metric="${key}"[\\s\\S]*?style="width:([\\d.]+)%"`).exec(en)?.[1];
    expect(panel("clicks")).toBe("42.6");
    expect(panel("impressions")).toBe("31.8");
  });

  it("loads nothing of YouTube's player before a press, and links the video", () => {
    const en = render("en");
    expect(en).toContain('data-youtube="OGlQNjqd26g"');
    expect(en).not.toContain("<iframe");
    expect(en).not.toContain("youtube-nocookie");
    expect(en).toContain('href="https://www.youtube.com/watch?v=OGlQNjqd26g"');
    // No VideoObject without the upload date Google asks for.
    expect(jsonLd(en).some((node: { "@type": string }) => node["@type"] === "VideoObject")).toBe(IMAGE_STUDIO.video.uploadDate !== null);
  });

  it("serves its picture itself, with its size and a description", () => {
    expect(IMAGE_STUDIO.banner.src).toMatch(/^\/images\/.+\.(webp|avif)$/);
    expect(existsSync(path.join(process.cwd(), "public", IMAGE_STUDIO.banner.src))).toBe(true);
    const picture = /<img [^>]*alt="Image Studio photograph: [^"]+"[^>]*>/.exec(render("en"))?.[0] ?? "";
    expect(picture).toContain('width="1920" height="1280"');
    expect(picture).toContain(encodeURIComponent(IMAGE_STUDIO.banner.src));
    expect(picture).toContain('fetchPriority="high"');
    expect(picture).not.toContain('loading="lazy"');
  });

  it("publishes as questions exactly the ones it shows, links as plain words", () => {
    for (const locale of LOCALES) {
      const html = december(locale, "2027-01-15");
      const faq = jsonLd(html).find((node: { "@type": string }) => node["@type"] === "FAQPage");
      expect(faq.mainEntity, locale).toHaveLength(10);
      for (const item of faq.mainEntity) {
        expect(html, locale).toContain(`<summary>${esc(item.name)}</summary>`);
        expect(item.acceptedAnswer.text, locale).not.toMatch(/\]\(|[{}]/);
      }
    }
    // Nothing to say about the next report while no date is set.
    expect(jsonLd(december("en", null)).find((node: { "@type": string }) => node["@type"] === "FAQPage").mainEntity).toHaveLength(9);
    const en = december("en", "2027-01-15");
    expect(en).toContain("The next update is planned for 15 January 2027.");
    expect(en).toContain('<a href="#original-report">see the original case study and article links</a>');
    expect(december("it", "2027-01-15")).toContain('<a href="/sign-up">account RepGet gratuito</a>');
  });

  it("turns only its own link forms into links", () => {
    const text = (value: string) => renderToStaticMarkup(createElement(InlineText, { text: value, locale: "it", newTab: "(nuova scheda)" }));
    expect(text("See [plans](/pricing).")).toBe('See <a href="/it/pricing">plans</a>.');
    expect(text("Blog - https://example.com/a-b.")).toContain('<a href="https://example.com/a-b" target="_blank" rel="noopener">https://example.com/a-b<span');
    for (const plain of ["[x](javascript:alert(1))", "[x](//example.com)", "[x](http://example.com)"]) expect(text(plain)).toBe(plain);
    expect(text("<b>bold</b>")).toBe("&lt;b&gt;bold&lt;/b&gt;");
    expect(plainText("Read [this](#faq) or https://example.com/a now")).toBe("Read this or https://example.com/a now");
  });
});

/** The page with the December dates, as saved in the admin. */
function december(locale: (typeof LOCALES)[number], nextUpdate: string | null) {
  return renderToStaticMarkup(createElement(CaseStudyPage, { locale, story: { settings: { ...imageStudioDefaults(), updatedOn: "2026-12-02", nextUpdate }, updates: [] } }));
}

describe("a search report saved in the admin", () => {
  const reported = (locale: (typeof LOCALES)[number], over: Partial<CaseStudyReportNumbers>) =>
    renderToStaticMarkup(createElement(CaseStudyPage, { locale, story: { settings: imageStudioDefaults(), updates: [], report: { ...DEFAULT_REPORT, ...over } } }));
  const words = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "");
  /** The growth sentences, which must not stand over numbers that do not bear them out. */
  const doubledWords = (locale: (typeof LOCALES)[number]) => [CASE_STUDY_COPY[locale].story.heroText, CASE_STUDY_COPY[locale].story.doubled.title].map(esc);

  it("is followed by every figure, bar, sentence and the data for Google, in every language", () => {
    // 90 days: the baseline is 908 clicks, 58,047 impressions; 71 and 4,500 a week.
    const over = { published: "2027-01-12", days: 90, clicks: 2739, impressions: 231429, position: 9.8, auditScore: 97 };
    const en = reported("en", over);
    for (const shown of ["3.00×", "+200%", "+300%", "2,739", "231.4K", "9.8", "1.2%", "908", "58,047", "231,429", "97/100"]) expect(en, shown).toContain(`>${shown}<`);
    expect(en).toContain("Published 12 January 2027");
    expect(en).toContain("Latest reported 90-day performance.");
    expect(en).toContain("The latest 90-day report is compared");
    expect(en).toContain("approximately +200% for clicks and +300% for impressions");
    expect(en).toContain("Search impressions increase by 300%.");
    expect(en).toContain('data-month="2027-01"');
    expect(en).not.toContain('data-month="2026-12"');
    expect(en).toContain(">Updated 12 January 2027<");
    expect(jsonLd(en)[0].dateModified).toBe("2027-01-12");
    for (const locale of LOCALES) {
      const html = reported(locale, over);
      for (const old of ["134", "216", "665", "2.34", "2,34", "94/100"]) expect(words(html).replace(/<[^>]+>/g, "|"), `${locale}: ${old}`).not.toContain(old);
      expect(words(html), locale).not.toMatch(/\{\w+\}/);
      for (const sentence of doubledWords(locale)) expect(html, locale).toContain(sentence);
      const answers = JSON.stringify(jsonLd(html).find((node: { "@type": string }) => node["@type"] === "FAQPage"));
      expect(answers, locale).toContain("90");
      expect(answers, locale).not.toMatch(/\b28\b|134|216/);
    }
  });

  it("does not say \"more than doubled\" at twice the baseline or less", () => {
    for (const locale of LOCALES) {
      const html = reported(locale, { clicks: 568 });
      const st = CASE_STUDY_COPY[locale].story;
      for (const sentence of doubledWords(locale)) expect(html, locale).not.toContain(sentence);
      for (const sentence of [st.neutral.heroText, st.neutral.reportTitle, st.neutral.moreClicks]) expect(html, `${locale}: ${sentence}`).toContain(esc(sentence));
      // Still growth: the headings stay.
      expect(html, locale).toContain(esc(st.resultsTitle));
      expect(jsonLd(html)[0].headline, locale).toBe(`${st.heroTitle} ${st.heroAccent}`);
      expect(reported(locale, { clicks: 569 }), locale).toContain(doubledWords(locale)[0]);
    }
  });

  it("shows a fall as a fall, with no arrow up and no word of growth over it", () => {
    for (const locale of LOCALES) {
      const html = reported(locale, { clicks: 142, impressions: 9000 });
      const st = CASE_STUDY_COPY[locale].story;
      expect(html, locale).not.toContain("↑ 5");
      for (const sentence of [st.heroAccent, st.resultsTitle, st.strategyTitle, ...[st.heroText, st.doubled.title]]) expect(html, `${locale}: ${sentence}`).not.toContain(`>${esc(sentence)}<`);
      for (const sentence of [st.neutral.heroAccent, st.neutral.resultsTitle, st.neutral.strategyTitle]) expect(html, `${locale}: ${sentence}`).toContain(`>${esc(sentence)}<`);
      expect(jsonLd(html)[0].headline, locale).toBe(`${st.heroTitle} ${st.neutral.heroAccent}`);
    }
    const en = reported("en", { clicks: 142, impressions: 9000 });
    expect(en).toContain(">-50%<");
    expect(en).toContain("Search impressions against the baseline: -50%.");
    // The baseline is the longer bar now.
    const bars = [.../data-metric="clicks"[\s\S]*?data-metric/.exec(en)![0].matchAll(/style="width:([\d.]+)%"/g)].map((match) => match[1]);
    expect(bars).toEqual(["100.0", "50.2"]);
  });
});

describe("the Success Stories page", () => {
  it("leads with the case study, in the page's language", () => {
    const html = renderToStaticMarkup(createElement(SuccessStoriesContent, { t: getMessages("it"), locale: "it" }));
    expect(html).toContain(esc(CASE_STUDY_COPY.it.card.label));
    expect(html).toMatch(/<a [^>]*href="\/it\/success-stories\/image-studio"[^>]*>[\s\S]*?Leggi il caso di studio/);
    // The card comes before what RepGet measures.
    const card = html.indexOf("<article");
    expect(card).toBeGreaterThan(0);
    expect(card).toBeLessThan(html.indexOf(esc(getMessages("it").successStories.resultsTitle)));
    // Its buttons stay in the language.
    expect(html).toContain('href="/it/audit"');
    expect(html).toContain('href="/it/pricing"');
  });
});

/*
  What the owner edits in Admin -> Success stories -> Image Studio (client,
  2026-12-08): the figures, the dates and the monthly updates, each written in
  every language by him; an empty language shows English, marked as English.
*/
describe("the case study, as edited in the admin", () => {
  const month = (over: Partial<MonthlyUpdate>): MonthlyUpdate => ({
    id: `id-${over.month}`,
    month: "2026-11",
    title: { en: "November: the first full month", it: "Novembre: il primo mese completo" },
    body: { en: "Clicks went up.\nA second line.\n\nPositions held.", it: "I clic sono saliti." },
    figures: [{ value: "412", label: { en: "clicks from Google in November" } }],
    published: true,
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...over,
  });
  const story = (over: Partial<ImageStudioStory> = {}): ImageStudioStory => ({
    settings: imageStudioDefaults(),
    updates: [month({ month: "2026-12", title: { en: "December" }, body: { en: "The second month." }, figures: [] }), month({ month: "2026-11" })],
    ...over,
  });
  const html = (locale: (typeof LOCALES)[number], data: ImageStudioStory, preview = false) =>
    renderToStaticMarkup(createElement(CaseStudyPage, { locale, story: data, preview }));

  /** The journal's part of the page. */
  const journal = (page: string) => /id="journal"([\s\S]*?)<\/ol>/.exec(page)?.[1] ?? "";
  const months = (page: string) => [...page.matchAll(/data-month="([\d-]+)"/g)].map((match) => match[1]);

  it("draws exactly the page written in code from the seeded figures and no updates", () => {
    for (const locale of LOCALES) expect(html(locale, { settings: imageStudioDefaults(), updates: [] }), locale).toBe(render(locale));
    // The latest report is in the journal without an update for its month.
    expect(months(render("en"))).toEqual(["2026-12"]);
    expect(journal(render("en"))).toContain("Organic clicks more than double");
    expect(journal(render("en"))).toContain("Search impressions increase by 216%.");
  });

  it("adds the monthly updates to the growth journal, oldest first, with their paragraphs and figures", () => {
    const en = journal(html("en", story({ updates: [month({ month: "2027-01", title: { en: "January" } }), ...story().updates] })));
    expect(months(en)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(en.indexOf("The content engine starts")).toBeLessThan(en.indexOf("November: the first full month"));
    expect(en).toContain(">November 2026<");
    expect(en).toContain(">January 2027<");
    // The first paragraph in view, the rest one press away.
    expect(en).toMatch(/>Clicks went up\.\nA second line\.<\/p><\/div><details[^>]*><summary>Read the full update<\/summary><div[^>]*><p[^>]*>Positions held\.<\/p>/);
    expect(en).toContain('aria-label="Figures for November 2026"');
    expect(en).toContain(">412<");
  });

  it("makes one entry of the latest report and the owner's update for its month", () => {
    const text = "December went well\nClicks more than doubled.\n\nMore at https://www.repget.com/blog/example-post";
    const en = journal(html("en", story({ updates: [month({ month: "2026-12", title: { en: "December went well" }, body: { en: text }, figures: [] })] })));
    expect(months(en)).toEqual(["2026-12"]);
    expect(en).toContain(">2 December 2026<");
    expect(en).toContain("December went well</h3>");
    expect(en).not.toContain("Organic clicks more than double");
    expect(en).toContain(">+134%<");
    expect(en).toContain("Search impressions increase by 216%.");
    // The whole text, without the title it starts with again, its address a link.
    expect(en).toMatch(/<summary>Read the full update<\/summary><div[^>]*><p[^>]*>Clicks more than doubled\.<\/p>/);
    expect(en.match(/December went well/g)).toHaveLength(1);
    expect(en).toContain('href="https://www.repget.com/blog/example-post"');
    // His own figure takes the large place.
    const own = journal(html("en", story({ updates: [month({ month: "2026-12", figures: [{ value: "700", label: { en: "clicks" } }] })] })));
    expect(own).toContain(">700<");
    expect(own).not.toContain(">+134%<");
  });

  it("writes each update in the visitor's language, and marks English shown in its place", () => {
    const it = html("it", story());
    expect(it).toContain(">novembre 2026<");
    expect(it).toContain("<h3>Novembre: il primo mese completo</h3>");
    expect(it).toContain("I clic sono saliti.");
    expect(it).not.toContain("Clicks went up.");
    // December was written in English only.
    expect(it).toContain('<h3 lang="en">December</h3>');
    expect(it).toContain('<dt lang="en">clicks from Google in November</dt>');
  });

  it("drops the October \"What comes next\" once a month has been published, not for a draft", () => {
    const next = `data-part="next"`;
    expect(render("en")).toContain(next);
    expect(html("en", story())).not.toContain(next);
    expect(html("it", story())).not.toContain(esc(CASE_STUDY_COPY.it.nextTitle));
    const drafts = story({ updates: [month({ published: false })] });
    expect(html("en", drafts)).toContain(next);
    expect(html("en", drafts, true)).toContain(next);
  });

  it("keeps drafts off the public page; the admin preview shows them, marked", () => {
    const data = story({ updates: [month({ month: "2026-12", title: { en: "A draft" }, published: false }), month({ month: "2026-11" })] });
    expect(html("en", data)).not.toContain("A draft");
    expect(html("en", data)).toContain("Organic clicks more than double");
    const preview = html("en", data, true);
    expect(preview).toContain("A draft");
    expect(preview).toContain("Draft - not on the public page");
  });

  it("puts a saved figure where its October label belongs, and the owner's own under the results", () => {
    const [keywords, planned, ...others] = imageStudioDefaults().figures;
    const settings = {
      ...imageStudioDefaults(),
      figures: [{ ...keywords, value: "312" }, planned, { value: "1,240", label: { en: "clicks since October", de: "Klicks seit Oktober" }, cardLabel: {}, onCard: true }],
    };
    const step = (page: string, name: string) => new RegExp(`data-step="${name}"([\\s\\S]*?)data-step|data-step="${name}"([\\s\\S]*)`).exec(page)?.[0] ?? "";
    const de = html("de", { settings, updates: [] });
    expect(step(de, "research")).toContain(">312<");
    expect(step(de, "plan")).toContain(">35<");
    // Removed in the admin: the first two weeks' own number stays.
    expect(step(de, "create")).toContain(">16<");
    expect(de).toContain("<dt>Klicks seit Oktober</dt>");
    expect(de.indexOf(">1,240<")).toBeLessThan(de.indexOf("metric-clicks"));
    expect(html("fr", { settings, updates: [] })).toContain('<dt lang="en">clicks since October</dt>');
    // The starting point keeps its place in the original report.
    const start = html("en", { settings: { ...settings, figures: [{ ...others[2], value: "≈ 72" }] }, updates: [] });
    expect(start.indexOf(">≈ 72<")).toBeGreaterThan(start.indexOf('id="original-report"'));
  });

  it("shows the saved dates, with no next-update date when none is set", () => {
    const settings = { ...imageStudioDefaults(), updatedOn: "2027-01-01", nextUpdate: null };
    const de = html("de", { settings, updates: [] });
    expect(de).toContain(">Aktualisiert am 1. Januar 2027<");
    expect(de).not.toContain("nächstes Update");
    expect(jsonLd(de)[0].dateModified).toBe("2027-01-01");
    expect(html("fr", { settings, updates: [] })).toContain(">Mis à jour le 1er janvier 2027<");
    expect(html("en", { settings: { ...settings, updatedOn: "2026-12-02", nextUpdate: "2027-01-15" }, updates: [] })).toContain(">Updated 2 December 2026 · next update 15 January 2027<");
    // An older date, or a next update that has passed, never contradicts the report on the page.
    expect(render("en")).toContain(">Updated 2 December 2026<");
  });

  it("shows the page text changed in the admin, the new design's included", () => {
    const en = html("en", { settings: imageStudioDefaults(), updates: [], copy: { en: { "story.heroAccent": "Still growing.", "story.menu.faq": "Asked often" } } });
    expect(en).toContain("Still growing.");
    expect(en).toContain("Asked often");
    expect(en).not.toContain("A growing presence.");
  });

  it("puts the same figures on the /success-stories card, with the page's labels", () => {
    const settings = {
      ...imageStudioDefaults(),
      figures: [
        { value: "412", label: { en: "clicks in November" }, cardLabel: { en: "Clicks" }, onCard: true },
        { value: "9", label: { en: "hidden" }, cardLabel: {}, onCard: false },
      ],
      updatedOn: "2026-12-01",
    };
    const page = renderToStaticMarkup(createElement(SuccessStoriesContent, { t: getMessages("en"), locale: "en", imageStudio: settings }));
    expect(page).toContain(">412<");
    expect(page).toContain(">clicks in November<");
    expect(page).not.toContain(">hidden<");
    expect(page).toContain("updated 1 December 2026");
    // The October card, unchanged, without it.
    const october = renderToStaticMarkup(createElement(SuccessStoriesContent, { t: getMessages("en"), locale: "en" }));
    expect(october).toContain(">articles written in two weeks (2 live, 14 scheduled)<");
    expect(october).toContain(">≈ 71<");
  });
});
