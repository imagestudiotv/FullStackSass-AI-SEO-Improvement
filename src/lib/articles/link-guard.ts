import * as cheerio from "cheerio";
import type { AnyNode, Element, Text } from "domhandler";

import { BLOCK_IDS, isTldrHeading } from "@/lib/articles/article-blocks";
import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import { keyWords, overlap, pageWords, pathWords, speaksOf, vagueAnchor, wholeWord } from "@/lib/articles/link-words";
import { sanitizeHtml } from "@/lib/articles/sanitize";

/**
 * Makes every link in an article point somewhere real.
 *
 * WHAT WAS WRONG. The writer was asked to "work in about N internal links to
 * other pages on this site" without being told a single URL, so it made them
 * up: "#" placeholders, and plausible paths such as
 * /destination-wedding-photography-films that the site never had. Nothing
 * checked them afterwards, and the plugin and the CMS publishers sent the
 * stored HTML exactly as written. The contents list had the same fault: its
 * "#section" links pointed at heading ids the sanitizer had removed.
 *
 * WHAT THIS DOES. It parses the HTML (cheerio, not regular expressions) and
 * decides each anchor on evidence:
 *
 *  - "#", an empty href, a placeholder ("[link]", example.com) or an unusable
 *    scheme: the anchor is unwrapped; its words and formatting stay.
 *  - "#section": kept only when that id exists in this article. A contents
 *    entry whose target is missing is pointed at the heading with the same
 *    text, when there is one; otherwise unwrapped.
 *  - A link to the customer's own site: resolved against THEIR site (never
 *    this application's domain) and judged by a verification verdict
 *    (link-verify.ts). Confirmed missing: replaced only by a verified page
 *    that is clearly about the same thing, otherwise unwrapped. Not checkable
 *    right now: dropped from new articles; kept, and reported, in stored ones.
 *  - Anything else (citations, the backlink, social profiles, mailto: and
 *    tel:) is left exactly as it is.
 *  - Links inside RepGet's own designed blocks (the header and footer
 *    banners' button to the business's site, the map card's directions, the
 *    contact card's mailto:) are not article links: never checked, counted
 *    against the internal link setting or unwrapped here, and no automatic
 *    link is ever put inside a designed block (a customer's HTML block
 *    included).
 *
 * Nothing here guesses a URL from words: every destination written is one
 * that was verified. When no verified, relevant page exists, the text simply
 * stays text.
 */

/* ------------------------------------------------------------------------ */
/* The customer's site                                                      */
/* ------------------------------------------------------------------------ */

export type SiteScope = {
  /** The public origin relative links resolve against, e.g. https://imagestudio.com */
  origin: string;
  /** Hostnames that are this site: its own, and its www / non-www twin. */
  hosts: ReadonlySet<string>;
};

/**
 * The site a website row describes.
 *
 * Only the host itself and its www twin count as the site. Other subdomains
 * are not trusted automatically: shop.example.com may be a different platform,
 * a different owner, or a page that was never meant to be linked.
 */
export function siteScope(site: { url: string; domain?: string | null }): SiteScope {
  const base = new URL(site.url);
  const hosts = new Set<string>();
  const add = (raw: string) => {
    let host: string;
    try {
      host = new URL(`https://${raw.replace(/^[a-z]+:\/\//i, "")}`).hostname;
    } catch {
      return;
    }
    host = host.toLowerCase().replace(/\.$/, "");
    if (!host) return;
    hosts.add(host);
    hosts.add(host.startsWith("www.") ? host.slice(4) : `www.${host}`);
  };
  add(base.hostname);
  if (site.domain) add(site.domain);
  return { origin: base.origin, hosts };
}

