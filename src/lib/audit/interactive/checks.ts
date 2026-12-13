import type { CrawlerAccess } from "@/lib/audit/ai-crawlers";
import type { Severity } from "@/lib/audit/rules";
import type { PageSnapshot } from "@/lib/websites/crawl";

import { SPEED_GOOD, SPEED_POOR, type SpeedResult } from "./speed-source";

/**
 * The interactive audit's extra checks (Dec 12 ticket): the ones the classic
 * rules (lib/audit/rules.ts) do not make, built only from data the crawl
 * already has - the pages, robots.txt, one /llms.txt request and the speed
 * adapter. No paid API, no estimate: each is a yes/no fact about the site.
 *
 * Each returns English `detail` (for logs and the English page) and `params`
 * the other languages fill their own templates with (lib/i18n/dec12-s7.ts).
 */

export type ExtraIssue = {
  type: string;
  severity: Severity;
  scope: "page" | "site";
  url: string | null;
  detail: string;
  params?: Record<string, string | number>;
};

export type ExtraInputs = {
  pages: PageSnapshot[];
  robotsTxt: string | null;
  llmsTxt: boolean;
  crawlers: CrawlerAccess[];
  speed: SpeedResult;
};

/** Headings that start like a question, in the six languages the site speaks. */
const QUESTION_START =
  /^(how|what|why|when|where|which|who|cómo|qué|por qué|cuándo|dónde|cuál|cuánto|cuánta|cuántos|cuántas|comment|combien|pourquoi|quand|quel|quelle|quels|quelles|perché|quando|dove|quale|quanto|quanta|quanti|quante|wie|wieviel|warum|wann|welche|welcher|welches|de ce|când|unde|cât|câte|câți|cum)(?=[\s,:]|$)/i;

export function isQuestionHeading(heading: string): boolean {
  const text = heading.trim();
  if (text.length < 6) return false;
  return /[?？]\s*$/.test(text) || QUESTION_START.test(text);
}

/** The schema.org types that make a page a local business, as opposed to an organisation. */
export function isLocalBusinessType(type: string): boolean {
  if (/^(organization|corporation|ngo|person|website|webpage|service|offer|product)$/i.test(type)) return false;
  // LocalBusiness has hundreds of subtypes; these stems cover the common ones (Bakery, HairSalon, AutoRepair, ...).
  return /business$|store$|shop$|restaurant|dentist|physician|clinic|hotel|motel|hostel|cafe|bakery|^barorpub$|salon|^dayspa$|^gym$|healthclub|plumber|electrician|locksmith|roofing|contractor|agency$|attorney|notary|accounting|insuranceagency|realestate|repair|dealer|veterinary|pharmacy|optician|childcare|florist|service$/i.test(type);
}

/** Two phone numbers are the same when their last nine digits match (country and trunk prefixes vary). */
export function samePhone(a: string, b: string): boolean {
  const tail = (value: string) => value.replace(/\D/g, "").slice(-9);
  return tail(a).length >= 6 && tail(a) === tail(b);
}

/** Technical checks the classic rules do not make. */
function technicalChecks({ pages, robotsTxt }: ExtraInputs): ExtraIssue[] {
  const issues: ExtraIssue[] = [];
  const home = pages[0];
  if (home && home.finalUrl.startsWith("http:")) {
    issues.push({ type: "no_https", severity: "warning", scope: "site", url: home.finalUrl, detail: "The site opens without HTTPS, so browsers mark it as not secure." });
  }
  if (robotsTxt === null) {
    issues.push({ type: "no_robots_txt", severity: "info", scope: "site", url: null, detail: "No robots.txt file was found." });
  } else if (!/^\s*sitemap\s*:/im.test(robotsTxt)) {
    issues.push({ type: "no_sitemap_declared", severity: "info", scope: "site", url: null, detail: "robots.txt does not point search engines to a sitemap." });
  }
  for (const page of pages) {
    if (page.auditSignals && !page.auditSignals.viewport && page.statusCode < 400) {
      issues.push({ type: "no_viewport", severity: "warning", scope: "page", url: page.finalUrl, detail: "No mobile viewport tag, so phones show the desktop layout shrunk down." });
    }
  }
  return issues;
}

