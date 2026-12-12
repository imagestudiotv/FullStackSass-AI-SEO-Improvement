import type { PageSpeedMetrics } from "@/lib/site-intel/pagespeed";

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
  /** The latest crawl. */
  pages: { url: string; title: string | null; h1: string | null; statusCode: number | null }[];
  /** WordPress posts read through its REST API (site_posts). */
  posts: { url: string; publishedAt: Date | null }[];
  /** The sitemap's blog-like addresses with their last change, when known. */
  sitemap: { url: string; lastmod: Date | null }[];
  pageSpeed: PageSpeedMetrics | null;
  /** From a phone render, when the screenshot provider reported it. */
  mobileRender: { scrollWidth: number; viewportWidth: number } | null;
  now: Date;
};

export const STALE_BLOG_DAYS = 90;
/** "Slow on phones": the main content takes longer than this to appear. */
export const SLOW_LCP_MS = 4000;
export const SLOW_FCP_MS = 3000;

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

/* --------------------------------------------------------------- the rules */

/** No blog, or one nobody has written in for three months. */
export function blogRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  const homepage = snapshot.homepageUrl;
  const blogPages = snapshot.pages.filter((page) => /\/(blog|news|articles?|articoli|notizie|noticias|actualites|aktuelles|stiri|magazine|journal|insights)(\/|$)/i.test(safePath(page.url)));
  const dated = [
    ...snapshot.posts.map((post) => post.publishedAt),
    ...snapshot.sitemap.map((entry) => entry.lastmod),
  ].filter((date): date is Date => date instanceof Date && !Number.isNaN(date.getTime()));
  const hasBlog = snapshot.posts.length > 0 || Boolean(snapshot.website.blogUrl) || Boolean(home?.blogLink) || blogPages.length > 0 || snapshot.sitemap.length > 0;

  if (!hasBlog) {
    if (!home) return null;
    return {
      kind: "no_blog",
      pageUrl: homepage,
      weight: 95,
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
    weight: 85,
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

/** No way to get in touch from the homepage: no form, no phone link, no WhatsApp. */
export function contactRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home) return null;
  if (home.contactForm || home.phoneLinks > 0 || home.whatsapp) return null;
  const contactPage = snapshot.pages.find((page) => /\/(contact|contatti|contacto|kontakt|contacte?z?)(\/|$)/i.test(safePath(page.url)));
  return {
    kind: "no_contact",
    pageUrl: snapshot.homepageUrl,
    weight: contactPage ? 80 : 90,
    evidenceKey: `no_contact:${contactPage ? "page" : "none"}`,
    evidence: { contactForm: false, phoneLinks: 0, whatsapp: false, emailLinks: home.emailLinks, contactPage: contactPage?.url ?? null },
  };
}

/** A business people book with, and no way to book online. */
export function bookingRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.booking) return null;
  const about = `${snapshot.website.industry ?? ""} ${snapshot.website.description ?? ""}`;
  const niche = BOOKING_NICHES.exec(about);
  if (!niche) return null;
  return {
    kind: "no_booking",
    pageUrl: snapshot.homepageUrl,
    weight: 80,
    evidenceKey: "no_booking",
    evidence: { niche: niche[0].toLowerCase(), bookingTool: null },
  };
}

export function testimonialsRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.testimonials) return null;
  return { kind: "no_testimonials", pageUrl: snapshot.homepageUrl, weight: 70, evidenceKey: "no_testimonials", evidence: { reviewsOnHomepage: false } };
}

export function faqRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.faq) return null;
  const faqPage = snapshot.pages.some((page) => /faq|domande|preguntas|questions|fragen|intrebari/i.test(safePath(page.url)));
  if (faqPage) return null;
  return { kind: "no_faq", pageUrl: snapshot.homepageUrl, weight: 55, evidenceKey: "no_faq", evidence: { faqSection: false, faqPage: false } };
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
    weight: 60,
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
    weight: problems.includes("no_viewport") || problems.includes("horizontal_scroll") ? 82 : 72,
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
    weight: (metrics.lcpMs ?? 0) > 6000 ? 80 : 70,
    evidenceKey: "slow_mobile",
    evidence: { appearsInSeconds: seconds(metrics.fcpMs), mainContentInSeconds: seconds(metrics.lcpMs), cls: metrics.cls, blockingMs: metrics.tbtMs },
  };
}

/** Pages the crawl found broken. */
export function brokenPagesRule(snapshot: SiteSnapshot): Finding | null {
  const broken = snapshot.pages.filter((page) => page.statusCode !== null && page.statusCode >= 400).map((page) => page.url).sort();
  if (broken.length === 0) return null;
  return {
    kind: "broken_pages",
    pageUrl: broken[0],
    weight: Math.min(75, 55 + broken.length * 4),
    evidenceKey: `broken_pages:${broken.slice(0, 20).join("|")}`,
    evidence: { brokenPages: broken.slice(0, 10), count: broken.length },
  };
}

/** Services the business offers that have no page of their own (nothing for Google to show for them). */
export function servicePagesRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  const services = snapshot.website.services.map((name) => name.trim()).filter((name) => name.length >= 3 && name.length <= 60).slice(0, 12);
  if (services.length < 2) return null;
  const haystack = [
    ...snapshot.pages.map((page) => `${safePath(page.url)} ${page.title ?? ""} ${page.h1 ?? ""}`),
    ...(home?.internalLinks ?? []).map(safePath),
  ]
    .join(" \n ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\n]+/g, " ");
  const missing = services.filter((service) => {
    const words = slugWords(service);
    if (words.length === 0) return false;
    // A page that names the service's main words, in its address or its heading.
    const pages = haystack.split("\n");
    return !pages.some((page) => words.every((word) => page.includes(word)));
  });
  if (missing.length < 2) return null;
  return {
    kind: "missing_service_pages",
    pageUrl: snapshot.homepageUrl,
    weight: 68,
    evidenceKey: `missing_service_pages:${missing.map((name) => name.toLowerCase()).sort().join("|")}`,
    evidence: { services: missing.slice(0, 6), offered: services.length },
  };
}

/** Nothing that keeps a visitor who is not ready to buy: no newsletter, no lead form. */
export function leadCaptureRule(snapshot: SiteSnapshot, home: HomepageFacts | null): Finding | null {
  if (!home || home.newsletter || home.forms > 0) return null;
  return { kind: "no_lead_capture", pageUrl: snapshot.homepageUrl, weight: 50, evidenceKey: "no_lead_capture", evidence: { newsletter: false, forms: 0 } };
}

/**
 * Every finding for a website, strongest first. The homepage is read once;
 * rules that need it stay quiet without it.
 */
export function detectFindings(snapshot: SiteSnapshot): Finding[] {
  let home: HomepageFacts | null = null;
  if (snapshot.homepageHtml) {
    try {
      home = readHomepage(snapshot.homepageHtml, snapshot.homepageUrl);
    } catch {
      home = null;
    }
  }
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
  ].filter((finding): finding is Finding => finding !== null);
  // A contact form is also lead capture: offer one, not both.
  const withoutDuplicate = findings.some((finding) => finding.kind === "no_contact") ? findings.filter((finding) => finding.kind !== "no_lead_capture") : findings;
  return withoutDuplicate.map((finding) => ({ ...finding, pageUrl: finding.pageUrl || rootOf(snapshot.homepageUrl) })).sort((a, b) => b.weight - a.weight);
}
