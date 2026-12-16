import type { PageSpeedMetrics } from "@/lib/site-intel/pagespeed";

import { deepMeta } from "../deep/kinds";
import { canJudgeDeep, deepFindings, type DeepSite } from "../deep/rules";
import type { OpportunityKind } from "../shared";
import { readHomepage, type HomepageFacts } from "./homepage";

/**
 * The rules: cheap checks, no AI, that find what a website is missing and
 * what that costs its owner (Daniel, 12 Dec: "they don't have a blog and miss
 * traffic and sales; or issues. We find real problems and offer the
 * solution"). Each returns the facts it saw (evidence), the page it is about
 * and a commercial weight: how much the fix is worth to the business, and so
 * how strong the pitch is. The blog comes first - it is where RepGet's own
 * articles go.
 *
 * evidenceKey is what makes a finding "the same finding again": the stable
 * facts only (which services lack a page, which pages are broken), never a
 * figure that moves from one run to the next (seconds, days). signature.ts
 * hashes it.
 */

export type Finding = {
  kind: OpportunityKind;
  pageUrl: string;
  /** 0-100: how much this is worth to the business. */
  weight: number;
  evidenceKey: string;
  evidence: Record<string, unknown>;
};

/**
 * How much of the website is known. A rule that says something is MISSING
 * from the site needs enough of it; with less it stays quiet (15 Dec: the
 * scan now also takes websites without a Website Health check, and Free's
 * check reads 10 pages only).
 */
export type Coverage = {
  /** Pages read (title and heading known). */
  read: number;
  /** Every page is known: the crawl ran out of links before its limit, or the sitemap was read whole. */
  complete: boolean;
  /** Pages known by their address only (sitemap, links on the pages read), blog posts left out. */
  knownUrls: string[];
};

export type SiteSnapshot = {
  homepageUrl: string;
  /** Null when the homepage could not be fetched: the HTML rules then stay quiet. */
  homepageHtml: string | null;
  website: {
    industry: string | null;
    description: string | null;
    country: string | null;
    language: string | null;
    siteLanguages: string[];
    services: string[];
    blogUrl: string | null;
  };
  /** The pages read: the last finished Website Health check's, else the few the scan read itself (snapshot.ts). */
  pages: { url: string; title: string | null; h1: string | null; statusCode: number | null }[];
  /** WordPress posts read through its REST API (site_posts). */
  posts: { url: string; publishedAt: Date | null }[];
  /** The sitemap's blog-like addresses with their last change, when known. */
  sitemap: { url: string; lastmod: Date | null }[];
  coverage: Coverage;
  pageSpeed: PageSpeedMetrics | null;
  /** The main pages read for the deeper checks (deep/); null when none of those is switched on. */
  deep?: DeepSite | null;
  /** From a phone render, when the screenshot provider reported it. */
  mobileRender: { scrollWidth: number; viewportWidth: number } | null;
  now: Date;
};

export const STALE_BLOG_DAYS = 90;
/** "Slow on phones": the main content takes longer than this to appear. */
export const SLOW_LCP_MS = 4000;
export const SLOW_FCP_MS = 3000;
/** From here nobody argues about it; between the two, many websites are. */
export const VERY_SLOW_LCP_MS = 6000;

const DAY = 86_400_000;

/**
 * Businesses whose customers book a time: a booking tool is worth money to
 * them. Words in the six languages, matched in the industry and description.
 */
const BOOKING_NICHES =
  /\b(dent(ist|al)|clinic|clinica|clínica|klinik|clinique|salon|salone|barber|barbiere|peluquer|coiffeur|friseur|frizer|spa|massage|massagg|masaj|beauty|bellezza|estetic|esthétique|kosmetik|nail|unghie|restaurant|ristorante|restaurante|trattoria|pizzeria|bistro|caf[eé]|hotel|b&b|bed and breakfast|hostel|agriturismo|apartment rental|physio|fisioterap|kinésithérap|physiotherap|kinetoterap|osteopat|chiropract|therap|terapeut|psycholog|psicolog|nutrition|nutrizion|dietist|vet(erinar)?|tierarzt|yoga|pilates|fitness|gym|palestra|gimnasio|personal trainer|tattoo|tatuaj|photograph|fotograf|tutor|lezioni|clases|cours|nachhilfe|meditat|driving school|autoscuola|autoescuela|auto-école|fahrschule|consult(ant|ing|ation)|consulen|lawyer|avvocat|abogad|avocat|rechtsanwalt|notar|accountant|commercialista|steuerberater|optic|ottic|óptic|opticien|optiker)\b/i;

