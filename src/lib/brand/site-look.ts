import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import { contrast, normalHex } from "@/lib/articles/blocks/look";
import { isNeutral, THEME_DEFAULT_COLOURS } from "@/lib/opportunities/detect/brand";
import { foldAddress, utilityPage } from "@/lib/websites/article-locales";
import { roleOf, sameSite } from "@/lib/quality/site-reader";

import { cssColour, cssRules, declarationsOf, type CssRule } from "./css-colours";

/**
 * A business's own look, read from its website's homepage and stylesheets for
 * the article banners (lib/articles/blocks/banner-html.ts): its main and
 * second colour, whether the site is light or dark, its logo, its telephone
 * number, its language and the pages it links to. Pure, no model call:
 * HTML, CSS and the logo's pixels in, a SiteLook out.
 *
 * THE COLOUR is the one the site uses on purpose, by how strong the sign is:
 * the colour of its buttons, its named theme variables, its theme-color, its
 * logo, its links, then its header and footer. Whites, blacks and greys say
 * nothing about a brand, and the colours of cookie banners, chat widgets,
 * social icons, payment badges and messages ("error", "success") are not the
 * business's. A rule for a class the homepage does not use hardly counts (a
 * theme's stylesheet is full of them), and a framework's default colour
 * counts only when the logo or the theme-color says the same. Below
 * MIN_SCORE there is no colour: the banners keep their neutral look rather
 * than a guess.
 *
 * Nothing here is ever made up: a missing logo, number or page is null.
 */

export type LookSource = "button" | "css_variable" | "theme_color" | "logo" | "link" | "area";

export type LookLogo = {
  url: string;
  width: number;
  height: number;
  /** "light": drawn in white on transparency, so it needs a dark background; "dark": the other way round. Null: reads on both. */
  tone: "light" | "dark" | null;
};

export type LookPicture = { url: string; width: number; height: number; alt: string; pageUrl: string };
export type LookLink = { url: string; text: string };

export type SiteLook = {
  version: 1;
  /** The website the look was read from: another address is read again. */
  host: string;
  color: string | null;
  /** The strongest sign for `color`. */
  colorFrom: LookSource | null;
  second: string | null;
  dark: boolean;
  /** The page background of a dark site. */
  background: string | null;
  logo: LookLogo | null;
  /** The number as the site writes it, and its tel: address. */
  phone: { text: string; href: string } | null;
  /** The homepage's <html lang>, as written. */
  language: string | null;
  /** Pages of the site its homepage links to, by the site's own words. */
  links: LookLink[];
  /** A real picture of one of its product or service pages, checked. */
  picture: LookPicture | null;
  /** One of its pages that was seen to open. */
  page: LookLink | null;
};

/** The least a colour must score to be the business's. One button of its own is enough. */
export const MIN_SCORE = 4;
const MIN_SECOND = 3;

/** Colours popular WordPress themes and shops come with, beside THEME_DEFAULT_COLOURS: a site that shows one never chose it (Astra, GeneratePress, Kadence, OceanWP, Divi, Hello Elementor, Blocksy, WordPress, WooCommerce). */
const MORE_DEFAULTS: ReadonlySet<string> = new Set(["#046bd2", "#045cb4", "#0170b9", "#1e73be", "#2b6cb0", "#3182ce", "#215387", "#13aff0", "#0b7cac", "#2ea3f2", "#cc3366", "#2872fa", "#1559ed", "#0073aa", "#005177", "#7f54b3", "#720eec", "#96588a", "#a46497"]);
const themeDefault = (hex: string) => THEME_DEFAULT_COLOURS.has(hex) || MORE_DEFAULTS.has(hex);

const CAPS: Record<LookSource | "other", number> = { button: 12, css_variable: 8, theme_color: 5, logo: 8, link: 4, area: 4, other: 2 };

