import * as cheerio from "cheerio";

import { CONTACT_PAGE, CONTACT_TOOLS, CONTACT_URL, CONTACT_WORDS, QUESTION_SIGN, REVIEW_SIGN } from "./words";

/**
 * A second, wider look at the HTML of a page that a rule is about to say
 * something about. page.ts says what is there; this one says whether it could
 * be there in a form page.ts does not know (a button that stays on the
 * screen, a chat tool, a text drawn by a script). Every `true` below makes a
 * rule quieter, never louder.
 */
export type PageDetail = {
  /** Visible words without the menu and the footer, text inside a <header> of the page's own included. */
  words: number;
  /** The page's first words, for the AI step. */
  opening: string;
  /** The text, or a part of it, is drawn by a script or comes from another website in a frame: what we count is not what a visitor sees. */
  scripted: boolean;
  pictures: number;
  /** An article, an archive or a work sample by the website's own marks. */
  article: boolean;
  /** The page describes itself as a service in its structured data. */
  service: boolean;
  /** Any way to contact, book or buy besides a plain link in the menu or footer. */
  contact: boolean;
  reviews: boolean;
  questions: boolean;
};

const MENU = "nav, [role=navigation], [class*=navbar], [class*=nav-menu], [class*=main-menu], [class*=mega-menu], [class*=mobile-menu], [class*=site-header], [class*=elementor-location-header], [id=header], [id=masthead]";
const FOOTER = "footer, [role=contentinfo], [class*=site-footer], [class*=elementor-location-footer], [id=footer], [id=colophon]";
const VIDEO = /youtu\.?be|vimeo|wistia|dailymotion|loom\.com|googletagmanager|doubleclick|facebook\.com\/tr|recaptcha/i;
const APP_ROOT = "#root, #app, #__next, #__nuxt, #___gatsby, #svelte, #q-app, app-root, [data-reactroot], [data-server-rendered]";
const LOADING = /(^|[\s_-])(skeleton|spinner|loader|loading|lazy-?content|infinite-scroll|ajax-content)([\s_-]|$)/i;

const clean = (text: string) => text.replace(/\s+/g, " ").trim();
const count = (text: string) => (text ? text.split(" ").length : 0);