/** Countries where customers speak more than one language. */
const MULTILINGUAL_COUNTRIES = new Set(["CH", "BE", "CA", "LU", "IE", "MT", "CY", "FI", "SG", "IN", "ZA", "ES", "AD", "MD", "AE", "IL", "MA", "TN", "DZ"]);

/** The main language of a country, where one dominates. */
const COUNTRY_LANGUAGE: Record<string, string> = {
  IT: "it", ES: "es", FR: "fr", DE: "de", AT: "de", RO: "ro", MD: "ro", PT: "pt", NL: "nl", PL: "pl", GB: "en", US: "en", IE: "en", AU: "en",
  NZ: "en", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", BR: "pt", GR: "el", HU: "hu", CZ: "cs", SK: "sk", HR: "hr", SI: "sl", BG: "bg",
};

/** Tourism and hospitality: their visitors come from abroad. */
const TOURISM = /\b(hotel|b&b|hostel|resort|villa|apartment|holiday|vacation|vacanz|vacaciones|vacances|ferien|tour|travel|viaggi|viaje|voyage|reise|excursion|escursion|guide|winery|cantina|bodega|agriturismo|camping|beach|spiaggia|playa|plage)\b/i;

function lang2(value: string | null | undefined): string | null {
  const code = value?.trim().toLowerCase().slice(0, 2);
  return code && /^[a-z]{2}$/.test(code) ? code : null;
}

function rootOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}/`;
  } catch {
    return url;
  }
}

function slugWords(value: string): string[] {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4);
}

/** Words that say "a service", not which one: a page under /services/ is not every service's page. */
const ANY_SERVICE = /^(servi[czs]|dienst|leistung|profes)/;

/** A word without its ending, so "videos" finds "video" and "impianti" finds "impianto". */
function stem(word: string): string {
  const singular = word.replace(/(ies|s)$/, "");
  const base = singular.length >= 4 ? singular : word;
  const short = base.replace(/[aeiouy]$/, "");
  return short.length >= 5 ? short : base;
}

const serviceStems = (service: string) => slugWords(service).filter((word) => !ANY_SERVICE.test(word)).map(stem);

/** Blog posts: never a service's own page, whatever words their address has. */
export const BLOG_LIKE = /\/(blog|news|articles?|articoli|notizie|noticias|actualites|aktuelles|stiri|magazine|journal|insights|\d{4}\/\d{2})\//i;

/** Fewer pages than this say nothing about what the site does not have (a menu built by a script, a wall in front of it). */
export const MIN_PAGES_TO_JUDGE = 3;
/** ... unless every page is known and the homepage itself has this much text: a real one-page website. */
export const ONE_PAGE_SITE_TEXT = 600;

const pageKey = (url: string) => safePath(url).replace(/\/+$/, "").toLowerCase() || "/";

/** Addresses known but not read: the sitemap's, the links on the pages read and on the homepage, blog posts left out. */
function unreadAddresses(snapshot: SiteSnapshot, home: HomepageFacts | null): string[] {
  const read = new Set(snapshot.pages.map((page) => pageKey(page.url)));
  const known = [...snapshot.coverage.knownUrls, ...(home?.internalLinks ?? [])].filter((url) => !BLOG_LIKE.test(`${safePath(url)}/`));
  return [...new Set(known.map(pageKey))].filter((path) => path !== "/" && !read.has(path));
}

const pagesKnown = (snapshot: SiteSnapshot, home: HomepageFacts | null) => new Set(snapshot.pages.map((page) => pageKey(page.url))).size + unreadAddresses(snapshot, home).length;

/** The most pages shown to the AI step, which says whether one of them is about a service. */
const PAGES_TO_CHECK = 200;

/** The pages read, without the homepage and the blog's posts. One that answered with an error still counts: it may only refuse robots. */
const ownPages = (snapshot: SiteSnapshot) => snapshot.pages.filter((page) => pageKey(page.url) !== "/" && !BLOG_LIKE.test(`${safePath(page.url)}/`));

/** The website's own pages, without the homepage and the blog's posts: where a service's page would be. */
export function sitePages(snapshot: SiteSnapshot): { path: string; title: string | null }[] {
  const read = ownPages(snapshot).map((page) => ({ path: pageKey(page.url), title: [page.title, page.h1].filter(Boolean).join(" - ").slice(0, 140) || null }));
  return [...read, ...unreadAddresses(snapshot, homeOf(snapshot)).map((path) => ({ path, title: null }))].slice(0, PAGES_TO_CHECK);
}

/** Enough of the site read to say "there is no contact, no blog, no questions page". */
function enoughRead(snapshot: SiteSnapshot, home: HomepageFacts | null): boolean {
  const { read, complete } = snapshot.coverage;
  if (read >= MIN_PAGES_TO_JUDGE) return true;
  return complete && (pagesKnown(snapshot, home) >= MIN_PAGES_TO_JUDGE || (home?.text.length ?? 0) >= ONE_PAGE_SITE_TEXT);
}

/** Every page known, and more than one or two: enough to say "this service has no page". */
function everyPageKnown(snapshot: SiteSnapshot, home: HomepageFacts | null): boolean {
  return snapshot.coverage.complete && pagesKnown(snapshot, home) >= MIN_PAGES_TO_JUDGE;
}

/**
 * Whether the snapshot is enough to say this kind of problem is there or NOT:
 * the monthly re-check must not call a problem fixed because a rule stayed
 * quiet for want of pages.
 */
export function canJudge(kind: string, snapshot: SiteSnapshot): boolean {
  if (deepMeta(kind) !== null) return canJudgeDeep(kind, snapshot);
  const home = homeOf(snapshot);
  if (!home && kind !== "slow_mobile" && kind !== "broken_pages") return false;
  if (kind === "broken_pages") return snapshot.coverage.read > 0;
  if (kind === "missing_service_pages") return everyPageKnown(snapshot, home);
  if (kind === "no_blog" || kind === "no_contact" || kind === "no_faq") return enoughRead(snapshot, home);
  return true;
}

/**
 * From this weight up a finding is FELT: a visitor runs into it at once
 * (broken pages, a very slow phone page, a page not built for phones, no way
 * to contact or book) and the evidence for it is solid. Weaker evidence for
 * the same kind weighs less, and the rest - more content, more pages - comes
 * after. Every finding is saved and listed, but this order decides which one
 * its owner sees first and which three are emailed (Daniel, 15 Dec: every
 * first result was "services without a page").
 */
export const FELT_WEIGHT = 80;
export const isFelt = (finding: Pick<Finding, "weight">) => finding.weight >= FELT_WEIGHT;

/** The most problems saved per scan: past these nothing is worth its owner's time. */
export const MAX_PROBLEMS = 8;

/* --------------------------------------------------------------- the rules */

const BLOG_PAGE = /\/(blog|news|articles?|articoli|notizie|noticias|actualites|aktuelles|stiri|magazine|journal|insights)(\/|$)/i;

/** No blog, or one nobody has written in for three months. */
export function blogRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  const homepage = snapshot.homepageUrl;
  const blogPages = snapshot.pages.filter((page) => BLOG_PAGE.test(safePath(page.url)));
  const dated = [
    ...snapshot.posts.map((post) => post.publishedAt),
    ...snapshot.sitemap.map((entry) => entry.lastmod),
  ].filter((date): date is Date => date instanceof Date && !Number.isNaN(date.getTime()));
  const knownBlog = snapshot.coverage.knownUrls.some((url) => BLOG_PAGE.test(safePath(url)));
  const hasBlog = knownBlog || snapshot.posts.length > 0 || Boolean(snapshot.website.blogUrl) || Boolean(home?.blogLink) || blogPages.length > 0 || snapshot.sitemap.length > 0;

  if (!hasBlog) {
    if (!home || !enoughRead(snapshot, home)) return null;
    return {
      kind: "no_blog",
      pageUrl: homepage,
      weight: 76,
      evidenceKey: "no_blog",
      evidence: { blogLink: false, posts: 0, blogPagesCrawled: 0 },
    };
  }
  if (dated.length === 0) return null;
  const latest = new Date(Math.max(...dated.map((date) => date.getTime())));
  const days = Math.floor((snapshot.now.getTime() - latest.getTime()) / DAY);
  if (days <= STALE_BLOG_DAYS) return null;
  return {
    kind: "stale_blog",
    pageUrl: snapshot.website.blogUrl ?? home?.blogLink ?? homepage,
    weight: 70,
    // The same silence is one finding until a new post breaks it.
    evidenceKey: `stale_blog:${latest.toISOString().slice(0, 10)}`,
    evidence: { lastPostAt: latest.toISOString(), daysSinceLastPost: days, posts: snapshot.posts.length },
  };
}

function safePath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** The address of a page to get in touch. */
const CONTACT_PAGE = /\/(contacts?|contact-?us|contatti|contattaci|contacto|contactenos|kontakt|contactez(-nous)?|nous-contacter|get-in-touch)(\.\w+)?(\/|$)/i;

/**
 * No way to get in touch from the homepage: no form, no phone link, no
 * WhatsApp, no email address and no link to a contact page. With any of them a
 * visitor can write, and saying the opposite is untrue (a live test, 15 Dec:
 * the address was in the footer of the very picture shown as proof).
 */
export function contactRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home) return null;
  if (home.contactForm || home.phoneLinks > 0 || home.whatsapp || home.emailLinks > 0 || home.emailWritten) return null;
  if (home.internalLinks.some((url) => CONTACT_PAGE.test(safePath(url)))) return null;
  if (!enoughRead(snapshot, home)) return null;
  const phoneInText = WRITTEN_PHONE.test(home.text);
  const contactPage = [...snapshot.pages.map((page) => page.url), ...snapshot.coverage.knownUrls].find((url) => CONTACT_PAGE.test(safePath(url)));
  return {
    kind: "no_contact",
    pageUrl: snapshot.homepageUrl,
    // Felt only with no way at all: a number to copy, or a contact page the homepage does not link to, is one.
    weight: contactPage ? 64 : phoneInText ? 74 : 92,
    evidenceKey: `no_contact:${contactPage ? "page" : "none"}`,
    evidence: { contactForm: false, phoneLinks: 0, whatsapp: false, emailLinks: home.emailLinks, phoneWrittenWithoutLink: phoneInText, contactPageNotLinkedFromHomepage: contactPage ?? null },
  };
}

/** A number written on the page without a link to call it. */
const WRITTEN_PHONE = /(?:\+|\(0|\b0)\d[\d\s().\/-]{6,}\d/;
/** The address of a page to book on. */
const BOOKING_PAGE = /[\/_-](book|booking|bookings|book-now|book-online|appointments?|reservations?|reserve|reservar?|reservas|citas?|prenota|prenotazioni?|rendez-vous|reserver|buchen|buchung|termin|terminbuchung|programari|programare|rezervari|rezervare)([\/_.-]|$)/i;

/** A business people book with, and no way to book online. */
export function bookingRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.booking) return null;
  const about = `${snapshot.website.industry ?? ""} ${snapshot.website.description ?? ""}`;
  const niche = BOOKING_NICHES.exec(about);
  if (!niche) return null;
  if ([...snapshot.pages.map((page) => page.url), ...snapshot.coverage.knownUrls, ...home.internalLinks].some((url) => BOOKING_PAGE.test(safePath(url)))) return null;
  return {
    kind: "no_booking",
    pageUrl: snapshot.homepageUrl,
    weight: enoughRead(snapshot, home) ? 84 : 72,
    evidenceKey: "no_booking",
    evidence: { niche: niche[0].toLowerCase(), bookingTool: null },
  };
}

export function testimonialsRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.testimonials) return null;
  return { kind: "no_testimonials", pageUrl: snapshot.homepageUrl, weight: 66, evidenceKey: "no_testimonials", evidence: { reviewsOnHomepage: false } };
}

/** Whether the homepage has no questions and answers: only then are the other pages read for them (snapshot.ts). */
export function homepageLacksQuestions(html: string | null, url: string): boolean {
  if (!html) return false;
  try {
    return !readHomepage(html, url).faq;
  } catch {
    return false;
  }
}

/** No questions and answers on the homepage, on a page of their own, or on any main page read. */
export function faqRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.faq || !enoughRead(snapshot, home)) return null;
  const pagesRead = snapshot.deep?.pages ?? [];
  if (pagesRead.some((page) => page.questions)) return null;
  const faqPage = [...snapshot.pages.map((page) => page.url), ...snapshot.coverage.knownUrls, ...home.internalLinks].some((url) => /faq|domande|preguntas|questions|fragen|intrebari/i.test(safePath(url)));
  if (faqPage) return null;
  return { kind: "no_faq", pageUrl: snapshot.homepageUrl, weight: 55, evidenceKey: "no_faq", evidence: { faqSection: false, faqPage: false, otherPagesRead: Math.max(0, pagesRead.length - 1) } };
}

/** One language, for an audience that speaks more. */
export function languageRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home) return null;
  const languages = new Set([...snapshot.website.siteLanguages.map(lang2), ...home.hreflangs.map(lang2)].filter((code): code is string => Boolean(code)));
  if (languages.size > 1 || home.hreflangs.length > 1 || home.languageLinks >= 2) return null;
  const siteLanguage = lang2(home.lang) ?? lang2(snapshot.website.language);
  const country = snapshot.website.country?.trim().toUpperCase() ?? null;
  const countryLanguage = country ? COUNTRY_LANGUAGE[country] ?? null : null;
  const about = `${snapshot.website.industry ?? ""} ${snapshot.website.description ?? ""}`;
  const reasons: string[] = [];
  if (country && MULTILINGUAL_COUNTRIES.has(country)) reasons.push("multilingual_country");
  if (siteLanguage && countryLanguage && siteLanguage !== countryLanguage) reasons.push("site_language_differs_from_market");
  if (TOURISM.test(about) && siteLanguage !== "en") reasons.push("international_visitors");
  if (reasons.length === 0) return null;
  const suggested = siteLanguage === "en" ? countryLanguage ?? null : "en";
  return {
    kind: "single_language",
    pageUrl: snapshot.homepageUrl,
    weight: 62,
    evidenceKey: `single_language:${siteLanguage ?? "?"}`,
    evidence: { siteLanguage, country, reasons, suggestedLanguage: suggested },
  };
}

/** Not built for phones: no viewport, a fixed width, tiny text, or a page wider than the screen. */
export function mobileRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home) return null;
  const problems: string[] = [];
  if (!home.viewport) problems.push("no_viewport");
  else if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(home.viewport)) problems.push("zoom_disabled");
  if (home.fixedWidthPx) problems.push("fixed_width");
  if (home.tinyTextPx) problems.push("tiny_text");
  if (snapshot.mobileRender && snapshot.mobileRender.scrollWidth > snapshot.mobileRender.viewportWidth + 8) problems.push("horizontal_scroll");
  // Zoom switched off alone is an accessibility point, not a sale.
  if (problems.length === 0 || (problems.length === 1 && problems[0] === "zoom_disabled")) return null;
  return {
    kind: "mobile_issues",
    pageUrl: snapshot.homepageUrl,
    weight: problems.includes("no_viewport") || problems.includes("horizontal_scroll") ? 88 : 72,
    evidenceKey: `mobile_issues:${[...problems].sort().join(",")}`,
    evidence: { problems, viewport: home.viewport, fixedWidthPx: home.fixedWidthPx, tinyTextPx: home.tinyTextPx },
  };
}

/** Slow to appear on a phone (PageSpeed Insights, mobile). */
export function speedRule(snapshot: SiteSnapshot): Finding | null {
  const metrics = snapshot.pageSpeed;
  if (!metrics) return null;
  const slowLcp = metrics.lcpMs !== null && metrics.lcpMs > SLOW_LCP_MS;
  const slowFcp = metrics.fcpMs !== null && metrics.fcpMs > SLOW_FCP_MS;
  if (!slowLcp && !slowFcp) return null;
  const seconds = (ms: number | null) => (ms === null ? null : Math.round(ms / 100) / 10);
  return {
    kind: "slow_mobile",
    pageUrl: snapshot.homepageUrl,
    weight: (metrics.lcpMs ?? 0) > VERY_SLOW_LCP_MS ? 90 : 78,
    evidenceKey: "slow_mobile",
    evidence: { appearsInSeconds: seconds(metrics.fcpMs), mainContentInSeconds: seconds(metrics.lcpMs), cls: metrics.cls, blockingMs: metrics.tbtMs },
  };
}

/** Gone, or the server fails. Not a refusal (401, 403, 429) or "try later" (503): those are often only for robots. */
export const isBrokenStatus = (status: number) => status === 404 || status === 410 || (status >= 500 && status !== 503);

/** Pages the website links to that do not open (snapshot.ts asks for each again before it counts). */
export function brokenPagesRule(snapshot: SiteSnapshot): Finding | null {
  const failing = snapshot.pages.filter((page) => page.statusCode !== null && isBrokenStatus(page.statusCode));
  const broken = [...new Set(failing.map((page) => page.url))].sort();
  if (broken.length === 0) return null;
  return {
    kind: "broken_pages",
    pageUrl: broken[0],
    weight: Math.min(94, 79 + broken.length * 3),
    evidenceKey: `broken_pages:${broken.slice(0, 20).join("|")}`,
    // The server's own answer per page: the proof its owner sees (proof.ts).
    evidence: { brokenPages: broken.slice(0, 10), count: broken.length, statuses: Object.fromEntries(failing.filter((page) => broken.slice(0, 10).includes(page.url)).map((page) => [page.url, page.statusCode])) },
  };
}

/**
 * Services the business offers that have no page of their own (nothing for
 * Google to show for them). One real word in common with any page is enough
 * to leave a service alone: "Music videos" has its page at /music-video, and
 * telling an owner that a page of theirs does not exist costs more than
 * missing one (imagestudio.com, 14 Dec: six services, six pages, all called
 * missing). What is left is checked again by meaning, in the AI step (ai.ts):
 * "AI visibility" may live at /rank-on-chatgpt, or in another language.
 */
export function servicePagesRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  const services = snapshot.website.services.map((name) => name.trim()).filter((name) => name.length >= 3 && name.length <= 60).slice(0, 12);
  if (services.length < 2 || !everyPageKnown(snapshot, home)) return null;
  const plain = (text: string) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ");
  const read = ownPages(snapshot).map((page) => plain(`${safePath(page.url)} ${page.title ?? ""} ${page.h1 ?? ""}`));
  const unread = unreadAddresses(snapshot, home).map(plain);
  const withPage: string[] = [];
  const missing = services.filter((service) => {
    const words = serviceStems(service);
    if (words.length === 0) return false;
    // Only a page that was READ and names the whole service proves it has one.
    if (read.some((page) => words.every((word) => page.includes(word)))) withPage.push(service);
    return ![...read, ...unread].some((page) => words.some((word) => page.includes(word)));
  });
  if (missing.length < 2) return null;
  return {
    kind: "missing_service_pages",
    pageUrl: snapshot.homepageUrl,
    weight: 58,
    evidenceKey: `missing_service_pages:${missing.map((name) => name.toLowerCase()).sort().join("|")}`,
    evidence: { services: missing.slice(0, 6), servicesWithPage: withPage.slice(0, 6), offered: services.length },
  };
}

/** Nothing that keeps a visitor who is not ready to buy: no newsletter, no lead form. */
export function leadCaptureRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.newsletter || home.forms > 0) return null;
  return { kind: "no_lead_capture", pageUrl: snapshot.homepageUrl, weight: 50, evidenceKey: "no_lead_capture", evidence: { newsletter: false, forms: 0 } };
}

/** Less text than this with no link and no form: an empty shell a script fills in, which says nothing about the site. */
export const SHELL_TEXT = 200;

/** The homepage's facts; null when it could not be fetched, read, or is an empty shell. */
function homeOf(snapshot: SiteSnapshot): HomepageFacts | null {
  if (!snapshot.homepageHtml) return null;
  try {
    const home = readHomepage(snapshot.homepageHtml, snapshot.homepageUrl);
    return home.text.length < SHELL_TEXT && home.internalLinks.length === 0 && home.forms === 0 ? null : home;
  } catch {
    return null;
  }
}

/**
 * Every finding for a website, strongest first. The homepage is read once;
 * rules that need it stay quiet without it.
 */
export function detectFindings(snapshot: SiteSnapshot): Finding[] {
  const home = homeOf(snapshot);
  const findings = [
    blogRule(snapshot, home),
    contactRule(snapshot, home),
    bookingRule(snapshot, home),
    testimonialsRule(snapshot, home),
    faqRule(snapshot, home),
    languageRule(snapshot, home),
    mobileRule(snapshot, home),
    speedRule(snapshot),
    brokenPagesRule(snapshot),
    servicePagesRule(snapshot, home),
    leadCaptureRule(snapshot, home),
    ...deepFindings(snapshot),
  ].filter((finding): finding is Finding => finding !== null);
  // A contact form is also lead capture: offer one, not both.
  const withoutDuplicate = findings.some((finding) => finding.kind === "no_contact") ? findings.filter((finding) => finding.kind !== "no_lead_capture") : findings;
  return withoutDuplicate.map((finding) => ({ ...finding, pageUrl: finding.pageUrl || rootOf(snapshot.homepageUrl) })).sort((a, b) => b.weight - a.weight);
}