/** AI search readiness: can AI assistants read, understand and quote the site. */
function aiChecks({ pages, llmsTxt, crawlers }: ExtraInputs): ExtraIssue[] {
  const issues: ExtraIssue[] = [];
  const blocked = crawlers.filter((crawler) => !crawler.allowed);
  if (blocked.length > 0) {
    issues.push({
      type: "ai_crawlers_blocked",
      severity: "critical",
      scope: "site",
      url: null,
      detail: `robots.txt blocks ${blocked.length} AI crawler(s): ${blocked.map((c) => c.owner).join(", ")}.`,
      params: { count: blocked.length, names: blocked.map((c) => c.owner).join(", ") },
    });
  }

  const read = pages.filter((page) => page.auditSignals);
  const types = new Set(read.flatMap((page) => page.auditSignals?.schemaTypes ?? []));
  if (read.length > 0 && types.size === 0) {
    issues.push({ type: "no_structured_data", severity: "warning", scope: "site", url: null, detail: "No structured data (schema.org) on any page checked." });
  }

  if (!llmsTxt) {
    issues.push({ type: "no_llms_txt", severity: "info", scope: "site", url: null, detail: "No llms.txt file guiding AI assistants to the site's key pages." });
  }

  const headings = pages.flatMap((page) => page.headings ?? []);
  const questions = headings.filter(isQuestionHeading).length;
  if (pages.length > 0 && questions === 0) {
    issues.push({
      type: "few_answer_headings",
      severity: "info",
      scope: "site",
      url: null,
      detail: `None of the ${headings.length} headings checked is phrased as a question people ask.`,
      params: { headings: headings.length },
    });
  }

  if (read.length > 0) {
    const entity = read.map((page) => page.auditSignals?.entityName).find((name) => Boolean(name)) ?? null;
    const siteName = pages[0]?.ogSiteName ?? null;
    if (!entity && !siteName) {
      issues.push({ type: "entity_unclear", severity: "warning", scope: "site", url: null, detail: "The site never states its business name in a machine-readable way." });
    } else if (entity && Math.max(...read.map((page) => page.auditSignals?.sameAsCount ?? 0)) === 0) {
      issues.push({ type: "entity_no_sameas", severity: "info", scope: "site", url: null, detail: "The business is declared, but not linked to its profiles elsewhere (sameAs).", params: { name: entity } });
    }
  }
  return issues;
}

/**
 * Local: name, address and phone (NAP), LocalBusiness markup, a map link.
 *
 * Not every business is local, so a site showing NO local signal at all gets
 * the missing ones as suggestions (info), and only a site that does present
 * itself locally is warned about the gaps.
 */
function localChecks({ pages }: ExtraInputs): ExtraIssue[] {
  const read = pages.filter((page) => page.auditSignals);
  if (read.length === 0) return [];
  const signals = read.map((page) => page.auditSignals!);
  const tel = [...new Set(signals.flatMap((s) => s.telLinks))];
  const schemaPhone = signals.map((s) => s.schemaPhone).find((value) => Boolean(value)) ?? null;
  const phone = tel.length > 0 || Boolean(schemaPhone);
  const address = signals.some((s) => s.schemaAddress || s.addressElement);
  const maps = signals.some((s) => s.mapsLink);
  const localSchema = signals.some((s) => s.schemaTypes.some(isLocalBusinessType));
  const looksLocal = phone || address || maps || localSchema;

  const issues: ExtraIssue[] = [];
  if (!localSchema) {
    issues.push({
      type: "local_no_business_schema",
      severity: looksLocal ? "warning" : "info",
      scope: "site",
      url: null,
      detail: "No LocalBusiness structured data, so search engines cannot confirm your name, address and hours.",
    });
  }
  if (!phone) issues.push({ type: "local_no_phone", severity: "info", scope: "site", url: null, detail: "No clickable phone number (tel: link) on the pages checked." });
  if (!address) issues.push({ type: "local_no_address", severity: "info", scope: "site", url: null, detail: "No postal address marked up on the pages checked." });
  if (!maps) issues.push({ type: "local_no_maps_link", severity: "info", scope: "site", url: null, detail: "No link to the business's Google Maps / Google Business profile." });
  if (schemaPhone && tel.length > 0 && !tel.some((number) => samePhone(number, schemaPhone))) {
    issues.push({
      type: "local_nap_mismatch",
      severity: "warning",
      scope: "site",
      url: null,
      detail: "The phone number in the structured data differs from the one visitors can tap.",
    });
  }
  return issues;
}

/** Lab measurements against Google's thresholds, when a speed test ran. */
function speedChecks({ speed, pages }: ExtraInputs): ExtraIssue[] {
  if (!speed.available) return [];
  const url = pages[0]?.finalUrl ?? null;
  const issues: ExtraIssue[] = [];
  const grade = (value: number, good: number, poor: number): Severity | null => (value > poor ? "critical" : value > good ? "warning" : null);
  if (speed.lcpMs !== null) {
    const severity = grade(speed.lcpMs, SPEED_GOOD.lcpMs, SPEED_POOR.lcpMs);
    const seconds = (speed.lcpMs / 1000).toFixed(1);
    if (severity) issues.push({ type: "slow_lcp", severity, scope: "site", url, detail: `The main content takes ${seconds} s to appear on a phone.`, params: { seconds } });
  }
  if (speed.cls !== null) {
    const severity = grade(speed.cls, SPEED_GOOD.cls, SPEED_POOR.cls);
    const cls = speed.cls.toFixed(2);
    if (severity) issues.push({ type: "layout_shift", severity, scope: "site", url, detail: `The layout jumps while loading (shift ${cls}).`, params: { cls } });
  }
  const blocking = speed.inpMs ?? speed.tbtMs;
  if (blocking !== null) {
    const severity = speed.inpMs !== null ? grade(blocking, SPEED_GOOD.inpMs, SPEED_POOR.inpMs) : grade(blocking, SPEED_GOOD.tbtMs, SPEED_POOR.tbtMs);
    if (severity) issues.push({ type: "blocking_time", severity, scope: "site", url, detail: `The page is unresponsive for ${Math.round(blocking)} ms while loading.`, params: { ms: Math.round(blocking) } });
  }
  return issues;
}


/** Every extra check, in category order. */
export function extraChecks(inputs: ExtraInputs): ExtraIssue[] {
  return [...technicalChecks(inputs), ...aiChecks(inputs), ...localChecks(inputs), ...speedChecks(inputs)];
}
