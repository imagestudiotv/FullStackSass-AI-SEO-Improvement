import * as cheerio from "cheerio";

import type { LinkPlace, PageFacts, PageLink } from "./types";

/** Reads one page's HTML into the facts the deeper rules use. Pure: no network. */

/** The same page whatever its form: no www, scheme, search, #fragment or closing slash. */
export function pageKey(url: string): string {
  try {
    const parsed = new URL(url);
    let path = parsed.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      // A malformed escape stays as it is.
    }
    return `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${path.replace(/\/+$/, "") || "/"}`;
  } catch {
    return url;
  }
}

export function pathOfUrl(url: string): string {
  try {
    const { pathname } = new URL(url);
    try {
      return decodeURIComponent(pathname);
    } catch {
      return pathname;
    }
  } catch {
    return url;
  }
}

export function sameSite(a: string, b: string): boolean {
  try {
    const host = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return host(a) === host(b);
  } catch {
    return false;
  }
}

const lang2 = (value: string | null | undefined): string | null => {
  const code = value?.trim().toLowerCase().slice(0, 2);
  return code && /^[a-z]{2}$/.test(code) ? code : null;
};

/** A block that repeats on every page. Page builders use divs for them, so classes and roles count too. */
const MENU = "header, nav, [role=navigation], [role=banner], [class*=navbar], [class*=nav-menu], [class*=site-header], [class*=main-menu], [class*=mega-menu], [class*=mobile-menu], [id*=mega-menu], [id=header]";
const FOOTER = "footer, [role=contentinfo], [class*=site-footer], [class*=elementor-location-footer], [id=footer]";
const HIDDEN = "[hidden], [aria-hidden=true], [style*='display:none'], [style*='display: none']";

/** Getting in touch, booking or buying, by address or by words, in the six languages. */
const ACTION_URL = /^(tel:|mailto:|sms:)|wa\.me|api\.whatsapp|calendly\.com|[\/_-](contact|contacts|contatti|contacto|kontakt|contactez|quote|get-a-quote|enquir\w*|inquir\w*|book|booking|prenota\w*|reserv\w*|termin|preventivo|presupuesto|devis|angebot|programare|sign-?up|register|trial|checkout|cart|buy|order|apply)([\/_.?-]|$)/i;
const ACTION_WORDS = /\b(contact|get in touch|enquir|inquir|book|quote|call us|start|sign up|buy|order|add to cart|contatt|prenot|preventivo|richiedi|acquista|contacta|reserv|presupuesto|solicit|comprar|contactez|réserv|devis|acheter|kontakt|anfrag|buchen|angebot|kaufen|jetzt|rezerv|solicit|cumpăr|programe)/i;
const REVIEW_MARK = /(?:^|[\s_-])(testimonials?|reviews?|recensioni|opinion[ie]s|t[eé]moignages?|bewertungen|kundenstimmen|recenzii)(?:[\s_-]|$)|trustpilot|trustindex|elfsight|google-reviews/i;
const REVIEW_WORDS = /\b(what our (clients|customers|patients|guests|couples) say|testimonials?|client reviews|customer reviews|dicono di noi|recensioni|opiniones de|testimonios|témoignages|avis clients|kundenstimmen|bewertungen|testimoniale|recenzii|păreri)\b/i;
const QUESTION_WORDS = /\b(faqs?|frequently asked|common questions|domande frequenti|preguntas frecuentes|questions fréquentes|foire aux questions|häufige fragen|häufig gestellte|întrebări frecvente)\b/i;

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function readPage(html: string, pageUrl: string): PageFacts {
  const $ = cheerio.load(html);
  const jsonLd = $('script[type="application/ld+json"]').text();
  $("script, style, noscript, template, svg").remove();

  const links: PageLink[] = [];
  let action = false;
  $("a[href]").each((_, element) => {
    const link = $(element);
    const href = (link.attr("href") ?? "").trim();
    if (!href) return;
    const place: LinkPlace = link.closest(FOOTER).length > 0 ? "footer" : link.closest(MENU).length > 0 ? "menu" : "body";
    const text = clean(link.text()) || clean(link.attr("aria-label") ?? "") || clean(link.find("img[alt]").attr("alt") ?? "");
    if (place === "body" && (ACTION_URL.test(href) || (ACTION_WORDS.test(text) && href !== "#"))) action = true;
    if (href.startsWith("#")) return;
    let url: URL;
    try {
      url = new URL(href, pageUrl);
    } catch {
      return;
    }
    if (!/^https?:$/.test(url.protocol)) return;
    url.hash = "";
    const absolute = url.toString();
    links.push({ url: absolute, key: pageKey(absolute), text: text.slice(0, 120), place, internal: sameSite(absolute, pageUrl) });
  });

  const deadPictures = $("a")
    .filter((_, element) => {
      const link = $(element);
      const href = (link.attr("href") ?? "").trim();
      return (href === "" || href === "#") && link.find("img").length > 0 && link.closest(`${MENU}, ${FOOTER}, ${HIDDEN}`).length === 0;
    })
    .length;

  const versions = $('link[rel="alternate"][hreflang]')
    .map((_, element) => {
      const lang = ($(element).attr("hreflang") ?? "").trim().toLowerCase();
      const href = ($(element).attr("href") ?? "").trim();
      if (!lang || lang === "x-default" || !href) return null;
      try {
        const url = new URL(href, pageUrl).toString();
        return { lang: lang.slice(0, 2), url, key: pageKey(url) };
      } catch {
        return null;
      }
    })
    .get();

  const title = clean($("head > title").first().text() || $("title").first().text()) || null;
  const description = clean($('meta[name="description"]').attr("content") ?? "") || null;
  const noindex = /noindex/i.test($('meta[name="robots"]').attr("content") ?? "");
  const lang = lang2($("html").attr("lang"));

  const body = $("body").clone();
  body.find(`${FOOTER}, ${MENU}`).remove();
  const headings = (name: string) =>
    body
      .find(name)
      .map((_, element) => clean($(element).text()))
      .get()
      .filter(Boolean)
      .slice(0, 12);
  const classes = body
    .find("[class], [id]")
    .map((_, element) => `${$(element).attr("class") ?? ""} ${$(element).attr("id") ?? ""}`)
    .get()
    .join(" ");
  // Elements side by side without a space between them would glue two words into one.
  body.find("*").append(" ");
  const text = clean(body.text());
  const form = body.find("form").toArray().some((element) => $(element).find("textarea, input[type=email], input[type=tel]").length > 0);

  return {
    url: pageUrl,
    key: pageKey(pageUrl),
    path: pathOfUrl(pageUrl),
    lang,
    title,
    description,
    h1: headings("h1"),
    h2: headings("h2"),
    words: text ? text.split(" ").length : 0,
    text: text.slice(0, 4000),
    links,
    versions,
    action: action || form,
    form,
    reviews: REVIEW_MARK.test(classes) || REVIEW_WORDS.test(text) || /"(AggregateRating|Review)"/.test(jsonLd),
    questions: /"FAQPage"/.test(jsonLd) || QUESTION_WORDS.test(text) || body.find("details").length >= 3,
    deadPictures,
    noindex,
  };
}
