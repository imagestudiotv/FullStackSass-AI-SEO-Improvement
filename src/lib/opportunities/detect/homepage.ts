import * as cheerio from "cheerio";

import { mentionsBooking, mentionsQuestions, namesReviews } from "./words";

/**
 * What a homepage's HTML says about the things a visitor needs: a way to get
 * in touch, to book, proof from other customers, answers, a blog, languages,
 * a phone-ready layout. Read from the raw HTML (scripts and widgets included,
 * which is where booking and review tools show themselves), in the six
 * languages the app speaks.
 *
 * Facts only: every rule in rules.ts decides from these, so a fixture page is
 * enough to test it.
 */

export type HomepageFacts = {
  lang: string | null;
  hreflangs: string[];
  /** A language switcher's links (/en/, ?lang=it, it.example.com), when hreflang is missing. */
  languageLinks: number;
  viewport: string | null;
  forms: number;
  contactForm: boolean;
  phoneLinks: number;
  whatsapp: boolean;
  /** Links to write an email, the ones Cloudflare hides from robots included. */
  emailLinks: number;
  /** An email address written on the page, link or not. */
  emailWritten: boolean;
  /** A booking tool or a "book now" link. */
  booking: boolean;
  bookingProvider: string | null;
  testimonials: boolean;
  faq: boolean;
  newsletter: boolean;
  /** The blog's address, when the homepage links to one. */
  blogLink: string | null;
  /** A base font size under 12px in the page's own CSS. */
  tinyTextPx: number | null;
  /** The page has a fixed width (a viewport or a body wider than a phone). */
  fixedWidthPx: number | null;
  /** Visible text, lower case, for the service names. */
  text: string;
  /** Internal links (absolute), for the services' own pages. */
  internalLinks: string[];
};

const BOOKING_PROVIDERS: [RegExp, string][] = [
  [/calendly\.com/i, "Calendly"],
  [/booksy\.com/i, "Booksy"],
  [/fresha\.com/i, "Fresha"],
  [/treatwell\./i, "Treatwell"],
  [/opentable\./i, "OpenTable"],
  [/thefork\.|lafourchette\./i, "TheFork"],
  [/simplybook\./i, "SimplyBook"],
  [/acuityscheduling\.com/i, "Acuity"],
  [/setmore\.com/i, "Setmore"],
  [/squareup\.com\/appointments|square\.site\/book/i, "Square"],
  [/resy\.com/i, "Resy"],
  [/doctolib\./i, "Doctolib"],
  [/mindbodyonline\.com|mindbody\.io/i, "Mindbody"],
  [/zenchef\./i, "Zenchef"],
  [/booking\.com/i, "Booking.com"],
  [/youcanbook\.me/i, "YouCanBookMe"],
  [/zcal\.co|cal\.com\//i, "Cal.com"],
  [/bookeo\.com|checkfront\.com|fareharbor\.com|regiondo\./i, "Booking widget"],
  [/amelia|bookly|wp-booking|ameliabooking/i, "WordPress booking"],
];

const TESTIMONIAL_MARK = /(?:^|[\s_-])(testimonials?|reviews?|recensioni|opinion[ie]s|t[eé]moignages?|bewertungen|kundenstimmen|recenzii)(?:[\s_-]|$)|trustpilot|trustindex|elfsight|google-reviews/i;
/** A menu or footer repeats on every page: "Reviews" in it is a link to another page, not a section of this one. */
const MENU = "a, button, nav, header, footer, [role=navigation], [role=banner], [role=contentinfo]";
/** Longer than this is a sentence, not the name of a section. */
const LABEL_LENGTH = 60;

/** An address hidden by Cloudflare's email protection: visitors see it, robots get a placeholder. */
const HIDDEN_EMAIL = /\/cdn-cgi\/l\/email-protection/i;
const WRITTEN_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}|\[email\s*protected\]/i;

const NEWSLETTER_MARK = /newsletter|subscribe|mailchimp|mc4wp|klaviyo|sendinblue|brevo|convertkit|mailerlite|iscriviti|suscr|abonn|anmelden|abonează/i;

const CONTACT_FORM_MARK = /wpcf7|wpforms|gform|elementor-form|hs-form|hbspt|ninja-forms|frm_form|formidable|jotform|typeform|tally\.so|forms\.gle|docs\.google\.com\/forms|contact-form|fluentform|forminator/i;