export function inScope(url: string | URL, scope: SiteScope): boolean {
  try {
    const parsed = typeof url === "string" ? new URL(url) : url;
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return scope.hosts.has(parsed.hostname.toLowerCase().replace(/\.$/, ""));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------------ */
/* Verdicts (produced by link-verify.ts)                                    */
/* ------------------------------------------------------------------------ */

/**
 * ok: the page answered and is a real page on this site.
 * missing: confirmed not there - 404/410, an error page served as 200, or a
 *   redirect to the homepage.
 * rejected: answered, but not somewhere to link - a login page, a redirect
 *   off the site or to an unrelated page, a non-public address.
 * unavailable: no answer we can judge - timeout, 5xx, 429, a firewall's 403.
 *   Never treated as proof that a page is gone.
 */
export type LinkStatus = "ok" | "missing" | "rejected" | "unavailable";

export type LinkVerdict = {
  /** The URL that was checked, without its #fragment. */
  url: string;
  status: LinkStatus;
  /** Where it ended up after same-site redirects, when it answered. */
  finalUrl: string | null;
  httpStatus: number | null;
  reason: string;
  title: string | null;
  /** True when the destination is an HTML page (a PDF can be linked, not suggested). */
  isHtml: boolean;
  checkedAt: string;
  /** The page's meta description, shortened: what the writer is told the page is (absent in older cache rows). */
  description?: string | null;
};

/**
 * A verified page that new links may point at, most relevant first.
 * `anchors`: more words that may carry a link to it, after its title's own -
 * "pricing" or "prices" for a page titled "Plans" (lib/articles/useful-pages.ts).
 */
export type LinkTarget = { url: string; title: string; score: number; anchors?: string[] };

/**
 * The website's home page, verified, and the names it is linked on: the
 * business's name, then its domain. Its first natural mention in the body
 * links there (guardLinks).
 */
export type HomeLink = { url: string; names: string[] };

/* ------------------------------------------------------------------------ */
/* Reading an href                                                          */
/* ------------------------------------------------------------------------ */

export type Href =
  | { kind: "placeholder" }
  | { kind: "invalid" }
  | { kind: "fragment"; id: string }
  | { kind: "special" }
  | { kind: "external"; url: string }
  | { kind: "internal"; key: string; fragment: string };

/** Hosts that only ever appear as a writer's stand-in for a real address. */
const PLACEHOLDER_HOSTS =
  /^(www\.)?(example\.(com|org|net)|your-?(domain|website|site)\.[a-z.]+|domain\.com|website\.com|site\.com)$/i;

/** hrefs that are a stand-in rather than an address. */
const PLACEHOLDER_HREF =
  /^(#!?|javascript:.*|about:blank|url|link|href|your[-_ ]?(link|url)|link[-_ ]?here|insert[-_ ]?link|todo|tbd|n\/?a)$/i;

/**
 * Classifies an href as written. Internal links resolve against `base`,
 * which is the article's own public address when known and the site's root
 * otherwise - never this application's domain.
 */
export function readHref(raw: string | undefined, scope: SiteScope, base?: string | null): Href {
  const href = (raw ?? "").trim();
  if (!href || PLACEHOLDER_HREF.test(href)) return { kind: "placeholder" };
  // Unfilled template markers: "[URL]", "{{link}}", "<link>", "%7Burl%7D".
  if (/[[\]{}<>]|%5B|%5D|%7B|%7D/i.test(href)) return { kind: "placeholder" };

  if (href.startsWith("#")) {
    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Keep it as written.
    }
    return id ? { kind: "fragment", id } : { kind: "placeholder" };
  }
  if (/^(mailto|tel):/i.test(href)) return { kind: "special" };

  let url: URL;
  try {
    url = new URL(href, base || `${scope.origin}/`);
  } catch {
    return { kind: "invalid" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { kind: "invalid" };
  if (PLACEHOLDER_HOSTS.test(url.hostname)) return { kind: "placeholder" };

  if (!inScope(url, scope)) return { kind: "external", url: url.toString() };

  const fragment = url.hash;
  url.hash = "";
  return { kind: "internal", key: url.toString(), fragment };
}

/** Inside one of RepGet's own designed blocks (not the customer's HTML block): see the module note. */
function inOwnBlock($: cheerio.CheerioAPI, element: AnyNode): boolean {
  const root = $(element).closest(DESIGNED_BLOCK_SELECTOR);
  return root.length > 0 && !root.is(HTML_BLOCK_SELECTOR);
}

/** Inside any designed block, the customer's HTML block included: no automatic link goes there. */
function inAnyBlock($: cheerio.CheerioAPI, element: AnyNode): boolean {
  return $(element).closest(`${DESIGNED_BLOCK_SELECTOR}, ${HTML_BLOCK_SELECTOR}`).length > 0;
}

/** The internal URLs an article links to, for verification before repair. */
export function internalLinkKeys(html: string, scope: SiteScope, base?: string | null): string[] {
  const $ = cheerio.load(html, null, false);
  const keys = new Set<string>();
  $("a[href]").each((_, element) => {
    if (inOwnBlock($, element)) return;
    const href = readHref($(element).attr("href"), scope, base);
    if (href.kind === "internal") keys.add(href.key);
  });
  return [...keys];
}

/* ------------------------------------------------------------------------ */
/* The pass                                                                 */
/* ------------------------------------------------------------------------ */

export type LinkFinding = {
  /** The href exactly as it was written. */
  href: string;
  /** The anchor's visible text. */
  text: string;
  outcome: "kept" | "rewritten" | "replaced" | "unwrapped" | "trimmed" | "unverified";
  reason: string;
  /** The internal URL it resolved to, when it was internal. */
  url?: string;
  verdict?: LinkStatus;
  /** The new href, for rewritten and replaced links. */
  replacement?: string;
  /** The anchor before and after, for a reviewer. */
  before: string;
  after: string;
};

export type GuardOptions = {
  scope: SiteScope;
  /**
   * "generated": the writer just produced this. Anything unproven goes, and
   * automatic links may be added up to maxAutoLinks.
   *
   * "existing": stored or hand-edited content. Confirmed defects are fixed,
   * but a link that merely could not be checked right now is kept and
   * reported - a timeout is not proof that a page is gone, and a person may
   * have put that link there on purpose. Nothing is added.
   */
  mode: "generated" | "existing";
  /** Verdicts by internal URL (no fragment). See link-verify.ts. */
  verdicts: ReadonlyMap<string, LinkVerdict>;
  /** The article's own public address: never linked to, and the relative base. */
  articleUrl?: string | null;
  /** Verified pages, most relevant first: for new links and replacements. */
  targets?: LinkTarget[];
  /**
   * The website's internalLinkTarget: the most automatic internal links a
   * new article gets. 0 means none. Links a person added are never removed
   * to meet it.
   */
  maxAutoLinks?: number;
  /** hrefs left untouched whatever they are, such as a matched backlink. */
  protectedHrefs?: string[];
  /**
   * New articles only: the verified home page, linked on the first natural
   * mention of the business's name (or domain) in the body - never in a
   * heading, the TL;DR, the contents list, the FAQ, a table or a designed
   * block. It counts within maxAutoLinks when that leaves room for at least
   * one page link (2 or more); with maxAutoLinks 1 it comes on top, once;
   * with 0 there is none.
   */
  home?: HomeLink | null;
  /**
   * New articles only (the safer article writer): verified pages with what
   * the customer sells, best first. When the article links to none of them,
   * one gets a link before any other page, on words of the body that speak of
   * it (link-words.ts speaksOf), in the same places as every new link. It
   * takes one of the maxAutoLinks: the article's last other page link makes
   * room for it when they are all used. Given, even empty, no new link goes
   * on a word that says nothing about its page ("online", "offer").
   * `names` are the business's own, which name no page; `language` is the
   * article's, for the endings of its words.
   */
  preferred?: { pages: LinkTarget[]; names: readonly string[]; language: string | null };
};

export type GuardResult = {
  html: string;
  changed: boolean;
  findings: LinkFinding[];
  inserted: LinkTarget[];
};

/** Replacement and new links need at least this much in common with the text. */
const MIN_RELEVANCE = 2;

/** Tags inside which a new link would be wrong: nested, in code, or in a heading. */
const NO_LINK_INSIDE = new Set(["a", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "script", "style"]);

/** A slug for a heading id: lowercase words joined by hyphens. */
export function headingId(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug && /^[a-z]/.test(slug) ? slug : `section-${slug || "x"}`;
}

const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** Same document: same URL once trailing slashes and fragments are ignored. */
function sameDocument(a: string, b: string): boolean {
  const strip = (value: string) => {
    try {
      const url = new URL(value);
      url.hash = "";
      url.hostname = url.hostname.replace(/^www\./, "");
      url.protocol = "https:";
      return url.toString().replace(/\/+(\?|$)/, "$1");
    } catch {
      return value;
    }
  };
  return strip(a) === strip(b);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

export function guardLinks(html: string, options: GuardOptions): GuardResult {
  const { scope, mode, verdicts } = options;
  const $ = cheerio.load(html, null, false);
  const findings: LinkFinding[] = [];
  const protectedHrefs = new Set(options.protectedHrefs ?? []);
  const base = options.articleUrl && inScope(options.articleUrl, scope) ? options.articleUrl : null;
  let changed = false;

  const outer = (el: Element) => $.html(el) ?? "";
  const textOf = (el: Element) => $(el).text().replace(/\s+/g, " ").trim();

  /** Keeps the words and formatting, loses the link. */
  const unwrap = (el: Element) => {
    $(el).replaceWith($(el).contents());
    changed = true;
  };

  const record = (
    el: Element | null,
    href: string,
    text: string,
    before: string,
    finding: Omit<LinkFinding, "href" | "text" | "before" | "after">,
  ) => {
    findings.push({ href, text, before, after: el ? outer(el) : escapeHtml(text), ...finding });
  };

  /* --- Headings, for fragment links ------------------------------------- */
  const ids = new Set<string>();
  $("[id]").each((_, el) => {
    const id = $(el).attr("id");
    if (id) ids.add(id);
  });
  const headings = $("h2, h3, h4, h5, h6").toArray();

  /** The heading a contents entry means, by its id's slug or its text. */
  const headingFor = (id: string, text: string): Element | null => {
    const wantText = normalizeText(text);
    for (const heading of headings) {
      const headingText = textOf(heading);
      if (headingId(headingText) === headingId(id) || normalizeText(headingText) === wantText) {
        return heading;
      }
    }
    return null;
  };

  const uniqueId = (wanted: string) => {
    let id = wanted;
    for (let n = 2; ids.has(id); n++) id = `${wanted}-${n}`;
    ids.add(id);
    return id;
  };

  /* --- Every anchor, in document order ---------------------------------- */
  const linked = new Set<string>();
  const internalKept: Element[] = [];
  /** Links the writer made to the home page, kept apart from page links (options.home). */
  const homeKept: Element[] = [];
  const home = mode === "generated" && options.home && inScope(options.home.url, scope) ? options.home : null;
  const targets = options.targets ?? [];

  /**
   * A verified page clearly about what this anchor SAYS. Judged on the
   * visible words only: the broken URL's slug was invented too, and a
   * reader clicking "films" must not land on a photography page because a
   * made-up slug mentioned photography.
   */
  const replacementFor = (text: string): LinkTarget | null => {
    const wanted = keyWords(text);
    let best: { target: LinkTarget; score: number } | null = null;
    for (const target of targets) {
      if (linked.has(target.url)) continue;
      if (base && sameDocument(target.url, base)) continue;
      const have = new Set([...keyWords(target.title), ...keyWords(pathWords(target.url))]);
      const score = overlap(wanted, have);
      if (score >= MIN_RELEVANCE && (!best || score > best.score)) best = { target, score };
    }
    return best?.target ?? null;
  };

  for (const el of $("a").toArray()) {
    const hrefAttr = $(el).attr("href");
    const written = hrefAttr ?? "";
    const text = textOf(el);
    const before = outer(el);

    if (hrefAttr !== undefined && protectedHrefs.has(hrefAttr)) continue;
    // A designed block's own link (a banner's button): not an article link.
    if (inOwnBlock($, el)) continue;

    const href = readHref(hrefAttr, scope, base);

    if (href.kind === "placeholder" || href.kind === "invalid") {
      unwrap(el);
      record(null, written, text, before, {
        outcome: "unwrapped",
        reason: href.kind === "placeholder" ? "placeholder link with no destination" : "not a usable address",
      });
      continue;
    }

    if (href.kind === "special" || href.kind === "external") continue;

    if (href.kind === "fragment") {
      if (ids.has(href.id)) continue;
      const heading = headingFor(href.id, text);
      if (heading) {
        const id = $(heading).attr("id") ?? uniqueId(headingId(textOf(heading)));
        $(heading).attr("id", id);
        $(el).attr("href", `#${id}`);
        changed = true;
        record(el, written, text, before, {
          outcome: "rewritten",
          reason: "section link pointed at a heading id that did not exist",
          replacement: `#${id}`,
        });
      } else {
        unwrap(el);
        record(null, written, text, before, {
          outcome: "unwrapped",
          reason: "section link with no matching heading in the article",
        });
      }
      continue;
    }

    /* Internal: the customer's own site. */
    const key = href.key;
    if (base && sameDocument(key, base)) {
      unwrap(el);
      record(null, written, text, before, { outcome: "unwrapped", reason: "links to the article itself", url: key });
      continue;
    }

    const verdict = verdicts.get(key);
    const status: LinkStatus = verdict?.status ?? "unavailable";

    if (status === "ok") {
      const destination = verdict?.finalUrl ?? key;
      if (mode === "generated" && linked.has(destination)) {
        unwrap(el);
        record(null, written, text, before, {
          outcome: "unwrapped",
          reason: "second link to the same page",
          url: key,
          verdict: status,
        });
        continue;
      }
      // A redirect's target may not have the same section, so the fragment
      // survives only when the page did not move.
      const next = destination === key ? `${destination}${href.fragment}` : destination;
      linked.add(destination);
      if (home && sameDocument(destination, home.url)) homeKept.push(el);
      else internalKept.push(el);
      if (next !== written) {
        $(el).attr("href", next);
        changed = true;
        record(el, written, text, before, {
          outcome: "rewritten",
          reason: destination === key ? "made absolute on the website" : `page moved: ${verdict?.reason ?? "redirect"}`,
          url: key,
          verdict: status,
          replacement: next,
        });
      } else {
        record(el, written, text, before, { outcome: "kept", reason: "verified", url: key, verdict: status });
      }
      continue;
    }

    if (status === "missing" || status === "rejected") {
      const replacement = replacementFor(text);
      if (replacement) {
        $(el).attr("href", replacement.url);
        linked.add(replacement.url);
        internalKept.push(el);
        changed = true;
        record(el, written, text, before, {
          outcome: "replaced",
          reason: `${verdict?.reason ?? status}; replaced with a verified page on the same topic`,
          url: key,
          verdict: status,
          replacement: replacement.url,
        });
      } else {
        unwrap(el);
        record(null, written, text, before, {
          outcome: "unwrapped",
          reason: verdict?.reason ?? status,
          url: key,
          verdict: status,
        });
      }
      continue;
    }

    // Unavailable, or never checked.
    if (mode === "generated") {
      unwrap(el);
      record(null, written, text, before, {
        outcome: "unwrapped",
        reason: `could not be verified (${verdict?.reason ?? "not checked"})`,
        url: key,
        verdict: status,
      });
    } else {
      linked.add(key);
      record(el, written, text, before, {
        outcome: "unverified",
        reason: `kept: could not be verified (${verdict?.reason ?? "not checked"})`,
        url: key,
        verdict: status,
      });
    }
  }

  /* --- The home page, on the business's name ---------------------------- */
  const limit = Math.max(0, options.maxAutoLinks ?? 0);
  const usedBlocks = new Set<AnyNode>();
  const blocks = mode === "generated" ? linkableBlocks($) : [];
  const inserted: LinkTarget[] = [];
  let homeLinked = false;
  if (home) {
    // A second link the writer made to it goes; with a limit of 0, every one.
    for (const el of homeKept.slice(limit > 0 ? 1 : 0)) {
      const written = $(el).attr("href") ?? "";
      const text = textOf(el);
      const before = outer(el);
      unwrap(el);
      record(null, written, text, before, {
        outcome: "trimmed",
        reason: limit > 0 ? "second link to the home page" : `over the website's internal link setting (${limit})`,
      });
    }
    homeLinked = limit > 0 && homeKept.length > 0;
    if (limit > 0 && !homeLinked && !(base && sameDocument(home.url, base))) {
      const name = insertBrandLink($, home, blocks, usedBlocks);
      if (name) {
        linked.add(home.url);
        inserted.push({ url: home.url, title: name, score: 0 });
        homeLinked = true;
        changed = true;
      }
    }
  }
  // The home link takes a slot only when one is still left for a page.
  let pageLimit = homeLinked && limit >= 2 ? limit - 1 : limit;

  /* --- A page with what the customer sells, before any other ------------- */
  const { preferred } = options;
  if (mode === "generated" && limit > 0 && preferred && preferred.pages.length > 0) {
    const isPreferred = (el: Element) => preferred.pages.some((page) => sameDocument(new URL($(el).attr("href") ?? "", scope.origin).toString(), page.url));
    if (internalKept.some(isPreferred)) {
      // The writer linked one already: it is not the link the limit takes out.
      internalKept.sort((a, b) => Number(isPreferred(b)) - Number(isPreferred(a)));
    } else {
      for (const page of preferred.pages) {
        if (!inScope(page.url, scope) || (base && sameDocument(page.url, base)) || (home && sameDocument(page.url, home.url))) continue;
        if (!insertPreferredLink($, page, blocks, usedBlocks, preferred)) continue;
        linked.add(page.url);
        inserted.push(page);
        pageLimit -= 1;
        changed = true;
        break;
      }
    }
  }

  /* --- The automatic-link limit, for new articles only ------------------- */
  if (mode === "generated" && internalKept.length > pageLimit) {
    for (const el of internalKept.slice(pageLimit)) {
      const written = $(el).attr("href") ?? "";
      const text = textOf(el);
      const before = outer(el);
      unwrap(el);
      record(null, written, text, before, {
        outcome: "trimmed",
        reason: `over the website's internal link setting (${limit})`,
      });
    }
  }

  /* --- New links to verified pages -------------------------------------- */
  let budget = mode === "generated" ? pageLimit - Math.min(internalKept.length, pageLimit) : 0;
  if (budget > 0 && targets.length > 0) {
    for (const target of targets) {
      if (budget <= 0) break;
      if (linked.has(target.url)) continue;
      if (base && sameDocument(target.url, base)) continue;
      if (home && sameDocument(target.url, home.url)) continue;
      // The same page under another spelling of its address.
      if (preferred && [...linked].some((url) => sameDocument(url, target.url))) continue;
      if (insertLink($, target, blocks, usedBlocks, preferred !== undefined)) {
        linked.add(target.url);
        inserted.push(target);
        budget -= 1;
        changed = true;
      }
    }
  }

  if (!changed) return { html, changed: false, findings, inserted };
  // Back through the sanitizer, so what is stored is exactly what every other
  // save path would store, and a second pass finds nothing left to do.
  return {
    html: sanitizeHtml($.html(), { siteHosts: scope.hosts }),
    changed: true,
    findings,
    inserted,
  };
}

/** "Frequently asked questions" headings, in the languages articles are written in. */
const FAQ_HEADING =
  /(frequently asked|^\s*faqs?\b|preguntas frecuentes|domande frequenti|questions fr[ée]quentes|foire aux questions|h[äa]ufig gestellte|perguntas frequentes|veelgestelde vragen|[îi]ntreb[ăa]ri frecvente)/i;

/** Headings that open a part of the article no new link goes in. */
const CLOSED_SECTION_IDS: ReadonlySet<string> = new Set(Object.values(BLOCK_IDS));

/**
 * The paragraphs and list items a NEW link may go in, in document order.
 * Not in: the TL;DR, the contents list (a list of "#section" links), the FAQ
 * (questions and answers), the end blocks (Sources, Recommended, the contact
 * card), designed blocks ([data-repget-block]: map card, graphic, a
 * customer's HTML block) or tables. Headings, code and links are excluded
 * inside each block by collectText.
 */
function linkableBlocks($: cheerio.CheerioAPI): Element[] {
  // Top-level nodes of the closed sections: from their H2 to the next H2.
  const closed = new Set<AnyNode>();
  for (const heading of $.root().children("h2").toArray()) {
    const id = $(heading).attr("id") ?? "";
    const text = $(heading).text().replace(/\s+/g, " ").trim();
    if (!CLOSED_SECTION_IDS.has(id) && !isTldrHeading(text) && !FAQ_HEADING.test(text)) continue;
    closed.add(heading);
    for (let next = $(heading).next(); next.length && !next.is("h2"); next = next.next()) closed.add(next[0]);
  }
  const isContents = (list: Element) => {
    const links = $(list).find("a[href]").toArray();
    return links.length > 0 && links.every((a) => ($(a).attr("href") ?? "").startsWith("#"));
  };
  return $("p, li")
    .toArray()
    .filter((block) => {
      for (let node: AnyNode | null = block; node; node = node.parent) {
        if (closed.has(node)) return false;
        if (node.type !== "tag") continue;
        const element = node as Element;
        if (element.attribs?.["data-repget-block"] !== undefined) return false;
        if (element.name === "table" || element.name === "nav") return false;
        if ((element.name === "ul" || element.name === "ol") && isContents(element)) return false;
      }
      return true;
    });
}

/** The first match of any of `patterns` in a text, earliest position first. */
function firstMatch(text: string, patterns: RegExp[]): RegExpExecArray | null {
  let best: RegExpExecArray | null = null;
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match && (!best || match.index < best.index)) best = match;
  }
  return best;
}

/** Wraps text[start, end) of a text node in a link to `url`. */
function wrapInLink($: cheerio.CheerioAPI, node: Text, start: number, end: number, url: string) {
  $(node).replaceWith(
    escapeHtml(node.data.slice(0, start)) +
      `<a href="${escapeAttr(url)}">${escapeHtml(node.data.slice(start, end))}</a>` +
      escapeHtml(node.data.slice(end)),
  );
}

/** A business name or domain as whole words: "Acme" not in "Acmeville" or "acme.io", "acme.io" not in "mail@acme.io". */
function namePattern(name: string): RegExp {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}.@/])${escaped}(?![\\p{L}\\p{N}]|\\.[\\p{L}\\p{N}])`, "iu");
}

/**
 * Links the FIRST natural mention of the business - its name, else its
 * domain - to its home page: the earliest one in the linkable blocks, so a
 * mention in the TL;DR or the FAQ is skipped, never moved. Returns the words
 * linked, or null when the article never names the business in its body.
 */
function insertBrandLink($: cheerio.CheerioAPI, home: HomeLink, blocks: Element[], usedBlocks: Set<AnyNode>): string | null {
  const names = [...new Set(home.names.map((name) => name.trim().replace(/\s+/g, " ")).filter((name) => [...name].length >= 3))];
  if (names.length === 0) return null;
  const patterns = names.map(namePattern);
  for (const block of blocks) {
    for (const node of collectText(block)) {
      const match = firstMatch(node.data, patterns);
      if (!match) continue;
      wrapInLink($, node, match.index, match.index + match[0].length, home.url);
      usedBlocks.add(block);
      return match[0];
    }
  }
  return null;
}

/**
 * Links the first natural occurrence of one of the target's distinctive
 * words (then its extra anchors, lib/articles/useful-pages.ts), inside a
 * linkable paragraph or list item (linkableBlocks), outside links, code and
 * headings, and at most one new link per paragraph. The words are the
 * customer's own: nothing is rewritten to make room for a link.
 */
function insertLink($: cheerio.CheerioAPI, target: LinkTarget, blocks: Element[], usedBlocks: Set<AnyNode>, tellingOnly: boolean): boolean {
  const ofTitle = anchorPhrases(target.title).filter((phrase) => !tellingOnly || !vagueAnchor(phrase));
  const phrases = [...new Set([...ofTitle, ...(target.anchors ?? []).map((anchor) => anchor.toLowerCase())])];

  for (const phrase of phrases) {
    const pattern = wholeWord(phrase);
    for (const block of blocks) {
      if (usedBlocks.has(block)) continue;
      const textNodes = collectText(block);
      for (const node of textNodes) {
        const match = pattern.exec(node.data);
        if (!match) continue;
        wrapInLink($, node, match.index, match.index + match[0].length, target.url);
        usedBlocks.add(block);
        return true;
      }
    }
  }
  return false;
}

/**
 * Links the words of the body that say most about a page with what the
 * customer sells (link-words.ts speaksOf); the earliest among equals. The
 * paragraph may already have the home page's link, the only one put in before.
 * False when no sentence speaks of it: the article is never bent to fit a link.
 */
function insertPreferredLink(
  $: cheerio.CheerioAPI,
  page: LinkTarget,
  blocks: Element[],
  usedBlocks: Set<AnyNode>,
  options: { names: readonly string[]; language: string | null },
): boolean {
  const words = pageWords(page, options.names);
  let best: { block: Element; node: Text; start: number; end: number; score: number } | null = null;
  for (const block of blocks) {
    for (const node of collectText(block)) {
      const found = speaksOf(node.data, words, options.language);
      if (found && (!best || found.score > best.score)) best = { block, node, ...found };
    }
  }
  if (!best) return false;
  wrapInLink($, best.node, best.start, best.end, page.url);
  usedBlocks.add(best.block);
  return true;
}

/**
 * Anchor text to look for, best first: two consecutive title words that are
 * both distinctive ("wedding photography"), then single distinctive words,
 * longest first. A specific phrase reads as a natural link; a lone word is
 * the fallback.
 */
export function anchorPhrases(title: string): string[] {
  const distinctive = keyWords(title);
  const words = title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const pairs: string[] = [];
  for (let i = 0; i + 1 < words.length; i++) {
    if (distinctive.has(words[i]) && distinctive.has(words[i + 1])) pairs.push(`${words[i]} ${words[i + 1]}`);
  }
  const singles = [...distinctive].sort((a, b) => [...b].length - [...a].length);
  return [...new Set([...pairs, ...singles])];
}

/** Text nodes under a block that a link may be placed in. */
function collectText(block: Element): Text[] {
  const out: Text[] = [];
  const walk = (node: AnyNode) => {
    if (node.type === "text") {
      out.push(node as Text);
      return;
    }
    if (node.type !== "tag") return;
    const element = node as Element;
    if (NO_LINK_INSIDE.has(element.name)) return;
    for (const child of element.children) walk(child);
  };
  for (const child of block.children) walk(child);
  return out;
}

/**
 * Links the first occurrence of `phrase` (whole words, any case) to `url`,
 * inside a paragraph or list item and outside links, code and headings - the
 * same places automatic links may go. For administrator placements
 * (lib/backlinks/managed.ts): the anchor is words already in the article, so
 * nothing is rewritten to make room for a link. `linked` is false when the
 * phrase is not there (or only inside a heading, code or another link).
 */
export function linkPhrase(
  html: string,
  phrase: string,
  url: string,
  siteHosts?: ReadonlySet<string>,
): { html: string; linked: boolean } {
  const $ = cheerio.load(html, null, false);
  const found = findPhrase($, phrase);
  if (!found) return { html, linked: false };
  const { node, start, end } = found;
  $(node).replaceWith(
    escapeHtml(node.data.slice(0, start)) +
      `<a href="${escapeAttr(url)}">${escapeHtml(node.data.slice(start, end))}</a>` +
      escapeHtml(node.data.slice(end)),
  );
  return { html: sanitizeHtml($.html(), { siteHosts }), linked: true };
}

/**
 * Whether linkPhrase would find `phrase` in `html`: the same words, in the
 * same places. The admin review page asks this while the anchor words are
 * typed, so "Place link" is not the first to say they are missing.
 */
export function hasLinkablePhrase(html: string, phrase: string): boolean {
  return findPhrase(cheerio.load(html, null, false), phrase) !== null;
}

/** The first occurrence of `phrase` (whole words, any case) where a link may go - see linkPhrase. */
function findPhrase($: cheerio.CheerioAPI, phrase: string): { node: Text; start: number; end: number } | null {
  const wanted = phrase.trim().replace(/\s+/g, " ");
  if (!wanted) return null;
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
  for (const block of $("p, li").toArray()) {
    if (inAnyBlock($, block)) continue;
    for (const node of collectText(block)) {
      const match = pattern.exec(node.data);
      if (match) return { node, start: match.index, end: match.index + match[0].length };
    }
  }
  return null;
}

/**
 * Whether the article has a link to exactly `url`.
 *
 * Compared on the parsed href, like unlinkUrl: the stored HTML escapes "&" in
 * attributes as "&amp;", so a search of the raw text for href="<url>" misses
 * a link to any URL with a query string.
 */
export function linksTo(html: string, url: string): boolean {
  const $ = cheerio.load(html, null, false);
  return $("a")
    .toArray()
    .some((el) => $(el).attr("href") === url);
}

/** The words of the first link to exactly `url`, whitespace collapsed, or null. */
export function linkTextFor(html: string, url: string): string | null {
  const $ = cheerio.load(html, null, false);
  const el = $("a")
    .toArray()
    .find((a) => $(a).attr("href") === url);
  return el ? $(el).text().replace(/\s+/g, " ").trim() : null;
}

/** Unwraps every link to exactly `url`, keeping its words. */
export function unlinkUrl(html: string, url: string, siteHosts?: ReadonlySet<string>): { html: string; removed: number } {
  const $ = cheerio.load(html, null, false);
  let removed = 0;
  for (const el of $("a").toArray()) {
    if ($(el).attr("href") !== url) continue;
    $(el).replaceWith($(el).contents());
    removed += 1;
  }
  return removed ? { html: sanitizeHtml($.html(), { siteHosts }), removed } : { html, removed };
}
