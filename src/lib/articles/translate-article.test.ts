import { beforeEach, describe, expect, it, vi } from "vitest";

import { message } from "@/test/blog-autopilot";

/**
 * A customer's article in another language (lib/articles/translate-article.ts):
 * the fields in one call, the body in its parts, nothing of its shape lost,
 * its links exactly as written. The model is mocked.
 */

const ai = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { stream: ai.stream } },
  MODELS: { EXTRACTION: "claude-haiku-4-5", GENERATION: "claude-sonnet-5", BLOG: "claude-sonnet-5", BLOG_TRANSLATION: "claude-haiku-5-5", ARTICLE_TRANSLATION: "claude-haiku-5-5" },
  isAiConfigured: () => true,
}));

import * as cheerio from "cheerio";

import { placeBanners } from "./blocks/banner";
import { bannerHtml } from "./blocks/banner-html";
import { keepDesignedBlocks, skeleton, slugFrom, translateArticle, TranslationError, type ArticleToTranslate } from "./translate-article";

const answer = (value: unknown) => ai.stream.mockImplementationOnce(() => ({ finalMessage: async () => message(value) }));
type Asked = { model: string; system: { text: string }[]; messages: { content: string }[] };
const asked = (index: number) => ai.stream.mock.calls[index][0] as Asked;

const HOSTS = new Set(["studio.test", "www.studio.test"]);
const BODY = [
  '<p>Planning a wedding on <a href="https://www.studio.test/villas/">the lake</a>.</p>',
  '<h2 id="villas">Villas</h2><p>Villa del Balbianello.</p><figure><img src="https://studio.test/uploads/villa.jpg" alt="The villa"></figure>',
  '<h2 id="boats">Boats</h2><ul><li>Morning</li><li>Sunset</li></ul>',
].join("");

const ARTICLE: ArticleToTranslate = {
  title: "Getting Married on Lake Como",
  slug: "lake-como-wedding",
  metaDescription: "How to plan a wedding on Lake Como.",
  imageAlt: "A couple on a boat",
  bodyHtml: BODY,
  from: "English",
  to: "Italian",
  siteHosts: HOSTS,
};

const FIELDS = { title: "Sposarsi sul Lago di Como", slug: "Sposarsi sul Lago di Como!", description: "Come organizzare un matrimonio sul Lago di Como.", pictureAlt: "Una coppia in barca" };
// The model wrote the site's link in another form: it is put back exactly as the original wrote it.
const ITALIAN_BODY =
  '<p>Organizzare un matrimonio sul <a href="https://studio.test/villas">lago</a>.</p>' +
  '<h2 id="villas">Ville</h2><p>Villa del Balbianello.</p><figure><img src="https://studio.test/uploads/villa.jpg" alt="La villa"></figure>' +
  '<h2 id="boats">Barche</h2><ul><li>Mattina</li><li>Tramonto</li></ul>';

beforeEach(() => ai.stream.mockReset());