/** Not the business's design: consent boxes, chat, social networks, messages, badges, payment marks. Read in selectors, ids and classes. */
const FOREIGN =
  /cookie|consent|gdpr|cmplz|cky-|onetrust|cybot|iubenda|borlabs|moove|complianz|usercentrics|tawk|crisp|intercom|tidio|zopim|zendesk|hubspot|chat|whats-?app|wa__|messenger|social|facebook|twitter|instagram|linkedin|youtube|pinterest|tiktok|telegram|viber|addtoany|sharethis|share-|-share|recaptcha|error|danger|warning|success|alert|invalid|notice|onsale|badge|rating|stars?[-_]|payment|paypal|klarna|klaviyo|mailchimp|adminbar|ab-item|wp-admin|placeholder/i;
const BUTTON = /(?:^|[^a-z])(?:btn|button|cta|submit)(?:[^a-z]|$)|add[-_]to[-_]cart|wp-element-button/i;
const NOT_MAIN_BUTTON = /secondary|outline|ghost|light|close|toggle|search|menu|prev|next|arrow|disabled|filter/i;
const AREA = /(?:^|[\s>,.#])(?:header|nav|navbar|menu|topbar|top-bar|footer|hero|masthead)/i;
const LINK = /^(?:body |main |article |\.entry-content |p )?a(?::link)?$/i;
const STATE = /:(?:hover|focus|active|visited|disabled|focus-visible|focus-within|checked)/i;
/** The dark version of a site that also has a light one. */
const DARK_MODE = /\.dark\b|\[data-(?:theme|mode|bs-theme|color-scheme)=["']?dark|dark-mode|night-mode/i;
const MAIN_VARIABLE = /(?:^|-)(?:primary|brand|accent|main|theme)(?:-|$)/i;
const SECOND_VARIABLE = /(?:^|-)(?:secondary|tertiary)(?:-|$)/i;
const DERIVED_VARIABLE = /text|foreground|contrast|hover|light|dark|font|shadow|border|(?:^|-)on-|-(?:50|[1-4]00|[89]00|950)$/i;

type Tally = Map<string, Partial<Record<LookSource | "other", number>>>;

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
export function colourDistance(a: string, b: string): number {
  const [x, y] = [channels(a), channels(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
/** Greys with a hint of colour ("slate"): a page's lines and text rather than its brand. */
function greyish(hex: string): boolean {
  const [max, min] = [Math.max(...channels(hex)), Math.min(...channels(hex))];
  return max - min < 45 && (max - min) / Math.max(1, max) < 0.4;
}

const classesIn = (selector: string) => [...selector.matchAll(/\.((?:[\w-]|\\.)+)/g)].map((match) => match[1].replace(/\\/g, ""));

function add(tally: Tally, colour: string | null, source: LookSource | "other", weight: number): void {
  if (!colour || isNeutral(colour)) return;
  const score = tally.get(colour) ?? {};
  score[source] = Math.min(CAPS[source], (score[source] ?? 0) + (greyish(colour) ? weight * 0.3 : weight));
  tally.set(colour, score);
}

export type LogoPixels = {
  colours: { hex: string; share: number }[];
  tone: LookLogo["tone"];
  /** A photograph: it fills its box, and its greys are spread wide. */
  photo: boolean;
};

/** The bits of information in the greys: flat logos have 1 to 3, photographs 6.5 and more. */
const PHOTO_ENTROPY = 6;

/** The colours of a logo, from its pixels (RGBA): the ones that cover enough of it, the largest first, and what background it needs. */
export function logoPixels(rgba: Buffer): LogoPixels {
  const bins = new Map<string, { count: number; r: number; g: number; b: number }>();
  let shown = 0;
  let clear = 0;
  let light = 0;
  let dark = 0;
  const greys = new Map<number, number>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) {
      clear += 1;
      continue;
    }
    const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
    shown += 1;
    const brightness = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const grey = Math.round(brightness * 255);
    greys.set(grey, (greys.get(grey) ?? 0) + 1);
    if (brightness > 0.85) light += 1;
    if (brightness < 0.3) dark += 1;
    const key = [r, g, b].map((v) => Math.round(v / 40)).join();
    const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bins.set(key, { count: bin.count + 1, r: bin.r + r, g: bin.g + g, b: bin.b + b });
  }
  if (shown === 0) return { colours: [], tone: null, photo: false };
  const colours = [...bins.values()]
    .map((bin) => ({ hex: `#${[bin.r, bin.g, bin.b].map((v) => Math.round(v / bin.count).toString(16).padStart(2, "0")).join("")}`, share: bin.count / shown }))
    .filter((colour) => colour.share >= 0.08 && !isNeutral(colour.hex))
    .sort((a, b) => b.share - a.share)
    .slice(0, 3);
  // A logo on its own opaque box reads anywhere.
  const transparent = clear / (clear + shown) > 0.05;
  const tone = !transparent ? null : light / shown > 0.3 && dark / shown < 0.1 ? "light" : dark / shown > 0.3 && light / shown < 0.1 ? "dark" : null;
  const entropy = [...greys.values()].reduce((sum, count) => sum - (count / shown) * Math.log2(count / shown), 0);
  return { colours, tone, photo: !transparent && entropy > PHOTO_ENTROPY };
}

export type LookColours = Pick<SiteLook, "color" | "colorFrom" | "second" | "dark" | "background">;

/** The site's colours, from its homepage and stylesheets (and its logo's colours, when known). */
export function siteColours(html: string, stylesheets: readonly string[], logo: LogoPixels | null = null): LookColours {
  const $ = cheerio.load(html);
  const inWidget = (element: Element) =>
    [element, ...$(element).parents().toArray()].some((el) => !$(el).is("html, body") && FOREIGN.test(`${$(el).attr("class") ?? ""} ${$(el).attr("id") ?? ""}`));

  const used = new Set($("[class]").toArray().flatMap((el) => ($(el).attr("class") ?? "").split(/\s+/)));
  const onPage = new Set([$("html"), $("body")].flatMap((el) => (el.attr("class") ?? "").split(/\s+/)).filter(Boolean));
  const sheets = [...stylesheets, ...$("style").toArray().filter((el) => !FOREIGN.test($(el).attr("id") ?? "")).map((el) => $(el).text())];
  const rules: CssRule[] = sheets.flatMap((sheet) => cssRules(sheet)).filter((rule) => !DARK_MODE.test(rule.selector) || [...onPage].some((name) => rule.selector.startsWith(`.${name}`) && /dark|night/i.test(name)));

  const vars = new Map<string, string>();
  for (const { selector, declarations } of rules) {
    for (const [property, value] of declarations) if (property.startsWith("--") && (!vars.has(property) || /:root|^html|^body/.test(selector))) vars.set(property, value);
  }
  for (const el of $("html[style], body[style]").toArray()) for (const [property, value] of declarationsOf($(el).attr("style") ?? "")) if (property.startsWith("--")) vars.set(property, value);

  const tally: Tally = new Map();
  const seconds: string[] = [];
  const everything = rules.map((rule) => rule.declarations.map(([, value]) => value).join(" ")).join(" ");

  for (const [name, value] of vars) {
    const main = MAIN_VARIABLE.test(name);
    if ((!main && !SECOND_VARIABLE.test(name)) || FOREIGN.test(name) || DERIVED_VARIABLE.test(name)) continue;
    const colour = cssColour(value, vars);
    if (!colour) continue;
    const inUse = everything.includes(`var(${name}`);
    if (main) add(tally, colour, "css_variable", inUse ? 5 : 1);
    else if (inUse && !isNeutral(colour)) seconds.push(colour);
  }

  let background: string | null = null;
  for (const { selector: list, declarations } of rules) {
    for (const selector of list.split(",").map((one) => one.trim()).filter(Boolean).slice(0, 40)) {
      const paint = (names: RegExp) => declarations.filter(([property]) => names.test(property)).map(([, value]) => cssColour(value, vars)).find(Boolean) ?? null;
      const simple = classesIn(selector);
      if (/^(?:html|body|:root)$/i.test(selector) || (/^\.[\w-]+$/.test(selector) && onPage.has(simple[0]))) background = paint(/^background(?:-color)?$/) ?? background;
      if (FOREIGN.test(selector)) continue;
      const present = simple.length === 0 || simple.every((name) => used.has(name));
      const factor = (present ? 1 : 0.15) * (STATE.test(selector) ? 0.2 : 1);
      const back = paint(/^background(?:-color)?$/);
      const text = paint(/^color$/);
      if (BUTTON.test(selector)) add(tally, back, "button", (NOT_MAIN_BUTTON.test(selector) ? 1 : 4) * factor);
      else if (AREA.test(selector)) add(tally, back, "area", 2 * factor);
      else add(tally, back, "other", 0.3 * factor);
      if (LINK.test(selector.replace(STATE, ""))) add(tally, text, "link", 3 * factor);
      else if (!BUTTON.test(selector)) add(tally, text, "other", 0.2 * factor);
    }
  }

  for (const el of ($("[style]").toArray() as Element[]).slice(0, 3_000)) {
    const declarations = declarationsOf($(el).attr("style") ?? "");
    if (declarations.length === 0 || inWidget(el)) continue;
    const back = declarations.filter(([property]) => /^background/.test(property)).map(([, value]) => cssColour(value, vars)).find(Boolean) ?? null;
    const name = `${$(el).attr("class") ?? ""} ${$(el).attr("id") ?? ""}`;
    if ($(el).is("body, html")) background = back ?? background;
    else if ($(el).is("button, [type=submit]") || ($(el).is("a, span, div") && BUTTON.test(name))) add(tally, back, "button", 4);
    else if ($(el).is("header, nav, footer")) add(tally, back, "area", 2);
    else add(tally, back, "other", 0.5);
  }

  const theme = cssColour($('meta[name="theme-color"]').not('[media*="dark"]').first().attr("content") ?? "");
  add(tally, theme, "theme_color", 5);

  // One brand, several spellings of its colour: near ones count together, as the strongest of them.
  const total = (score: Partial<Record<string, number>>) => Object.values(score).reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const merged: { hex: string; score: Partial<Record<LookSource | "other", number>> }[] = [];
  for (const [hex, score] of [...tally].sort((a, b) => total(b[1]) - total(a[1]))) {
    const near = merged.find((item) => colourDistance(item.hex, hex) < 28);
    if (!near) merged.push({ hex, score: { ...score } });
    else for (const [source, value] of Object.entries(score) as [LookSource | "other", number][]) near.score[source] = Math.min(CAPS[source], (near.score[source] ?? 0) + value);
  }
  for (const { hex, share } of logo?.colours ?? []) {
    const near = merged.filter((item) => colourDistance(item.hex, hex) < 60).sort((a, b) => colourDistance(a.hex, hex) - colourDistance(b.hex, hex))[0];
    if (near) near.score.logo = Math.max(near.score.logo ?? 0, 5);
    else merged.push({ hex, score: { logo: share >= 0.2 ? 4.5 : 2 } });
  }

  const ranked = merged
    .filter((item) => !themeDefault(item.hex) || (item.score.logo ?? 0) > 0 || (item.score.theme_color ?? 0) > 0)
    .map((item) => ({ ...item, total: total(item.score) }))
    .sort((a, b) => b.total - a.total);
  const main = ranked[0] && ranked[0].total >= MIN_SCORE ? ranked[0] : null;
  const strongest = main ? (Object.entries(main.score) as [LookSource | "other", number][]).filter(([source]) => source !== "other").sort((a, b) => b[1] - a[1])[0] : undefined;
  const color = main && strongest ? main.hex : null;
  const differs = (hex: string) => color !== null && colourDistance(hex, color) > 70;
  const second = color ? (seconds.find(differs) ?? ranked.find((item) => item.total >= MIN_SECOND && !greyish(item.hex) && differs(item.hex))?.hex ?? null) : null;

  const dark = background !== null && contrast(background, "#ffffff") >= 11;
  return { color, colorFrom: color && strongest ? (strongest[0] as LookSource) : null, second, dark, background: dark ? background : null };
}

/* ------------------------------ the logo's address ------------------------------ */

const OTHERS_LOGOS = /client|partner|sponsor|brand|press|media|certif|payment|award|trust|footer-logos/i;

const absolute = (src: string | null | undefined, base: string): string | null => {
  const value = src?.trim();
  if (!value || /^data:/i.test(value)) return null;
  try {
    let url = new URL(value, base);
    // A Next.js site serves its pictures through an address that ends with the release it came from: the picture itself stays.
    const original = /^\/_(?:next|vercel)\/image$/.test(url.pathname.replace(/\/$/, "")) ? url.searchParams.get("url") : null;
    if (original) url = new URL(original, url);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

/** An image's address: its own, or the one a lazy loader keeps aside. */
const sourceOf = ($: cheerio.CheerioAPI, el: Element): string | null => {
  const image = $(el);
  const own = image.attr("src");
  return (own && !/^data:/i.test(own) ? own : null) ?? image.attr("data-src") ?? image.attr("data-lazy-src") ?? image.attr("data-original") ?? null;
};

/** "logo" as a word of a class: a "catalogo" is none. */
const LOGO_CLASS = /(?:^|[^a-z])logo|[a-z]Logo|(?:site|brand|header|nav|main|custom)logo/;
const LOGO_WORD = /logo/i;

/**
 * What may be the business's logo on its own page, the likeliest first: the
 * picture in its header, or that links home, then the one its structured
 * data names; never one of a "Clients" or "Partners" row. The reader takes
 * the first that loads and is no photograph (LogoPixels.photo).
 */
export function logoAddresses(html: string, pageUrl: string): string[] {
  const found = new Set<string>();
  const $ = cheerio.load(html);
  const selectors = [
    "img.custom-logo", "header img[class*='logo' i]", "header [class*='logo' i] img", "a[rel='home'] img", "header a[href='/'] img", "body [class*='site-logo' i] img", "nav img[src*='logo' i]", "header img[src*='logo' i]", "header img[alt*='logo' i]", "#logo img, .logo img, img#logo, img.logo",
  ];
  for (const selector of selectors) {
    for (const el of $(selector).toArray() as Element[]) {
      if ($(el).parents().toArray().some((parent) => !$(parent).is("html, body, header") && OTHERS_LOGOS.test(($(parent).attr("class") ?? "").replace(/navbar-brand|site-branding|branding/gi, "")))) continue;
      const named = [el, ...$(el).parents().toArray()].filter((one) => LOGO_WORD.test($(one).attr("class") ?? ""));
      // Found by a class alone: one of them must really say logo.
      if (selector.startsWith("header [class") && !named.some((one) => LOGO_CLASS.test($(one).attr("class") ?? ""))) continue;
      const url = absolute(sourceOf($, el), pageUrl);
      if (url) found.add(url);
    }
  }
  const declared: string[] = [];
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    const logo = /"logo"\s*:\s*(?:"([^"]+)"|\{[^{}]*?"(?:url|contentUrl)"\s*:\s*"([^"]+)")/.exec($(script).text());
    const url = absolute((logo?.[1] ?? logo?.[2])?.replace(/\\\//g, "/"), pageUrl);
    if (url) declared.push(url);
  }
  // The declared one is always among those tried, however many pictures the header holds.
  return [...new Set([...[...found].slice(0, 3), ...declared.slice(0, 1)])];
}

/** The likeliest of them. */
export const logoAddress = (html: string, pageUrl: string): string | null => logoAddresses(html, pageUrl)[0] ?? null;

/* ------------------------------ the telephone number ------------------------------ */

/** 1234567, 0000000: a theme's example, not a number. */
const exampleNumber = (digits: string) => /(\d)\1{5}/.test(digits) || "01234567890123456789".includes(digits.slice(-7)) || /^1?\d{3}555\d{4}$/.test(digits);

/** The business's number, as its own page links it (tel:) or declares it in its structured data: the one it shows most, the first of those. */
export function sitePhone(html: string): SiteLook["phone"] {
  const $ = cheerio.load(html);
  const found = new Map<string, { text: string; href: string; times: number }>();
  const take = (written: string, shown: string | null) => {
    const digits = written.replace(/\(0\)/g, "").replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15 || exampleNumber(digits)) return;
    const key = digits.slice(-8);
    const known = found.get(key);
    if (known) {
      known.times += 1;
      return;
    }
    const plain = shown?.replace(/\s+/g, " ").trim() ?? "";
    // The number the way the page writes it, when its words are the number and nothing else.
    const text = /^[+\d][\d\s().\-/]{5,24}$/.test(plain) && plain.replace(/\D/g, "").slice(-6) === digits.slice(-6) ? plain : written.trim().replace(/[^\d+\s().-]/g, "").trim();
    found.set(key, { text: text.slice(0, 24).trim(), href: `tel:${written.trim().startsWith("+") ? "+" : ""}${digits}`, times: 1 });
  };
  for (const el of $('a[href^="tel:" i]').toArray()) {
    let written = ($(el).attr("href") ?? "").slice(4).split(/[;?,]/)[0];
    try {
      written = decodeURIComponent(written);
    } catch {
      // As written.
    }
    take(written, $(el).text());
  }
  if (found.size === 0) {
    for (const script of $('script[type="application/ld+json"]').toArray()) {
      const declared = /"telephone"\s*:\s*"([^"]{7,30})"/.exec($(script).text())?.[1];
      if (declared) take(declared, declared);
    }
  }
  const best = [...found.values()].sort((a, b) => b.times - a.times)[0];
  return best ? { text: best.text, href: best.href } : null;
}

/* ------------------------------ its pages ------------------------------ */

const MAX_LINKS = 60;
/** Link words that say nothing of the page, in the languages articles are written in. */
const EMPTY_WORDS = new Set(
  (
    "home homepage start startseite inicio accueil acasa pagina-principala strona-glowna menu more read-more learn-more see-more view-all view see-all details shop-now buy buy-now click-here here next previous " +
    "leer-mas ver-mas ver-todo mas en-savoir-plus lire-la-suite voir-tout plus scopri-di-piu leggi-tutto vedi-tutto dettagli mehr mehr-erfahren weiterlesen alle-anzeigen details-ansehen saiba-mais ver-tudo " +
    "lees-meer meer bekijk-alles wiecej czytaj-wiecej zobacz-wszystko afla-mai-mult citeste-mai-mult vezi-mai-mult vezi-tot vezi-toate detalii mai-mult toate skip-to-content"
  ).split(" "),
);
const MONEY = /[€$£¥%]|\b(?:lei|ron|eur|usd|gbp|pln|zł|chf)\b/i;

/** The pages the homepage links to by name: services, products, categories and menu entries. The site's own words, menu first. */
export function siteLinks(html: string, pageUrl: string, language?: string | null): LookLink[] {
  const $ = cheerio.load(html);
  const home = new URL(pageUrl);
  const links = new Map<string, string>();
  const menu = $("header a[href], nav a[href], [class*='menu'] a[href]").toArray();
  const rest = $("a[href]").toArray();
  for (const [index, el] of [...menu, ...rest].entries()) {
    if (links.size >= MAX_LINKS) break;
    const text = $(el).clone().find("script, style, svg").remove().end().text().replace(/\(\d+\)/g, "").replace(/\s+/g, " ").trim();
    if (text.length < 3 || text.length > 34 || !/\p{L}{3}/u.test(text) || MONEY.test(text) || EMPTY_WORDS.has(foldAddress(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))) continue;
    let url: URL;
    try {
      url = new URL($(el).attr("href") ?? "", pageUrl);
    } catch {
      continue;
    }
    url.hash = "";
    url.search = "";
    const address = url.toString();
    if (!sameSite(address, pageUrl) || url.pathname === "/" || url.pathname === home.pathname || /\.[a-z0-9]{2,4}$/i.test(url.pathname) || utilityPage(address) || links.has(address)) continue;
    const role = roleOf(address, language);
    if (role === "blog" || (!role && index >= menu.length)) continue;
    links.set(address, text);
  }
  return [...links].map(([url, text]) => ({ url, text }));
}

const stems = (text: string) => new Set((foldAddress(text).match(/[\p{L}\p{N}]{4,}/gu) ?? []).map((word) => word.slice(0, 5)));

/** The site's pages about what the article is about, the closest first: those that share a word with its title or keyword (the business's own name is none). */
export function relatedLinks(links: readonly LookLink[], about: string, ownName: string): LookLink[] {
  const wanted = stems(about);
  const own = stems(ownName);
  return links
    .map((link) => {
      let path = "";
      try {
        path = decodeURIComponent(new URL(link.url).pathname).replace(/[/_-]+/g, " ");
      } catch {
        // Its words alone.
      }
      const words = stems(`${link.text} ${path}`);
      return { link, shared: [...words].filter((word) => wanted.has(word) && !own.has(word)).length };
    })
    .filter((item) => item.shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .map((item) => item.link);
}

/* ------------------------------ a page's own picture ------------------------------ */

const NOT_A_PICTURE = /logo|icon|favicon|placeholder|sprite|avatar|payment|badge|pixel|spacer|blank|loader|spinner|banner|flag|star|whatsapp|facebook|seal|certificat|no-?image/i;

/** The pictures a product or service page is likely to mean, its gallery first; `skip` holds the site-wide sharing picture. */
export function pagePictures(html: string, pageUrl: string, skip: ReadonlySet<string> = new Set()): { url: string; alt: string }[] {
  const $ = cheerio.load(html);
  const found = new Map<string, string>();
  const take = (src: string | null | undefined, alt: string | undefined) => {
    const url = absolute(src, pageUrl);
    if (!url || found.has(url) || skip.has(url) || found.size >= 4) return;
    const file = new URL(url).pathname.split("/").pop() ?? "";
    if (NOT_A_PICTURE.test(file) || /\.(?:svg|gif|ico)$/i.test(file)) return;
    found.set(url, (alt ?? "").replace(/\s+/g, " ").trim().slice(0, 120));
  };
  const images = (selector: string) => {
    for (const el of ($(selector).toArray() as Element[]).slice(0, 12)) {
      if (NOT_A_PICTURE.test(`${$(el).attr("class") ?? ""} ${$(el).attr("alt") ?? ""}`)) continue;
      const width = Number($(el).attr("width"));
      if (width && width < 200) continue;
      take(sourceOf($, el), $(el).attr("alt"));
    }
  };
  images("[class*='product-gallery'] img, [class*='product__media'] img, [class*='product-image'] img, [itemprop='image']");
  take($('meta[property="og:image"]').attr("content"), $('meta[property="og:image:alt"]').attr("content"));
  images("main img, article img, #content img, .content img, #main img");
  return [...found].map(([url, alt]) => ({ url, alt }));
}

/** The picture a site gives every page when shared: not one page's own. */
export function sharedPicture(html: string, pageUrl: string): string | null {
  return absolute(cheerio.load(html)('meta[property="og:image"]').attr("content"), pageUrl);
}

/** The page's own name for itself: its first heading. */
export function pageName(html: string): string | null {
  const name = cheerio.load(html)("h1").first().text().replace(/\s+/g, " ").trim();
  return name.length >= 3 && name.length <= 60 && !MONEY.test(name) ? name : null;
}

/* ------------------------------ stylesheets ------------------------------ */

const FOREIGN_SHEET = /fonts\.(?:googleapis|gstatic|bunny)|font-?awesome|dashicons|cookie|consent|gdpr|complianz|chat|social|swiper|slick|fancybox|lightbox|animate|print\.css|admin-bar|contact-form|recaptcha|icons?(?:\.min)?\.css/i;
const OWN_SHEET = /theme|style|custom|main|global|post-\d|app|site|brand|colou?r/i;
export const MAX_STYLESHEETS = 6;

/** The stylesheets worth reading, the theme's and the site's own first. */
export function stylesheetAddresses(html: string, pageUrl: string): string[] {
  const $ = cheerio.load(html);
  const urls = $('link[rel~="stylesheet"][href], link[rel="preload"][as="style"][href]')
    .toArray()
    .filter((el) => ($(el).attr("media") ?? "").toLowerCase() !== "print")
    .flatMap((el) => {
      try {
        const url = new URL($(el).attr("href") ?? "", pageUrl);
        return /^https?:$/.test(url.protocol) && !FOREIGN_SHEET.test(url.toString()) ? [url.toString()] : [];
      } catch {
        return [];
      }
    });
  const rank = (url: string) => (sameSite(url, pageUrl) ? 0 : 1) + (OWN_SHEET.test(new URL(url).pathname) ? 0 : 2);
  return [...new Set(urls)].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_STYLESHEETS);
}

/* ------------------------------ the stored look, checked ------------------------------ */

const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const https = (value: unknown) => {
  const url = text(value, 2_000);
  return url && /^https:\/\//i.test(url) ? url : null;
};
const size = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null);

/** A stored look (website_looks.look), checked: anything malformed reads as not found. Null when there is none. */
export function readSiteLook(value: unknown): SiteLook | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const object = (key: string) => (raw[key] && typeof raw[key] === "object" ? (raw[key] as Record<string, unknown>) : {});
  const host = text(raw.host, 255);
  if (raw.version !== 1 || !host) return null;
  const [logo, phone, picture, page] = [object("logo"), object("phone"), object("picture"), object("page")];
  const link = (item: Record<string, unknown>): LookLink | null => {
    const url = text(item.url, 2_000);
    const words = text(item.text, 60);
    return url && /^https?:\/\//i.test(url) && words ? { url, text: words } : null;
  };
  const [logoUrl, logoWidth, logoHeight] = [https(logo.url), size(logo.width), size(logo.height)];
  const [pictureUrl, pictureWidth, pictureHeight, picturePage] = [https(picture.url), size(picture.width), size(picture.height), text(picture.pageUrl, 2_000)];
  const [number, href] = [text(phone.text, 24), text(phone.href, 24)];
  const color = normalHex(text(raw.color, 7));
  return {
    version: 1,
    host,
    color,
    colorFrom: color ? (["button", "css_variable", "theme_color", "logo", "link", "area"] as const).find((source) => source === raw.colorFrom) ?? null : null,
    second: color ? normalHex(text(raw.second, 7)) : null,
    dark: raw.dark === true,
    background: normalHex(text(raw.background, 7)),
    logo: logoUrl && logoWidth && logoHeight ? { url: logoUrl, width: logoWidth, height: logoHeight, tone: logo.tone === "light" || logo.tone === "dark" ? logo.tone : null } : null,
    phone: number && href && /^tel:\+?\d{7,15}$/.test(href) ? { text: number, href } : null,
    language: text(raw.language, 20),
    links: (Array.isArray(raw.links) ? raw.links : []).flatMap((item) => (item && typeof item === "object" ? (link(item as Record<string, unknown>) ?? []) : [])).slice(0, MAX_LINKS),
    picture: pictureUrl && pictureWidth && pictureHeight && picturePage ? { url: pictureUrl, width: pictureWidth, height: pictureHeight, alt: text(picture.alt, 120) ?? "", pageUrl: picturePage } : null,
    page: link(page),
  };
}

/** Whether anything in the look is worth keeping. */
export const lookFound = (look: SiteLook) => Boolean(look.color || look.logo || look.phone || look.picture);