const BLOG_PATH = /\/(blog|news|articles?|articoli|notizie|noticias|actualites|actualités|magazine|aktuelles|neuigkeiten|stiri|știri|journal|insights|resources|ratgeber)(\/|$|\?)/i;

const LANGUAGE_LINK = /^\/(en|es|fr|it|de|ro|pt|nl|pl)(\/|$)|[?&]lang=[a-z]{2}\b|^https?:\/\/(en|es|fr|it|de|ro)\./i;

function absolute(href: string, base: URL): URL | null {
  try {
    return new URL(href, base);
  } catch {
    return null;
  }
}

/**
 * The whole page's text size and fixed width, from its own CSS. Only a rule
 * for body, p or the page's frame itself says something about the whole page:
 * one small caption (".card p"), a max-width, a rule for print or for wide
 * screens, and "html { font-size: 10px }" (a way to count in rem) do not
 * (imagestudio.com, 15 Dec: 9px labels on a page whose text is 14px).
 */
function baseStyles(css: string): { textPx: number | null; widthPx: number | null } {
  // Without comments and @ blocks (@media, @font-face, @supports).
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@[^{};]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  const size: { body: number | null; p: number | null } = { body: null, p: null };
  let widthPx: number | null = null;
  for (const [, selectors, block] of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const names = selectors.split(",").map((name) => name.trim().toLowerCase());
    const font = /(?:^|[;\s])font-size\s*:\s*(\d+(?:\.\d+)?)(px)?/i.exec(block);
    for (const name of ["body", "p"] as const) if (font && names.includes(name)) size[name] = font[2] ? Number(font[1]) : null;
    if (names.some((name) => ["body", "html", "#page", ".container", "#wrapper"].includes(name))) {
      const width = /(?:^|[;\s])(?:min-)?width\s*:\s*(\d{3,4})px/i.exec(block);
      if (width && Number(width[1]) > 480 && !/max-width\s*:\s*100(?:%|vw)/i.test(block)) widthPx = Number(width[1]);
    }
  }
  return { textPx: size.p ?? size.body, widthPx };
}

