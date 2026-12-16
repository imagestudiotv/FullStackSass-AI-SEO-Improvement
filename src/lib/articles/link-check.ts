import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import { BLOCK_IDS, withExcludedSellers } from "@/lib/articles/article-blocks";
import type { AssessmentBasis, AssessmentCheck } from "@/lib/articles/guard-types";
import { DESIGNED_BLOCK_SELECTOR, HTML_BLOCK_ATTRIBUTE, HTML_BLOCK_SELECTOR } from "@/lib/articles/html-block";
import { readHref, type SiteScope } from "@/lib/articles/link-guard";
import { repGetAppLink } from "@/lib/articles/link-rel";
import type { ResearchBrief } from "@/lib/articles/research-types";
import { hostKey, hostRole } from "@/lib/articles/source-policy";
import { comparableLinkUrl } from "@/lib/backlinks/follow";
import { siteUrl } from "@/lib/site-url";

/**
 * Every link of the finished article, judged by what it is for. Pure: no
 * network, no database, so an edited text is checked again for free.
 *
 * A link is one of these, and each kind may go only where it belongs:
 *
 *  - the website's own page (another address of the business included);
 *  - a "#section" of this article, which must exist;
 *  - a contact link (mailto:, tel:, directions): in RepGet's own cards and
 *    banners, or naming an address or number the business itself states;
 *  - the button of a banner, which goes where the settings say;
 *  - a picture opened in full;
 *  - a source, only inside the Sources list and only a page research read;
 *  - a partner link or one of the business's social profiles
 *    (basis.links.allowedUrls);
 *  - RepGet's home page (the credit line).
 *
 * Anything else is another website's page the article has no reason to send
 * the reader to: "outside_link". A competitor's address is refused whatever
 * kind it looks like, with one exception: a recorded partner link. That one
 * was agreed, so it is never taken out here; a person is told about the
 * conflict ("partner_conflict") and decides.
 *
 * Existing pages are verified when links are added (link-verify.ts) and at
 * publication (internal-links.ts); this says nothing about them.
 */

type Code =
  | "admin_link"
  | "broken_section_link"
  | "competitor_link"
  | "outside_link"
  | "bad_scheme"
  | "placeholder_link"
  | "repeated_link"
  | "partner_conflict";

/** More links than this to one own page read as stuffing. */
const MAX_SAME_PAGE = 3;
/** A text full of bad links is refused by the first few. */
const MAX_RESULTS = 40;

const PICTURE_FILE = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;
/** The editing side of the customer's own website: a draft's preview or the WordPress admin. */
const OWN_ADMIN = /\/wp-admin(?:\/|$)|\/wp-login\.php$/i;