describe("an article in another language", () => {
  it("is translated by Claude Haiku 5.5: the fields, then the body, its links exactly as written", async () => {
    answer(FIELDS);
    answer({ bodyHtml: ITALIAN_BODY });
    const out = await translateArticle(ARTICLE);

    expect(asked(0).model).toBe("claude-haiku-5-5");
    expect(asked(0).system[0].text).toContain("from English into Italian");
    expect(asked(0).system[0].text).toContain("Never change an href, src, id, class or style");
    expect(asked(0).system[0].text).not.toMatch(/RepGet/);
    expect(asked(1).messages[0].content).toContain("Sposarsi sul Lago di Como");
    expect(out).toMatchObject({
      title: "Sposarsi sul Lago di Como",
      slug: "sposarsi-sul-lago-di-como",
      metaDescription: "Come organizzare un matrimonio sul Lago di Como.",
      imageAlt: "Una coppia in barca",
    });
    expect(out.bodyHtml).toContain('href="https://www.studio.test/villas/"');
    expect(out.bodyHtml).toContain('<h2 id="villas">Ville</h2>');
    expect(out.usage.calls).toBe(2);
    expect(out.usage.costUsd).toBeGreaterThan(0);
  });

  it("is refused when a part loses or changes a heading id, a list item, a picture or a link - with what it cost", async () => {
    for (const broken of [
      ITALIAN_BODY.replace('id="villas"', 'id="ville"'),
      ITALIAN_BODY.replace("<li>Tramonto</li>", ""),
      ITALIAN_BODY.replace("uploads/villa.jpg", "uploads/other.jpg"),
      ITALIAN_BODY.replace("https://studio.test/villas", "https://studio.test/it/ville"),
    ]) {
      ai.stream.mockReset();
      answer(FIELDS);
      answer({ bodyHtml: broken });
      const failure = await translateArticle(ARTICLE).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(TranslationError);
      expect((failure as TranslationError).message).toContain("Italian translation changed");
      expect((failure as TranslationError).usage.calls).toBe(2);
    }
  });

  it("fails as a TranslationError when the model does, keeping the cost of the calls before", async () => {
    answer(FIELDS);
    ai.stream.mockImplementationOnce(() => ({ finalMessage: async () => { throw new Error("overloaded"); } }));
    const failure = (await translateArticle(ARTICLE).catch((error: unknown) => error)) as TranslationError;
    expect(failure).toBeInstanceOf(TranslationError);
    expect(failure.message).toBe("overloaded");
    expect(failure.usage.calls).toBe(1);
  });

  it("asks once more for what is wrong, only under the safer rules, and keeps the better answer", async () => {
    const article = { ...ARTICLE, bodyHtml: "<p>The boat costs €180.</p>" };
    const [wrong, right] = ["<p>La barca costa 108 €.</p>", "<p>La barca costa 180 €.</p>"];

    answer(FIELDS);
    answer({ bodyHtml: wrong });
    const plain = await translateArticle(article);
    expect(plain).toMatchObject({ bodyHtml: wrong, repaired: false, problems: [expect.objectContaining({ severity: "wrong", code: "amount_changed" })], usage: { calls: 2 } });

    for (const [second, bodyHtml, left] of [[right, right, 0], ["<p>La barca costa 801 €.</p>", wrong, 1], ["no paragraph", wrong, 1]] as const) {
      ai.stream.mockReset();
      answer(FIELDS);
      answer({ bodyHtml: wrong });
      answer({ bodyHtml: second });
      const out = await translateArticle({ ...article, repair: true });
      expect(asked(2).messages[0].content).toContain('"€180"');
      expect(out).toMatchObject({ bodyHtml, repaired: true, usage: { calls: 3 } });
      expect(out.problems).toHaveLength(left);
    }
  });

  it("reports a banner put back in the first language, and no year of its own in the address", async () => {
    answer({ ...FIELDS, slug: "sposarsi-lago-2019" });
    answer({ bodyHtml: '<aside data-repget-block="banner-footer"><em>Filmiamo matrimoni sul lago per te.</em></aside>' });
    const out = await translateArticle({ ...ARTICLE, bodyHtml: '<aside data-repget-block="banner-footer"><span>We film weddings on the lake for you.</span></aside>' });
    expect(out.problems.map((problem) => problem.code)).toEqual(["untranslated"]);
    expect(out.slug).toBe("sposarsi-sul-lago-di-como");
  });

  it("has no description or alt text when the original has none", async () => {
    answer({ ...FIELDS, description: "invented", pictureAlt: "invented" });
    answer({ bodyHtml: ITALIAN_BODY });
    const out = await translateArticle({ ...ARTICLE, metaDescription: null, imageAlt: null });
    expect(out.metaDescription).toBeNull();
    expect(out.imageAlt).toBeNull();
  });
});

