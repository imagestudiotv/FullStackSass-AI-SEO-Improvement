import "server-only";

import { crawlSite } from "@/lib/audit/crawler";
import { PUBLIC_AUDIT_MAX_PAGES } from "@/lib/audit/limits";
import { fetchRobotsTxt } from "@/lib/audit/robots";
import { guardPublicTool } from "@/lib/tools/public-guard";
import { InvalidUrlError, normalizeWebsiteUrl } from "@/lib/websites/url";

import { buildReport } from "./build";
import { hasLlmsTxt } from "./llms";
import { newReportId, recentReportId, saveReport } from "./report-store";
import { measureSpeedWithin } from "./speed-source";
import { SCAN_STEPS, type ScanEvent, type ScanStep } from "./types";

/**
 * The interactive audit's scan (Dec 12 ticket), reporting each step as it
 * really happens through `emit` - the live scan screen draws exactly these
 * events (app/api/audit/interactive/route.ts streams them).
 *
 * Same protections as the classic free audit (lib/audit/public-audit.ts):
 * the same five-page crawl, the same per-visitor, per-site and global limits
 * and in-flight de-duplication (guardPublicTool, tool "audit" - the two
 * share one budget), and a 24-hour reuse per domain, so a repeat check costs
 * nothing and returns the same share link.
 */

type Outcome = { reportId: string } | { error: "unreachable" | "failed" };

export async function runInteractiveAudit(input: string, visitor: string, emit: (event: ScanEvent) => void): Promise<void> {
  let normalized: { url: string; domain: string };
  try {
    normalized = normalizeWebsiteUrl(input);
  } catch (error) {
    emit({ type: "error", kind: "invalid_url", message: error instanceof InvalidUrlError ? error.message : "Enter a valid website address" });
    return;
  }

  const reuse = async (): Promise<Outcome | null> => {
    const id = await recentReportId(normalized.domain).catch(() => null);
    return id ? { reportId: id } : null;
  };

  const finish = (outcome: Outcome, cached: boolean) => {
    if ("error" in outcome) {
      emit({ type: "error", kind: outcome.error, message: outcome.error });
      return;
    }
    if (cached) {
      // Nothing ran: every step is already done, and the screen says why it was instant.
      emit({ type: "cached" });
      for (const step of SCAN_STEPS) emit({ type: "step", step, status: "done" });
    }
    emit({ type: "done", reportId: outcome.reportId });
  };

  const early = await reuse();
  if (early) return finish(early, true);

  let ran = false;
  const guarded = await guardPublicTool<Outcome>({
    tool: "audit",
    site: normalized.domain,
    visitor,
    // Waited behind another check of the same site: use its report.
    beforeRun: reuse,
    run: () => {
      ran = true;
      return scan(normalized, emit);
    },
  });
  if (!guarded.ok) {
    /*
      Someone else (another tab, a reload) is checking this site right now:
      wait for their report instead of refusing - it is the same crawl.
    */
    if (guarded.refusal.kind === "in_progress") {
      const waited = await waitForReport(reuse);
      if (waited) return finish(waited, true);
    }
    emit({ type: "error", kind: guarded.refusal.kind === "unavailable" ? "disabled" : "rate_limited", message: guarded.refusal.message });
    return;
  }
  finish(guarded.value, !ran);
}

/** Polls for another request's report, up to about the crawl's own lease. */
async function waitForReport(reuse: () => Promise<Outcome | null>, tries = 45, gapMs = 2000): Promise<Outcome | null> {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, gapMs));
    const found = await reuse();
    if (found) return found;
  }
  return null;
}

/** The scan itself, only ever run through guardPublicTool. */
async function scan(normalized: { url: string; domain: string }, emit: (event: ScanEvent) => void): Promise<Outcome> {
  const step = (name: ScanStep, status: "running" | "done") => emit({ type: "step", step: name, status });

  /*
    The speed test starts now, alongside the crawl, and is awaited at its own
    step: a lab test can take far longer than reading five pages
    (speed-source.ts SPEED_WAIT_MS caps the wait).
  */
  const speedTest = measureSpeedWithin(normalized.url);
  step("homepage", "running");
  let crawl;
  let first = true;
  try {
    crawl = await crawlSite(normalized.url, PUBLIC_AUDIT_MAX_PAGES, async (crawled, found) => {
      if (first) {
        first = false;
        step("homepage", "done");
        step("pages", "running");
      }
      emit({ type: "pages", crawled, found, max: PUBLIC_AUDIT_MAX_PAGES });
    });
  } catch {
    return { error: "unreachable" };
  }
  if (crawl.pages.length === 0) return { error: "unreachable" };
  if (first) step("homepage", "done");
  step("pages", "done");

  const home = crawl.pages[0];
  try {
    // robots.txt belongs to the technical step (crawl rules, the sitemap line) and is reused for AI crawlers.
    step("technical", "running");
    const robotsTxt = await fetchRobotsTxt(home.finalUrl);
    step("technical", "done");
    // Content and on-page are read from the crawl itself: no further request.
    step("content", "running");
    step("content", "done");
    step("onpage", "running");
    step("onpage", "done");

    step("speed", "running");
    // Started with the crawl (above): PageSpeed can take up to 90 s, so it runs alongside rather than after.
    const speed = await speedTest;
    step("speed", "done");

    step("ai", "running");
    const llmsTxt = await hasLlmsTxt(home.finalUrl);
    step("ai", "done");

    step("local", "running");
    step("local", "done");

    step("report", "running");
    const report = buildReport({ id: newReportId(), domain: normalized.domain, pages: crawl.pages, robotsTxt, llmsTxt, speed });
    await saveReport(report);
    step("report", "done");
    return { reportId: report.id };
  } catch (error) {
    console.error("[audit] interactive scan failed after the crawl", error);
    return { error: "failed" };
  }
}
