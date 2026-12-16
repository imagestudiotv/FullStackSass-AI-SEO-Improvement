import "server-only";

import { createHash } from "node:crypto";

import { crawlSite } from "@/lib/audit/crawler";
import { PUBLIC_AUDIT_MAX_PAGES } from "@/lib/audit/limits";
import { fetchRobotsTxt } from "@/lib/audit/robots";
import { acquireLease, consumeReservation, releaseLease, reserveAll, type Lease, type QuotaRule } from "@/lib/billing/spend-quota";
import { guardPublicTool, type GuardOutcome, type PublicToolRefusal } from "@/lib/tools/public-guard";
import { InvalidUrlError, normalizeWebsiteUrl } from "@/lib/websites/url";

import { buildReport } from "./build";
import { hasLlmsTxt } from "./llms";
import { loadReport, markScanFailed, newReportId, recentReportId, recentScanFailure, saveReport } from "./report-store";
import { measureDesktopSpeed, measureSpeedWithin, readyOrNot, SPEED_WAIT_MS } from "./speed-source";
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
 *
 * WAITING BEHIND ANOTHER CHECK. guardPublicTool refuses "in progress" while
 * another request holds the site's lease - before any quota is counted. So a
 * request that waits for that check's report is admitted on its own quota
 * first (WAIT_RULES: per visitor and overall), and only WAITERS_PER_SITE may
 * wait on one site at once. It stops as soon as the visitor leaves (the
 * request's signal), the awaited scan fails (a short-lived marker), or the
 * site's lease comes free - then it tries to run the check itself, which a
 * lease held by the classic audit (whose results live elsewhere) needs.
 */

type Outcome = { reportId: string } | { error: "unreachable" | "failed" };

/** Waiting costs nothing to fetch, but each waiter polls the database: counted separately from the checks. */
export const WAIT_RULES = (visitor: string): QuotaRule[] => [
  { key: `interactive-audit:wait:visitor:${visitor}`, limit: 10, window: { seconds: 3600 } },
  { key: "interactive-audit:wait:global", limit: 300, window: { seconds: 3600 } },
];

/** Requests that may wait on one site's check at the same time. */
export const WAITERS_PER_SITE = 3;
/** Polls (WAIT_GAP_MS apart) before giving up: about the crawl's own lease. */
const WAIT_TRIES = 45;
const WAIT_GAP_MS = 2000;
/** Every this many polls, try to take the site's lease ourselves. */
const RETRY_EVERY = 5;

const WAIT_BUSY: PublicToolRefusal = {
  kind: "busy",
  message: "We are already checking that website. Refresh the page in a moment for the result.",
  retryAfterSeconds: 15,
};

const digest = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/** Resolves after `ms`, or at once when the signal aborts. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

export async function runInteractiveAudit(
  input: string,
  visitor: string,
  emit: (event: ScanEvent) => void,
  /** The request's signal: a visitor who left stops any waiting (a scan already running still finishes and is stored). */
  signal?: AbortSignal,
): Promise<void> {
  let normalized: { url: string; domain: string };
  try {
    normalized = normalizeWebsiteUrl(input);
  } catch (error) {
    emit({ type: "error", kind: "invalid_url", message: error instanceof InvalidUrlError ? error.message : "Enter a valid website address" });
    return;
  }
  const { domain } = normalized;

  const reuse = async (): Promise<Outcome | null> => {
    const id = await recentReportId(domain).catch(() => null);
    return id ? { reportId: id } : null;
  };

  const finish = async (outcome: Outcome, cached: boolean) => {
    if ("error" in outcome) {
      emit({ type: "error", kind: outcome.error, message: outcome.error });
      return;
    }
    if (cached) {
      // Nothing ran: every step is already done, and the screen says why it was instant.
      emit({ type: "cached" });
      // The pages that check really read, so the step agrees with the report ("1 page read", not "0 of 5").
      const pages = await loadReport(outcome.reportId).then((report) => report?.pagesChecked ?? null, () => null);
      if (pages !== null) emit({ type: "pages", crawled: pages, found: pages, max: PUBLIC_AUDIT_MAX_PAGES });
      for (const step of SCAN_STEPS) emit({ type: "step", step, status: "done" });
    }
    emit({ type: "done", reportId: outcome.reportId });
  };

  const refuse = (refusal: PublicToolRefusal) =>
    emit({ type: "error", kind: refusal.kind === "unavailable" ? "disabled" : "rate_limited", message: refusal.message });

  const early = await reuse();
  if (early) return finish(early, true);
  if (signal?.aborted) return;

  let ran = false;
  const attempt = (): Promise<GuardOutcome<Outcome>> =>
    guardPublicTool<Outcome>({
      tool: "audit",
      site: domain,
      visitor,
      // Waited behind another check of the same site: use its report.
      beforeRun: reuse,
      run: async () => {
        ran = true;
        const outcome = await scan(normalized, emit);
        // Tells anyone waiting on this scan to stop now rather than at their timeout.
        if ("error" in outcome) await markScanFailed(domain, outcome.error).catch(() => {});
        return outcome;
      },
    });

  const guarded = await attempt();
  if (guarded.ok) return finish(guarded.value, !ran);
  if (guarded.refusal.kind !== "in_progress") return refuse(guarded.refusal);

  // Someone else (another tab, a reload, the classic audit) is checking this site right now.
  const waited = await waitBehind({ domain, visitor, reuse, attempt, signal });
  if ("aborted" in waited) return;
  if ("refusal" in waited) return refuse(waited.refusal);
  await finish(waited.outcome, !ran);
}

