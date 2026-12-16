import { detectPlatform, parseCrawlerAccess } from "@/lib/audit/ai-crawlers";
import { auditPage, auditSite, scoreAudit } from "@/lib/audit/rules";
import type { Issue } from "@/lib/audit/rules";
import type { PageSnapshot } from "@/lib/websites/crawl";

import { groupFindings, overallScore, scoreCategories } from "./categories";
import { extraChecks } from "./checks";
import type { SpeedResult } from "./speed-source";
import type { HomePreview, InteractiveReport } from "./types";

/**
 * Addresses the site links to that answered "not found" or a server error.
 * The crawler keeps them apart from the pages it read (crawler.ts failures);
 * only a clear answer counts. A refusal (403), a timeout or a page that is not
 * HTML says more about our visit than about the page, so it is left out.
 */
const DEAD_LINK = /^http_error: The site returned (404|410|5\d\d)$/;

export function deadPages(failures: { url: string; reason: string }[]): Issue[] {
  return failures.flatMap(({ url, reason }) => {
    const status = DEAD_LINK.exec(reason)?.[1];
    return status ? [{ type: "broken_page", severity: "critical" as const, url, detail: `The page returned HTTP ${status}.` }] : [];
  });
}

/** An http(s) address resolved against the page, or null. */
function assetUrl(value: string | null | undefined, base: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** The homepage as Google and a shared link show it. Null when the sharing tags were not read. */
export function homePreview(home: PageSnapshot | undefined): HomePreview | null {
  const share = home?.auditSignals?.share;
  if (!home || !share) return null;
  return {
    url: home.finalUrl,
    title: home.title?.slice(0, 300) ?? null,
    description: home.metaDescription?.slice(0, 500) ?? null,
    faviconUrl: home.faviconUrl,
    og: { title: share.ogTitle, description: share.ogDescription, image: assetUrl(share.ogImage, home.finalUrl) },
    x: { card: share.twitterCard, title: share.twitterTitle, description: share.twitterDescription, image: assetUrl(share.twitterImage, home.finalUrl) },
  };
}

/**
 * Builds the stored report from what the scan read. Pure - the crawl,
 * robots.txt, llms.txt and the speed test are passed in - so a report is
 * tested end to end without a network (build.test.ts).
 */
export function buildReport(input: {
  id: string;
  domain: string;
  pages: PageSnapshot[];
  robotsTxt: string | null;
  llmsTxt: boolean;
  speed: SpeedResult;
  /** The same test on a computer, when it was ready in time. */
  speedDesktop?: SpeedResult | null;
  /** What the crawler could not read (crawler.ts). */
  failures?: { url: string; reason: string }[];
  now?: Date;
}): InteractiveReport {
  const { pages } = input;
  const home = pages[0];
  const crawlers = parseCrawlerAccess(input.robotsTxt);
  const classic = [...pages.flatMap(auditPage), ...auditSite(pages), ...deadPages(input.failures ?? [])];
  const extras = extraChecks({ pages, robotsTxt: input.robotsTxt, llmsTxt: input.llmsTxt, crawlers, speed: input.speed });
  const missingAlt = pages.reduce((sum, page) => sum + page.images.filter((image) => image.alt === null).length, 0);
  const findings = groupFindings(classic, extras).map((finding) => (finding.type === "images_missing_alt" ? { ...finding, total: missingAlt } : finding));
  const preview = homePreview(home);
  const categories = scoreCategories(findings, pages.length, input.speed);

  return {
    version: 1,
    id: input.id,
    domain: input.domain,
    createdAt: (input.now ?? new Date()).toISOString(),
    pagesChecked: pages.length,
    siteName: home?.ogSiteName ?? home?.title ?? null,
    language: home?.lang ?? null,
    platform: home
      ? detectPlatform(
          [...(home.platformSignals ?? []), ...(home.images ?? []).map((image) => image.src), ...(home.internalUrls ?? [])],
          home.generator ?? null,
        )
      : null,
    previewImage: home?.ogImageUrl ?? null,
    notAssessed: scoreAudit(classic, pages.length).notAssessed,
    overall: overallScore(categories),
    categories,
    findings,
    crawlers,
    llmsTxt: input.llmsTxt,
    speed: input.speed,
    schemaTypes: [...new Set(pages.flatMap((page) => page.auditSignals?.schemaTypes ?? []))].slice(0, 20),
    ...(preview ? { home: preview } : {}),
    ...(input.speedDesktop?.available ? { speedDesktop: input.speedDesktop } : {}),
  };
}