/** An address for comparing exactly: entities decoded, no "#...", host without www., no slash at the end. The query counts. */
function exactUrl(url: string): string {
  try {
    const parsed = new URL(url.trim().replace(/&amp;/gi, "&"));
    return `${comparableLinkUrl(parsed.toString())}${parsed.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

function isMapsUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return (/^google\.[a-z.]{2,6}$/.test(host) && /^\/maps(?:\/|$)/.test(url.pathname)) || /^maps\.google\.[a-z.]{2,6}$/.test(host) || host === "maps.app.goo.gl";
}

/** A mailto: or tel: the business itself states somewhere in its facts, or an email at its own domain. */
function statedContact(href: string, statements: string, digits: string, ownHosts: ReadonlySet<string>): boolean {
  const value = href.replace(/^(?:mailto|tel):/i, "").split("?")[0] ?? "";
  if (/^mailto:/i.test(href)) {
    let email = value.trim().toLowerCase();
    try {
      email = decodeURIComponent(email);
    } catch {
      // Kept as written.
    }
    const host = email.split("@")[1];
    return Boolean(host) && (ownHosts.has(host) || statements.includes(email));
  }
  // The last eight digits: "+40 21 ..." and "021 ..." are one number.
  const number = value.replace(/\D/g, "").slice(-8);
  return number.length >= 6 && digits.includes(number);
}

export function articleLinkChecks(html: string, basis: AssessmentBasis, research: ResearchBrief | null): AssessmentCheck[] {
  const $ = cheerio.load(html, null, false);
  const { seller } = basis;
  const ownHosts = new Set(seller.ownHosts.map((host) => host.toLowerCase()));
  const scope: SiteScope = { origin: `https://${seller.ownHosts[0] ?? "relative.invalid"}`, hosts: ownHosts };
  const ids = new Set($("[id]").toArray().map((el) => $(el).attr("id")));
  const allowed = new Set(basis.links.allowedUrls.map((url) => comparableLinkUrl(url.trim().replace(/&amp;/gi, "&"))));
  const sourceUrls = new Set(basis.links.sources ? (research?.sources ?? []).map((source) => exactUrl(source.url)) : []);
  const pictures = new Set($("img[src]").toArray().map((image) => exactUrl($(image).attr("src") ?? "")));
  const statements = basis.ownStatements.join("\n").toLowerCase();
  const digits = statements.replace(/[^\d\n]/g, "");
  const rivals = withExcludedSellers(seller, basis.excludedSellers);

  const checks: AssessmentCheck[] = [];
  const seen = new Set<string>();
  const add = (el: Element, code: Code, status: "block" | "warning", detail: string) => {
    const words = ($(el).text().replace(/\s+/g, " ").trim() || ($(el).find("img").attr("alt") ?? "")).slice(0, 200);
    const key = `${code}|${$(el).attr("href")}|${words}`;
    if (seen.has(key) || checks.length >= MAX_RESULTS) return;
    seen.add(key);
    const marker = $(el).closest(`[${HTML_BLOCK_ATTRIBUTE}]`).attr(HTML_BLOCK_ATTRIBUTE) ?? "";
    checks.push({ component: "links", status, code, field: marker.startsWith("banner-") ? "banner" : "body", detail, excerpt: words || null });
  };

  const samePage = new Map<string, { count: number; last: Element }>();

  for (const el of $("a[href]").toArray()) {
    const raw = $(el).attr("href") ?? "";
    // As a browser reads it: spaces around it and line breaks inside it do not count.
    const written = raw.replace(/[\t\n\r]/g, "").trim();

    if (repGetAppLink(written)) {
      add(el, "admin_link", "block", "Links to a page of RepGet's own app, which readers cannot open.");
      continue;
    }
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(written)?.[1]?.toLowerCase();
    if (scheme && !["http", "https", "mailto", "tel"].includes(scheme)) {
      add(el, "bad_scheme", "block", `Uses an address type an article may not carry ("${scheme.slice(0, 20)}:").`);
      continue;
    }

    // A recorded partner link or social profile: agreed, so never refused here.
    if (/^(?:https?:)?\/\//i.test(written) && allowed.has(comparableLinkUrl(written.startsWith("//") ? `https:${written}` : written))) {
      if (hostRole(written, rivals) === "competitor") add(el, "partner_conflict", "warning", "A partner link goes to a website listed as a competitor. It was kept: check the partnership.");
      continue;
    }

    const own = $(el).closest(DESIGNED_BLOCK_SELECTOR);
    const block = own.attr(HTML_BLOCK_ATTRIBUTE) ?? null;
    const inCustomBlock = $(el).closest(HTML_BLOCK_SELECTOR).length > 0;

    // Brackets mark an unfilled placeholder ("[URL]"), but not after the "?" of a real address (a map's search, a filter).
    const query = /^https?:/i.test(written) ? written.indexOf("?") : -1;
    const href = readHref(query < 0 ? written : written.slice(0, query) + written.slice(query).replace(/[[\]{}<>]|%5B|%5D|%7B|%7D/gi, "_"), scope);
    if (href.kind === "placeholder") {
      add(el, "placeholder_link", "block", "A link without a real address.");
      continue;
    }
    if (href.kind === "invalid") {
      add(el, "bad_scheme", "block", "A link whose address cannot be read.");
      continue;
    }
    if (href.kind === "fragment") {
      if (!ids.has(href.id)) add(el, "broken_section_link", "block", "A link to a section this article does not have.");
      continue;
    }
    if (href.kind === "special") {
      if (block === null && !inCustomBlock && !statedContact(written, statements, digits, ownHosts)) {
        add(el, "outside_link", "block", "A telephone or email link the business has not given as its own.");
      }
      continue;
    }
    if (href.kind === "internal") {
      const url = new URL(href.key);
      if (OWN_ADMIN.test(url.pathname) || url.searchParams.get("preview") === "true") {
        add(el, "admin_link", "block", "Links to the website's own admin or to a draft preview, which readers cannot open.");
      } else if (block === null && !inCustomBlock) {
        const key = exactUrl(href.key);
        samePage.set(key, { count: (samePage.get(key)?.count ?? 0) + 1, last: el });
      }
      continue;
    }

    const url = new URL(written, "https://relative.invalid");
    const host = hostKey(written) ?? url.hostname;
    const role = hostRole(written, rivals);
    if (role === "own") continue;
    if (role === "competitor") {
      add(el, "competitor_link", "block", `Links to a competitor's website (${host}).`);
      continue;
    }
    if (hostKey(siteUrl()) === host && url.pathname === "/") continue;
    if ($(el).closest("ul, ol").prevAll("h2").first().attr("id") === BLOCK_IDS.sources) {
      if (!sourceUrls.has(exactUrl(written))) add(el, "outside_link", "block", `The Sources list links to a page the research did not read (${host}).`);
      continue;
    }
    if (block !== null && (block.startsWith("banner-") || isMapsUrl(url))) continue;
    if (PICTURE_FILE.test(url.pathname) && pictures.has(exactUrl(written))) continue;
    // The customer's own pasted design (a booking button): a person decides, the article is not refused for it.
    if (inCustomBlock) add(el, "outside_link", "warning", `The article's HTML block links to another website (${host}).`);
    else add(el, "outside_link", "block", `Links to another website (${host}) that is no partner, profile or listed source.`);
  }

  for (const { count, last } of samePage.values()) {
    if (count > MAX_SAME_PAGE) add(last, "repeated_link", "warning", `Links ${count} times to the same page of the website.`);
  }

  return checks.length > 0
    ? checks
    : [{ component: "links", status: "pass", code: "links_ok", field: null, detail: "Every link goes somewhere this article may send a reader.", excerpt: null }];
}