type WaitResult = { outcome: Outcome } | { refusal: PublicToolRefusal } | { aborted: true };

/** Waits for another request's check of the same site; see the module comment for the limits. */
async function waitBehind({
  domain,
  visitor,
  reuse,
  attempt,
  signal,
}: {
  domain: string;
  visitor: string;
  reuse: () => Promise<Outcome | null>;
  attempt: () => Promise<GuardOutcome<Outcome>>;
  signal?: AbortSignal;
}): Promise<WaitResult> {
  const since = new Date();

  // Admitted on its own quota, before any polling.
  try {
    const reserved = await reserveAll(WAIT_RULES(visitor), { operation: "public.audit.wait", metadata: { visitor } });
    if (!reserved.ok) {
      return {
        refusal: {
          kind: "rate_limited",
          message: reserved.rule.key.endsWith(":global")
            ? "We are checking a lot of websites right now. Please try again in a few minutes."
            : "You have run this check several times in the last hour. Please try again later.",
          retryAfterSeconds: 3600,
        },
      };
    }
    for (const reservation of reserved.reservations) await consumeReservation(reservation.id, "paid");
  } catch {
    return { refusal: { kind: "unavailable", message: "This free check is temporarily unavailable. Please try again in a few minutes.", retryAfterSeconds: 300 } };
  }

  // Only a few waiters per site.
  let lease: Lease | null = null;
  try {
    for (let slot = 0; slot < WAITERS_PER_SITE && !lease; slot += 1) {
      lease = await acquireLease(`interactive-audit:waiter:${digest(domain)}:${slot}`, Math.ceil((WAIT_TRIES * WAIT_GAP_MS) / 1000) + 30);
    }
  } catch {
    lease = null;
  }
  if (!lease) return { refusal: WAIT_BUSY };

  try {
    for (let poll = 1; poll <= WAIT_TRIES; poll += 1) {
      await pause(WAIT_GAP_MS, signal);
      if (signal?.aborted) return { aborted: true };
      const found = await reuse();
      if (found) return { outcome: found };
      const failed = await recentScanFailure(domain, since).catch(() => null);
      if (failed) return { outcome: { error: failed } };
      if (poll % RETRY_EVERY === 0) {
        // The lease may be free now (the other check ended without a report of ours): run it ourselves.
        const retried = await attempt();
        if (retried.ok) return { outcome: retried.value };
        if (retried.refusal.kind !== "in_progress") return { refusal: retried.refusal };
      }
    }
    return { refusal: WAIT_BUSY };
  } finally {
    await releaseLease(lease);
  }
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
  // The same test on a computer, alongside: used if it is ready when the report is built, never waited for.
  const desktopTest = measureSpeedWithin(normalized.url, SPEED_WAIT_MS, measureDesktopSpeed);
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
    const report = buildReport({
      id: newReportId(),
      domain: normalized.domain,
      pages: crawl.pages,
      robotsTxt,
      llmsTxt,
      speed,
      speedDesktop: await readyOrNot(desktopTest),
      failures: crawl.failures,
    });
    await saveReport(report);
    step("report", "done");
    return { reportId: report.id };
  } catch (error) {
    console.error("[audit] interactive scan failed after the crawl", error);
    return { error: "failed" };
  }
}