describe("an article with its banners in another language", () => {
  // A made-up business's banners, as the generation job places them.
  const banner = (kind: "header" | "footer") =>
    bannerHtml(
      { kind, brand: { name: "Lake Studio", color: "#0e7490", logo: { url: "https://cdn.studio.test/logo.png", width: 400, height: 100 } }, language: "English", headline: kind === "footer" ? "Planning your wedding?" : null, line: "We film weddings on the lake.", buttonText: "Visit Lake Studio", buttonUrl: "https://studio.test/" },
      { siteHosts: HOSTS },
    )!;
  const ENGLISH = placeBanners(BODY, { header: banner("header"), footer: banner("footer") }, { siteHosts: HOSTS });

  /** What a model might send back: the words translated, the styles lost or changed on the way. */
  const italian = (html: string) =>
    html
      .replace(/aria-label="From Lake Studio"/g, 'aria-label="Da Lake Studio"')
      .replace(/We film weddings on the lake\./g, "Filmiamo matrimoni sul lago.")
      .replace(/Planning your (<span[^>]*>)wedding\?/, "Organizzi il tuo $1matrimonio?")
      .replace(/>Visit Lake Studio /g, ">Scopri Lake Studio ")
      .replace(/alt="Lake Studio logo"/g, 'alt="Logo di Lake Studio"')
      .replace(/style="[^"]*"/g, (style) => (style.includes("border-radius:14px") ? 'style="color:red"' : style.replace("font-weight:700", "font-weight:400")));

  /** A link's words without the arrow beside them. */
  const linkText = (html: string, selector: string) => {
    const $ = cheerio.load(html, null, false);
    $(selector).find("[aria-hidden]").remove();
    return $(selector).text().trim();
  };

  it("translates the banners' words and keeps their design exactly", async () => {
    // The whole body in one part (no headings would split it here): the model gets the banners with the rest.
    const translated = keepDesignedBlocks(ENGLISH, italian(ENGLISH));
    const $ = cheerio.load(translated, null, false);
    const $en = cheerio.load(ENGLISH, null, false);
    for (const kind of ["header", "footer"]) {
      const root = $(`aside[data-repget-block="banner-${kind}"]`);
      const original = $en(`aside[data-repget-block="banner-${kind}"]`);
      expect(root.attr("aria-label")).toBe("Da Lake Studio");
      expect(root.attr("style")).toBe(original.attr("style"));
      expect(root.find("*").toArray().map((el) => $(el).attr("style"))).toEqual(original.find("*").toArray().map((el) => $en(el).attr("style")));
      expect(linkText(translated, `aside[data-repget-block="banner-${kind}"] a`)).toBe("Scopri Lake Studio");
      expect(root.find("a").attr("href")).toBe("https://studio.test/");
      expect(root.find("img").attr("alt")).toBe("Logo di Lake Studio");
    }
    expect($('aside[data-repget-block="banner-footer"] p').first().text()).toBe("Organizzi il tuo matrimonio?");
  });

  it("puts an arrow or a dot the model lost or moved back where it stood", () => {
    const lost = italian(ENGLISH).replace(/<span [^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, "");
    expect(lost).not.toContain("→");
    expect(keepDesignedBlocks(ENGLISH, lost)).toBe(keepDesignedBlocks(ENGLISH, italian(ENGLISH)));
    expect(keepDesignedBlocks(ENGLISH, lost).match(/→/g)).toHaveLength(2);
  });

  it("puts a banner back whole, untranslated, when the model changed its elements", () => {
    const broken = italian(ENGLISH).replace(/<span style="display:inline-block;max-width:100%">/, "<em>").replace(/(<img[^>]*>)<\/span>/, "$1</em>");
    const kept = keepDesignedBlocks(ENGLISH, broken);
    const $ = cheerio.load(kept, null, false);
    expect($.html($('aside[data-repget-block="banner-header"]'))).toBe(cheerio.load(ENGLISH, null, false).html(cheerio.load(ENGLISH, null, false)('aside[data-repget-block="banner-header"]')));
    // The other banner is still translated.
    expect(linkText(kept, 'aside[data-repget-block="banner-footer"] a')).toBe("Scopri Lake Studio");
  });

  it("runs through the whole translation: the model asked to translate aria-label, the design kept", async () => {
    answer(FIELDS);
    const parts = ENGLISH.split(/(?=<h2)/);
    // bodySlices groups the parts; answer each with its translation.
    ai.stream.mockImplementation((...args: unknown[]) => {
      const request = args[0] as { messages?: { content: string }[] } | undefined;
      const part = /<html_part>\n([\s\S]*)\n<\/html_part>/.exec(request?.messages?.[0]?.content ?? "")?.[1] ?? "";
      return { finalMessage: async () => message({ bodyHtml: italian(part) }) };
    });
    const out = await translateArticle({ ...ARTICLE, bodyHtml: ENGLISH });
    expect(asked(0).system[0].text).toContain("aria-label attributes");
    const $ = cheerio.load(out.bodyHtml, null, false);
    expect($('aside[data-repget-block="banner-header"]').attr("style")).toContain("border-radius:14px");
    expect(linkText(out.bodyHtml, 'aside[data-repget-block="banner-footer"] a')).toBe("Scopri Lake Studio");
    expect(parts.length).toBeGreaterThan(1);
  });
});

describe("the helpers", () => {
  it("a slug is short plain ASCII", () => {
    expect(slugFrom("Casarse en el Lago de Como: guía práctica")).toBe("casarse-en-el-lago-de-como-guia-practica");
    expect(slugFrom("a".repeat(90))).toHaveLength(80);
    expect(slugFrom("!!!")).toBe("");
  });

  it("a site link is the same address in any form; another site's is compared as written", () => {
    expect(skeleton('<a href="https://www.studio.test/x/">x</a>', HOSTS)).toBe(skeleton('<a href="/x">x</a>', HOSTS));
    expect(skeleton('<a href="https://other.test/x/">x</a>', HOSTS)).not.toBe(skeleton('<a href="https://other.test/x">x</a>', HOSTS));
  });
});
