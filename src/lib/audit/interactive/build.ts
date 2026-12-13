import { detectPlatform, parseCrawlerAccess } from "@/lib/audit/ai-crawlers";
import { auditPage, auditSite, scoreAudit } from "@/lib/audit/rules";
import type { PageSnapshot } from "@/lib/websites/crawl";

import { groupFindings, overallScore, scoreCategories } from "./categories";
import { extraChecks } from "./checks";
import type { SpeedResult } from "./speed-source";
import type { InteractiveReport } from "./types";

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
  now?: Date;
}): InteractiveReport {
  const { pages } = input;
  const home = pages[0];
  const crawlers = parseCrawlerAccess(input.robotsTxt);
  const classic = [...pages.flatMap(auditPage), ...auditSite(pages)];
  const extras = extraChecks({ pages, robotsTxt: input.robotsTxt, llmsTxt: input.llmsTxt, crawlers, speed: input.speed });
  const findings = groupFindings(classic, extras);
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
  };
}