/** Sentences kept inside the page's scripts: text a script puts on the page. Each with its number of words. */
export function scriptSentences(html: string): Map<string, number> {
  const $ = cheerio.load(html);
  const found = new Map<string, number>();
  $("script:not([src])").each((_, element) => {
    if (/ld\+json|speculationrules|importmap/i.test($(element).attr("type") ?? "")) return;
    for (const [, , raw] of $(element)
      .text()
      .slice(0, 600_000)
      .matchAll(/(["'`])((?:[^"'`\\\n]|\\.|(?!\1)["'`]){40,4000}?)\1/g)) {
      const text = clean(raw.replace(/\\u003c|&lt;/gi, "<").replace(/\\u003e|&gt;/gi, ">").replace(/\\[nrt]/g, " ").replace(/\\(.)/g, "$1").replace(/<[^>]*>/g, " "));
      const words = text.split(" ");
      const real = words.filter((word) => /^[("'“«¿¡]*\p{L}[\p{L}'’-]*[.,;:!?)"'”»]*$/u.test(word)).length;
      if (real >= 8 && real >= words.length * 0.8) found.set(text, real);
    }
  });
  return found;
}

/** Words of script-drawn text from which the page's own count says little. */
const SCRIPTED_WORDS = 60;

/** `shared`: sentences another page of the website has in its scripts too (a cookie notice, a chat's greeting), which say nothing about this page. */
export function readDetail(html: string, shared: ReadonlyMap<string, number> = new Map()): PageDetail {
  const sentences = scriptSentences(html);
  const $ = cheerio.load(html);
  const jsonLd = $('script[type="application/ld+json"]').text();
  const tools = $("script[src], iframe, link[href]")
    .map((_, element) => `${$(element).attr("src") ?? ""} ${$(element).attr("data-src") ?? ""} ${$(element).attr("href") ?? ""}`)
    .get()
    .join(" ");
  const inline = $("script:not([src]):not([type='application/ld+json'])").text();
  // A form's own "please enable JavaScript" is about the form.
  const needsScript = $("noscript")
    .toArray()
    .filter((element) => $(element).closest("form").length === 0)
    .some((element) => /javascript/i.test($(element).text()) && /enable|activ|aktiv|abilit|habilit|requires?|need/i.test($(element).text()));
  $("script, style, noscript, template, svg").remove();

  // A header that holds the page's own opening (a heading, some text) is content, not the website's menu bar.
  $("header, [role=banner]").each((_, element) => {
    const header = $(element);
    if (header.find("h1, p").length === 0 || header.find("nav, [role=navigation]").length > 0) header.attr("data-step2-menu", "");
  });
  const menus = `${MENU}, [data-step2-menu]`;

  let contact = false;
  $("a[href], button, [role=button], input[type=submit], input[type=button], [onclick]").each((_, element) => {
    if (contact) return;
    const item = $(element);
    const href = (item.attr("href") ?? "").trim();
    const text = clean(`${item.text()} ${item.attr("value") ?? ""} ${item.attr("aria-label") ?? ""} ${item.attr("title") ?? ""}`);
    if (CONTACT_URL.test(href)) contact = true;
    else if (CONTACT_PAGE.test(href) || CONTACT_WORDS.test(text)) {
      const around = `${item.attr("class") ?? ""} ${item.parent().attr("class") ?? ""} ${item.parent().parent().attr("class") ?? ""}`;
      // A plain "Contact" in the menu or footer is on every page; a button there is a way to act from this one.
      contact = element.tagName !== "a" || /bu?tt?o?n|cta|sticky|fixed|float/i.test(around) || item.closest(`${menus}, ${FOOTER}`).length === 0;
    }
  });
  if ($("form").toArray().some((form) => $(form).find("textarea, input[type=email], input[type=tel], input[name*=mail i], input[name*=phone i]").length > 0)) contact = true;
  if (CONTACT_TOOLS.test(tools) || CONTACT_TOOLS.test(inline)) contact = true;
  // A number to call, written out.
  if (/(?:\+|\(0|\b0)\d[\d\s().\/-]{6,}\d/.test($("body").text())) contact = true;

  const body = $("body").clone();
  const marksOf = (element: Parameters<typeof $>[0]) => $(element).attr("class") ?? "";
  const bodyClass = $("body").attr("class") ?? "";
  const marks = (root: ReturnType<typeof $>) =>
    root
      .find("[class], [id], [aria-label], [data-widget_type]")
      .map((_, element) => `${$(element).attr("class") ?? ""} ${$(element).attr("id") ?? ""} ${$(element).attr("aria-label") ?? ""} ${$(element).attr("data-widget_type") ?? ""}`)
      .get()
      .join(" ");
  body.find(menus).remove();
  const everywhere = marks(body);
  const shown = body.text();
  body.find(FOOTER).remove();
  const reviews = REVIEW_SIGN.test(shown) || REVIEW_SIGN.test(everywhere) || REVIEW_SIGN.test(tools) || /"(AggregateRating|Review)"/.test(jsonLd) || body.find("blockquote, q, cite").length > 0;
  const asked = body
    .find("h2, h3, h4, h5, h6, summary, dt, button, strong, [role=button]")
    .toArray()
    .filter((element) => /\?\s*$/.test(clean($(element).text()))).length;
  const questions = QUESTION_SIGN.test(body.text()) || QUESTION_SIGN.test(marks(body)) || /"(FAQPage|Question)"/.test(jsonLd) || body.find("details, [role=tablist]").length > 0 || body.find("[aria-expanded]").not("[class*=menu] *, [class*=toggle-nav]").length >= 3 || asked >= 2;

  const pictures = body.find("img, picture, [style*='background-image'], video").length;
  const frames = body
    .find("iframe, object, embed")
    .toArray()
    .some((element) => {
      const from = [$(element).attr("src"), $(element).attr("data-src"), $(element).attr("data-lazy-src"), $(element).attr("data")].filter(Boolean).join(" ");
      // Without an address it waits for a click (a video that opens over the page).
      return from !== "" && !/^about:blank$/.test(from) && !VIDEO.test(from);
    });
  // <my-widget></my-widget>: an element only a script can fill.
  const widgets = body
    .find("*")
    .toArray()
    .some((element) => element.tagName.includes("-") && clean($(element).text()) === "" && $(element).find("img").length === 0);
  // An empty place for something still to come. The whole website's opening animation is not one.
  const waiting = body
    .find("[class]")
    .toArray()
    .some((element) => LOADING.test(marksOf(element)) && !/pre-?loader|(page|site)-loader/i.test(marksOf(element)) && clean($(element).text()).length < 20 && $(element).closest("form").length === 0);
  const emptyRoot = $(APP_ROOT)
    .toArray()
    .some((element) => count(clean($(element).text())) < 20);

  body.find("*").append(" ");
  const text = clean(body.text());
  const hidden = [...sentences].filter(([sentence]) => !shared.has(sentence) && !text.includes(sentence.slice(0, 60))).reduce((sum, [, words]) => sum + words, 0);

  return {
    words: count(text),
    opening: text.slice(0, 240),
    scripted: needsScript || frames || widgets || emptyRoot || hidden >= SCRIPTED_WORDS || waiting,
    pictures,
    // Some SEO plugins call every page of a WordPress website an "Article": there its own class decides.
    article: /"(BlogPosting|NewsArticle|ImageGallery|CollectionPage)"/.test(jsonLd) || (/"Article"/.test(jsonLd) && !/(^|\s)page(\s|$)/.test(bodyClass)) || /(^|\s)(single-post|archive|category|tag|attachment|error404|search)(\s|$)/.test(bodyClass),
    service: /"@type"\s*:\s*(\[[^\]]*)?"Service"/.test(jsonLd),
    contact,
    reviews,
    questions,
  };
}