export function readHomepage(html: string, pageUrl: string): HomepageFacts {
  const base = new URL(pageUrl);
  const host = base.hostname.replace(/^www\./, "");
  const $ = cheerio.load(html);
  const raw = html;

  const hrefs = $("a[href]")
    .map((_, el) => ($(el).attr("href") ?? "").trim())
    .get()
    .filter(Boolean);
  const sources = [
    ...$("script[src], iframe[src], link[href]")
      .map((_, el) => $(el).attr("src") ?? $(el).attr("href") ?? "")
      .get(),
  ];

  const internalLinks: string[] = [];
  let blogLink: string | null = null;
  let languageLinks = 0;
  for (const href of hrefs) {
    if (LANGUAGE_LINK.test(href)) languageLinks += 1;
    const url = absolute(href, base);
    if (!url || !/^https?:$/.test(url.protocol)) continue;
    if (url.hostname.replace(/^www\./, "") !== host) continue;
    url.hash = "";
    internalLinks.push(url.toString());
    if (!blogLink && BLOG_PATH.test(url.pathname)) blogLink = url.toString();
  }

  const everything = `${hrefs.join(" ")} ${sources.join(" ")} ${raw.slice(0, 400_000)}`;
  let bookingProvider: string | null = null;
  for (const [pattern, name] of BOOKING_PROVIDERS) {
    if (pattern.test(everything)) {
      bookingProvider = name;
      break;
    }
  }

  // Visible text, after the scripts and styles are read above.
  const classAndIds = $("[class], [id]")
    .map((_, el) => `${$(el).attr("class") ?? ""} ${$(el).attr("id") ?? ""}`)
    .get()
    .join(" ");
  const styles = $("style")
    .map((_, el) => $(el).text())
    .get()
    .join("\n");
  const jsonLd = $('script[type="application/ld+json"]')
    .map((_, el) => $(el).text())
    .get()
    .join("\n");
  $("script, style, noscript, template").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim().toLowerCase();
  const linkText = $("a, button")
    .map((_, el) => $(el).text())
    .get()
    .join(" | ");

  const formElements = $("form");
  let contactForm = CONTACT_FORM_MARK.test(classAndIds) || CONTACT_FORM_MARK.test(sources.join(" "));
  let newsletter = false;
  formElements.each((_, form) => {
    const f = $(form);
    const hasEmail = f.find('input[type="email"], input[name*="mail" i]').length > 0;
    const hasMessage = f.find("textarea").length > 0;
    const isSearch = f.attr("role") === "search" || f.find('input[type="search"], input[name="s"]').length > 0;
    if (isSearch) return;
    const marker = `${f.attr("class") ?? ""} ${f.attr("id") ?? ""} ${f.attr("action") ?? ""} ${f.text()}`;
    if (hasMessage || (hasEmail && f.find("input, textarea, select").length >= 3)) contactForm = true;
    if (hasEmail && !hasMessage && NEWSLETTER_MARK.test(marker)) newsletter = true;
  });
  if (!newsletter && NEWSLETTER_MARK.test(classAndIds) && $('input[type="email"]').length > 0) newsletter = true;

  const headingsText = $("h1, h2, h3, h4, summary, dt")
    .map((_, el) => $(el).text())
    .get()
    .join(" | ");

  // The small line above a heading ("Testimonials" over "Stories from our clients") names the section as much as the heading does.
  const labelsText = $("body *")
    .not("h1, h2, h3, h4, summary, dt")
    .map((_, el) => {
      const own = $(el)
        .contents()
        .map((__, node) => (node.type === "text" ? node.data : ""))
        .get()
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      return own && own.length <= LABEL_LENGTH && $(el).closest(MENU).length === 0 ? own : null;
    })
    .get()
    .join(" | ");

  const viewport = $('meta[name="viewport"]').attr("content")?.trim() || null;
  const widthMatch = viewport ? /width\s*=\s*(\d{3,4})/.exec(viewport) : null;
  const whole = baseStyles(styles);
  const fixedWidthPx = widthMatch ? Number(widthMatch[1]) : whole.widthPx;
  const tinyTextPx = whole.textPx !== null && whole.textPx < 12 ? whole.textPx : null;

  return {
    lang: $("html").attr("lang")?.trim().toLowerCase() || null,
    hreflangs: [
      ...new Set(
        $('link[rel="alternate"][hreflang]')
          .map((_, el) => ($(el).attr("hreflang") ?? "").toLowerCase())
          .get()
          .filter((code) => code && code !== "x-default"),
      ),
    ],
    languageLinks,
    viewport,
    forms: formElements.length,
    contactForm,
    phoneLinks: hrefs.filter((href) => /^tel:/i.test(href)).length,
    whatsapp: hrefs.some((href) => /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\/|web\.whatsapp\.com/i.test(href)),
    emailLinks: hrefs.filter((href) => /^mailto:/i.test(href) || HIDDEN_EMAIL.test(href)).length,
    emailWritten: WRITTEN_EMAIL.test(text) || $("[data-cfemail]").length > 0,
    booking: Boolean(bookingProvider) || mentionsBooking(linkText),
    bookingProvider,
    testimonials: TESTIMONIAL_MARK.test(classAndIds) || /"(Review|AggregateRating)"/.test(jsonLd) || namesReviews({ headings: headingsText, labels: labelsText }),
    faq: /\bfaq\b/i.test(classAndIds) || /"FAQPage"/.test(jsonLd) || mentionsQuestions(`${headingsText} | ${labelsText}`) || $("details").length >= 3,
    newsletter,
    blogLink,
    tinyTextPx,
    fixedWidthPx: fixedWidthPx && fixedWidthPx > 480 ? fixedWidthPx : null,
    text,
    internalLinks: [...new Set(internalLinks)],
  };
}

/** The beginning and the end of a long homepage are kept: the end is where the contact details are. */
const WORDS_START = 6000;
const WORDS_END = 2500;

/**
 * Everything the homepage says, menu and footer included, for the AI step to
 * check the findings against: the rules look for words, and a section named in
 * words they do not know was reported as missing (15 Dec 2026).
 */
export function homepageWords(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, noscript, template, svg").remove();
  // Elements side by side without a space between them would glue two words into one.
  $("body *").append(" ");
  const text = $("body").text().replace(/\s+/g, " ").trim();
  return text.length <= WORDS_START + WORDS_END ? text : `${text.slice(0, WORDS_START)} [...] ${text.slice(-WORDS_END)}`;
}
