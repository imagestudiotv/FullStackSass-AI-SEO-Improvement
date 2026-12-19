import "server-only";

import { and, asc, eq, inArray, isNotNull, like, lt, lte, notLike, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { emailPreferences, member, user, websiteOpportunities, websiteOpportunityRuns, websites } from "@/lib/db/schema";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";
import { isAiConfigured } from "@/lib/ai/client";
import { notify } from "@/lib/notifications/create";
import { getScreenshotProvider, type Device, type ScreenshotProvider } from "@/lib/site-intel/screenshot";
import { deleteSiteIntelImages, extensionFor, siteIntelPath, siteIntelStorageAvailable, storeSiteIntelImage } from "@/lib/site-intel/storage";
import { track } from "@/lib/usage";

import { confirmedServices, heldFinding, writePitch, type PitchOutcome } from "./ai";
import { DEEP_KINDS, deepMeta } from "./deep/kinds";
import { DEFAULT_BRAND, extractBrand, type Brand } from "./detect/brand";
import { homepageWords } from "./detect/homepage";
import { canJudge, detectFindings, MAX_PROBLEMS, sitePages, type Finding } from "./detect/rules";
import { EMAILS_PER_SERIES, MIN_WEBSITE_AGE_DAYS, pickToday, RUN_EVERY_DAYS, type Candidate, type NoneReason, type TodaysSelection } from "./eligibility";
import { isScannableWebsite, ownWebsiteSql } from "./own-website";
import { sendNextEmail } from "./series";
import { outerColumn, planSql, readOpportunitySettings, websiteOptedOut } from "./service";
import { opportunitySignature } from "./signature";
import { injectionScript, markerScript, previewSpecSchema, standalonePage, type PreviewLabels, type PreviewSpec } from "./templates";
import { hasPreview, improvementsHref, MOBILE_KINDS, OPPORTUNITY_KINDS, picturePathsOf, RECHECK_STATUSES, TEST_PREFIX, type OpportunityKind } from "./shared";
import { optOutKey } from "./settings";

/**
 * The pipeline for one website:
 *
 *   rules (cheap) -> desktop + phone screenshots -> ONE AI call that writes
 *   the words for every problem -> all of them saved, biggest first -> for
 *   the biggest three the proof's picture (the error page itself, or the
 *   phone screen with the missing place marked) and the new section placed
 *   into the live homepage -> one bell notice, dashboard card and list,
 *   sidebar badge, bubble and the first of at most three weekly emails
 *   (series.ts).
 *
 * Every run is recorded (website_opportunity_runs) with its cost, so the
 * pacing and the cost per website can be read back. The run's cost cap is
 * checked before each paid step; a run that would exceed it stops.
 */

const CENT = 1;
/** What the AI step is assumed to cost before it runs, for the cap: two pictures and the words for up to eight problems at low effort. */
export const AI_ESTIMATE_CENTS = 25;

export type RunOutcome =
  | "found"
  | "nothing"
  | "duplicate"
  | "disabled"
  | "opted_out"
  | "no_keys"
  | "no_screenshot"
  | "cost_cap"
  | "ai_unusable"
  | "unreachable"
  | "not_found"
  | "not_a_website";

export type Cost = { cents: number; /** Pictures asked for, for the website's usage row. */ captures?: number };

/** The workspace owner's dashboard language: chosen in Settings, else the browser's at sign-up. */
export async function ownerLocale(organizationId: string): Promise<Locale> {
  const [row] = await db
    .select({ locale: user.locale, signup: emailPreferences.signupLocale })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .leftJoin(emailPreferences, eq(emailPreferences.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(sql`case when ${member.role} = 'owner' then 0 else 1 end`, asc(member.createdAt))
    .limit(1);
  if (row?.locale && isLocale(row.locale)) return row.locale;
  if (row?.signup && isLocale(row.signup)) return row.signup;
  return DEFAULT_LOCALE;
}

async function capture(provider: ScreenshotProvider, cost: Cost, request: Parameters<ScreenshotProvider["capture"]>[0]) {
  cost.cents += provider.centsPerCapture * CENT;
  cost.captures = (cost.captures ?? 0) + 1;
  return provider.capture(request);
}

/** A failed capture's reason for the run row, with any key or signature taken out. */
export function captureError(result: { ok: boolean; reason?: string; error?: string }): string {
  const text = result.error ?? result.reason ?? "failed";
  return text.replace(/(access_key|signature|secret)=[^&\s"]+/gi, "$1=***").slice(0, 240);
}

async function store(websiteId: string, recordId: string, name: string, image: { image: Buffer; contentType: string }): Promise<string | null> {
  return storeSiteIntelImage(siteIntelPath(websiteId, recordId, name, extensionFor(image.contentType)), image.image, image.contentType);
}

/** What to photograph for one problem: the proof on the customer's own page, and the new section in place. */
export type PicturePlan = {
  kind: OpportunityKind;
  pageUrl: string;
  homepageUrl: string;
  scripts: { marker: string; inject: string };
};

export type ProblemPictures = { proof: { path: string; device: Device } | null; preview: string | null; problems: string[] };

type Image = { image: Buffer; contentType: string };

/**
 * How a kind's proof is photographed (Daniel, 15 Dec): the real error page;
 * the page as a phone shows it (already taken for the AI step: no second
 * capture); the desktop page, for a missing button at the top; the blog on a
 * phone; else the phone screen with the missing place marked. Services
 * without a page are proved by their list alone.
 */
export function proofCapture(plan: PicturePlan): { take: Parameters<ScreenshotProvider["capture"]>[0] } | { reuse: Device } | null {
  switch (deepMeta(plan.kind)?.picture) {
    case "none":
      return null;
    case "home_desktop":
      return { reuse: "desktop" };
    case "home_mobile":
      return { reuse: "mobile" };
    case "page_desktop":
      return { take: { url: plan.pageUrl, device: "desktop" } };
    case "page_mobile":
      return { take: { url: plan.pageUrl, device: "mobile" } };
  }
  switch (plan.kind) {
    case "broken_pages":
      return { take: { url: plan.pageUrl, device: "desktop", allowErrorPage: true } };
    case "slow_mobile":
    case "mobile_issues":
      return { reuse: "mobile" };
    case "no_cta":
      return { reuse: "desktop" };
    case "stale_blog":
      return { take: { url: plan.pageUrl, device: "mobile" } };
    case "missing_service_pages":
      return null;
    default:
      return { take: { url: plan.homepageUrl, device: "mobile", scripts: plan.scripts.marker, sealed: true } };
  }
}

const previewLabels = (copy: ReturnType<typeof improvementsCopy>): PreviewLabels => ({ ribbon: copy.page.ribbon, exampleReviews: copy.page.exampleReviews });

/** Runs the tasks in order, at most `limit` at once. */
async function pooled(tasks: (() => Promise<void>)[], limit: number): Promise<void> {
  const queue = [...tasks];
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let task = queue.shift(); task; task = queue.shift()) await task();
    }),
  );
}

/** Screenshots taken at the same time for one website. */
const CAPTURES_AT_ONCE = 4;

/**
 * The pictures for a scan's biggest problems, within the run's cost cap: a
 * problem's proof first, then its new section, biggest problem first. A proof
 * that cannot be taken falls back to the plain phone picture of the homepage;
 * everything that failed is named in `problems`.
 */
export async function problemPictures(input: {
  provider: ScreenshotProvider;
  cost: Cost;
  capCents: number;
  plans: PicturePlan[];
  plain: { desktop: Image | null; mobile: Image | null };
  save: (index: number, name: string, image: Image) => Promise<string | null>;
}): Promise<ProblemPictures[]> {
  const { provider, cost, plain, save } = input;
  const results: ProblemPictures[] = input.plans.map(() => ({ proof: null, preview: null, problems: [] }));
  const tasks: (() => Promise<void>)[] = [];
  let planned = cost.cents;
  const affordable = () => {
    if (planned + provider.centsPerCapture > input.capCents) return false;
    planned += provider.centsPerCapture;
    return true;
  };
  input.plans.forEach((plan, index) => {
    const result = results[index];
    const reuse = async (device: Device) => {
      const image = plain[device];
      const path = image ? await save(index, "proof", image) : null;
      if (path) result.proof = { path, device };
    };
    const proof = proofCapture(plan);
    if (proof && "reuse" in proof) tasks.push(() => reuse(proof.reuse));
    else if (proof) {
      // An error page, or one certain page, cannot be replaced by a picture of the homepage.
      const fallback = plan.kind === "broken_pages" || deepMeta(plan.kind) !== null ? async () => undefined : () => reuse("mobile");
      if (affordable()) {
        tasks.push(async () => {
          const shot = await capture(provider, cost, proof.take);
          const path = shot.ok ? await save(index, "proof", shot) : null;
          if (path) result.proof = { path, device: proof.take.device };
          else {
            result.problems.push(`proof: ${shot.ok ? "could not be stored" : captureError(shot)}`);
            await fallback();
          }
        });
      } else {
        result.problems.push("proof: skipped, run cost cap");
        tasks.push(fallback);
      }
    }
    if (!hasPreview(plan.kind)) return;
    if (!affordable()) {
      result.problems.push("preview: skipped, run cost cap");
      return;
    }
    tasks.push(async () => {
      const shot = await capture(provider, cost, { url: plan.homepageUrl, device: deviceOf(plan.kind), scripts: plan.scripts.inject, sealed: true });
      if (shot.ok) result.preview = await save(index, "after", shot);
      else result.problems.push(`preview: ${captureError(shot)}`);
    });
  });
  await pooled(tasks, CAPTURES_AT_ONCE);
  return results;
}

const deviceOf = (kind: OpportunityKind): Device => (MOBILE_KINDS.includes(kind) ? "mobile" : "desktop");

/** The blog preview shows the articles RepGet already wrote for this website, when there are any. */
export function withArticleTitles(spec: PreviewSpec, titles: string[]): PreviewSpec {
  if (spec.template !== "blog_section" || titles.length === 0) return spec;
  const items = titles.slice(0, 3).map((title, index) => ({ title: title.slice(0, 90), text: spec.items[index]?.text ?? "" }));
  return { ...spec, items };
}

async function finishRun(runId: string, values: { status: "done" | "failed" | "skipped"; outcome: RunOutcome; findings?: number; opportunityId?: string | null; costCents: number; error?: string | null }) {
  await db
    .update(websiteOpportunityRuns)
    .set({
      status: values.status,
      outcome: values.outcome,
      findings: values.findings ?? 0,
      opportunityId: values.opportunityId ?? null,
      costCents: Math.max(0, Math.ceil(values.costCents)),
      error: values.error?.slice(0, 600) ?? null,
      finishedAt: new Date(),
    })
    .where(eq(websiteOpportunityRuns.id, runId));
}

/** "test": Admin's "Test only". Every kind is looked for, what is found is saved hidden, and the owner is told nothing. */
export type ScanOptions = { trigger: "cron" | "event" | "admin" | "test"; provider?: ScreenshotProvider; now?: Date; pitch?: typeof writePitch };

/** The most problems a test scan shows: every kind that can be found, so each can be judged. */
export const MAX_TEST_PROBLEMS = 16;

/** Removes a website's earlier test results, with their pictures: only the newest test is of use. */
async function clearTests(websiteId: string): Promise<void> {
  const gone = await db
    .delete(websiteOpportunities)
    .where(and(eq(websiteOpportunities.websiteId, websiteId), like(websiteOpportunities.signature, `${TEST_PREFIX}%`)))
    .returning({ id: websiteOpportunities.id, websiteId: websiteOpportunities.websiteId, evidence: websiteOpportunities.evidence, beforeDesktopPath: websiteOpportunities.beforeDesktopPath, beforeMobilePath: websiteOpportunities.beforeMobilePath, afterPath: websiteOpportunities.afterPath });
  const pictures = gone.flatMap(picturePathsOf);
  if (pictures.length > 0) await deleteSiteIntelImages(pictures).catch(() => false);
}

/** One website, start to finish. Never throws for a website's own problems; records them on the run. */
export async function scanWebsite(websiteId: string, options: ScanOptions): Promise<{ outcome: RunOutcome; opportunityId?: string; costCents: number }> {
  const now = options.now ?? new Date();
  const [site] = await db.select({ id: websites.id, organizationId: websites.organizationId, domain: websites.domain }).from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (!site) return { outcome: "not_found", costCents: 0 };

  const settings = await readOpportunitySettings();
  const provider = options.provider ?? getScreenshotProvider();
  const [run] = await db
    .insert(websiteOpportunityRuns)
    .values({ websiteId, organizationId: site.organizationId, trigger: options.trigger, startedAt: now })
    .returning({ id: websiteOpportunityRuns.id });
  const cost: Cost = { cents: 0 };

  // Before anything that costs money, whoever asked, a test too: a page on someone else's platform cannot be improved.
  if (!isScannableWebsite(site.domain)) {
    await finishRun(run.id, { status: "skipped", outcome: "not_a_website", costCents: 0 });
    return { outcome: "not_a_website", costCents: 0 };
  }
  if (!settings.enabled) {
    await finishRun(run.id, { status: "skipped", outcome: "disabled", costCents: 0 });
    return { outcome: "disabled", costCents: 0 };
  }
  if (await websiteOptedOut(websiteId)) {
    await finishRun(run.id, { status: "skipped", outcome: "opted_out", costCents: 0 });
    return { outcome: "opted_out", costCents: 0 };
  }
  if (!provider.available() || !isAiConfigured() || !siteIntelStorageAvailable()) {
    await finishRun(run.id, { status: "skipped", outcome: "no_keys", costCents: 0 });
    return { outcome: "no_keys", costCents: 0 };
  }

  const test = options.trigger === "test";
  const wanted = (kind: OpportunityKind) => test || settings.kinds[kind];
  const maxProblems = test ? MAX_TEST_PROBLEMS : MAX_PROBLEMS;
  // Added to the run's note, whatever the outcome (Admin: "Last scans").
  let speedNote = "";
  const finish = async (values: Parameters<typeof finishRun>[1]) => {
    // Once, by the run's first ending: what its pictures cost, with the website's other costs.
    const captures = cost.captures ?? 0;
    cost.captures = 0;
    if (captures > 0) {
      await track(site.organizationId, {
        kind: "screenshot", provider: provider.name, quantity: captures, costUsd: (captures * provider.centsPerCapture) / 100, websiteId,
        metadata: { purpose: "website_opportunity_screenshots", costBasis: "list_price" },
      }).catch(() => undefined);
    }
    await finishRun(run.id, { ...values, error: [speedNote, values.error].filter(Boolean).join(" | ") || null });
  };

  try {
    if (test) await clearTests(websiteId);
    const { loadSite } = await import("./snapshot");
    const loaded = await loadSite(websiteId, { now, deep: new Set<string>([...DEEP_KINDS, "no_faq" as const].filter(wanted)) });
    if (!loaded) {
      await finish({ status: "skipped", outcome: "not_found", costCents: 0 });
      return { outcome: "not_found", costCents: 0 };
    }
    const { website, snapshot, articleTitles } = loaded;
    speedNote = loaded.speedNote ?? "";
    if (!snapshot.homepageHtml && snapshot.pages.length === 0) {
      // Nothing could be read: no screenshots of an error page. It counts as looked at, else a dead website would take a place every day.
      await finish({ status: "failed", outcome: "unreachable", costCents: 0, error: "The homepage could not be read." });
      return { outcome: "unreachable", costCents: 0 };
    }

    // Rules, minus kinds switched off, findings already offered (any status), and
    // a kind whose earlier problem is still open or being worked on: a list of
    // services that changed by one name is not a second problem.
    // A test looks at the website as if for the first time.
    const saved = test
      ? []
      : await db
          .select({ signature: websiteOpportunities.signature, kind: websiteOpportunities.kind, status: websiteOpportunities.status })
          .from(websiteOpportunities)
          .where(and(eq(websiteOpportunities.websiteId, websiteId), notLike(websiteOpportunities.signature, `${TEST_PREFIX}%`)));
    const existing = new Set(saved.map((row) => row.signature));
    const busy = new Set(saved.filter((row) => row.status === "requested" || (RECHECK_STATUSES as readonly string[]).includes(row.status)).map((row) => row.kind));
    const findings = detectFindings(snapshot)
      .filter((finding) => wanted(finding.kind) && !busy.has(finding.kind) && !existing.has(opportunitySignature(finding.kind, finding.pageUrl, finding.evidenceKey)))
      .slice(0, maxProblems);
    const noCta: Finding = { kind: "no_cta", pageUrl: website.url, weight: 60, evidenceKey: "no_cta", evidence: { decidedFrom: "screenshot" } };
    const allowedKinds: OpportunityKind[] = [...new Set(findings.map((finding) => finding.kind))];
    if (wanted("no_cta") && !busy.has("no_cta") && !existing.has(opportunitySignature(noCta.kind, noCta.pageUrl, noCta.evidenceKey))) allowedKinds.push("no_cta");
    if (allowedKinds.length === 0) {
      await finish({ status: "done", outcome: "nothing", findings: 0, costCents: 0 });
      return { outcome: "nothing", costCents: 0 };
    }

    // The two plain pictures the AI looks at.
    const [desktop, mobile] = await Promise.all([
      capture(provider, cost, { url: website.url, device: "desktop" }),
      capture(provider, cost, { url: website.url, device: "mobile" }),
    ]);
    if (!desktop.ok) {
      await finish({ status: "failed", outcome: "no_screenshot", findings: findings.length, costCents: cost.cents, error: desktop.error ?? desktop.reason });
      return { outcome: "no_screenshot", costCents: cost.cents };
    }
    if (cost.cents + AI_ESTIMATE_CENTS > settings.runCapCents) {
      await finish({ status: "skipped", outcome: "cost_cap", findings: findings.length, costCents: cost.cents });
      return { outcome: "cost_cap", costCents: cost.cents };
    }

    const brand: Brand = snapshot.homepageHtml ? extractBrand(snapshot.homepageHtml, website.url, website.brandName) : { ...DEFAULT_BRAND, name: website.brandName };
    const locale = await ownerLocale(site.organizationId);
    const pitched: PitchOutcome = await (options.pitch ?? writePitch)({
      locale,
      website: { url: website.url, name: website.brandName, industry: website.industry, language: website.language, country: website.country, description: website.description },
      brand,
      findings,
      pages: sitePages(snapshot),
      homepageText: snapshot.homepageHtml ? homepageWords(snapshot.homepageHtml) : null,
      maxProblems,
      allowedKinds,
      screenshots: {
        desktop: { data: desktop.image, contentType: desktop.contentType },
        mobile: mobile.ok ? { data: mobile.image, contentType: mobile.contentType } : null,
      },
    });
    cost.cents += pitched.costCents;
    // An answer that could not be used was paid for as well.
    if (pitched.ok || pitched.costCents > 0) {
      await track(site.organizationId, {
        kind: "llm",
        provider: "anthropic",
        model: pitched.ok ? pitched.model : undefined,
        quantity: pitched.ok ? pitched.usage.inputTokens + pitched.usage.outputTokens : 1,
        costUsd: pitched.costCents / 100,
        websiteId,
        metadata: { purpose: "website_opportunity", ...(pitched.ok ? { inputTokens: pitched.usage.inputTokens, outputTokens: pitched.usage.outputTokens } : { outcome: pitched.reason }) },
      }).catch(() => undefined);
    }
    if (!pitched.ok) {
      const outcome: RunOutcome = pitched.reason === "none" ? "nothing" : "ai_unusable";
      await finish({ status: pitched.reason === "none" ? "done" : "failed", outcome, findings: findings.length, costCents: cost.cents, error: pitched.error ?? null });
      return { outcome, costCents: cost.cents };
    }

    // Every problem is saved, biggest first by the rules' weight, not the model's order.
    const problems = pitched.pitches
      .flatMap((pitch) => {
        const finding = findings.find((item) => item.kind === pitch.kind) ?? noCta;
        const spec = withArticleTitles(pitch.preview, articleTitles);
        if (finding.kind !== "missing_service_pages") {
          const held = heldFinding(finding, pitched.held);
          return held ? [{ pitch, finding: held, spec }] : [];
        }
        // Only services the AI step confirmed against the list of pages are shown to their owner.
        const services = confirmedServices(finding.evidence.services, pitched.withoutPage);
        return services ? [{ pitch, finding: { ...finding, evidence: { ...finding.evidence, services } }, spec }] : [];
      })
      .sort((a, b) => b.finding.weight - a.finding.weight)
      .slice(0, maxProblems);
    if (problems.length === 0) {
      await finish({ status: "done", outcome: "nothing", findings: findings.length, costCents: cost.cents });
      return { outcome: "nothing", costCents: cost.cents };
    }
    const inserted = await db
      .insert(websiteOpportunities)
      .values(
        problems.map(({ pitch, finding, spec }) => ({
          websiteId,
          organizationId: site.organizationId,
          kind: finding.kind,
          pageUrl: finding.pageUrl,
          signature: `${test ? TEST_PREFIX : ""}${opportunitySignature(finding.kind, finding.pageUrl, finding.evidenceKey)}`,
          suppressed: test,
          evidence: { ...finding.evidence, weight: finding.weight },
          locale,
          headline: pitch.headline,
          problem: pitch.problem,
          solution: pitch.solution,
          benefits: pitch.benefits,
          cta: pitch.cta,
          previewSpec: { ...spec, brand },
          aiCostCents: Math.ceil(pitched.costCents / problems.length),
          detectedAt: now,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: websiteOpportunities.id, kind: websiteOpportunities.kind });
    const rows = problems.flatMap((problem) => {
      const row = inserted.find((item) => item.kind === problem.finding.kind);
      return row ? [{ ...problem, id: row.id }] : [];
    });
    if (rows.length === 0) {
      await finish({ status: "done", outcome: "duplicate", findings: findings.length, costCents: cost.cents });
      return { outcome: "duplicate", costCents: cost.cents };
    }

    // Pictures for the biggest ones: those are emailed. The rest show their facts, and the new section in a frame.
    const copy = improvementsCopy(locale);
    const marker = improvementProofCopy(locale).marker;
    const pictured = test ? rows : rows.slice(0, EMAILS_PER_SERIES);
    const plain = { desktop, mobile: mobile.ok ? mobile : null };
    const pictures = await problemPictures({
      provider,
      cost,
      capCents: settings.runCapCents,
      plans: pictured.map(({ finding, spec }) => ({
        kind: finding.kind,
        pageUrl: finding.pageUrl,
        homepageUrl: website.url,
        scripts: { marker: markerScript(spec, format(marker, { thing: copy.kinds[finding.kind] }), brand.primary), inject: injectionScript(spec, brand, previewLabels(copy)) },
      })),
      plain,
      save: (index, name, image) => store(websiteId, pictured[index].id, name, image),
    });
    // What is missing (a picture, words that could not be used), kept on the run (Admin -> Website opportunities):
    // without it a failure is silent.
    const incomplete: string[] = pitched.dropped ? [`words not usable: ${pitched.dropped}`] : [];
    for (const [index, row] of rows.entries()) {
      const taken = pictures[index] ?? { proof: null, preview: null, problems: [] };
      incomplete.push(...taken.problems.map((problem) => `${row.finding.kind} ${problem}`));
      await db
        .update(websiteOpportunities)
        .set({
          afterPath: taken.preview,
          // No column for the proof's picture (no migration): it rides in evidence, read by proofPictureOf.
          ...(taken.proof ? { evidence: { ...row.finding.evidence, weight: row.finding.weight, proofPicture: taken.proof } } : {}),
          status: "ready",
          readyAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(websiteOpportunities.id, row.id));
    }
    if (incomplete.length > 0) console.error("[opportunities] scan incomplete", websiteId, incomplete);
    await finish({ status: "done", outcome: "found", findings: rows.length, opportunityId: rows[0].id, costCents: cost.cents, error: incomplete.join(" | ") || null });
    if (!test) await deliver(rows.map((row) => row.id)).catch((error) => console.error("[opportunities] delivery failed", error));
    return { outcome: "found", opportunityId: rows[0].id, costCents: cost.cents };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Run failed";
    await finish({ status: "failed", outcome: "ai_unusable", costCents: cost.cents, error: message }).catch(() => undefined);
    throw error;
  }
}

/**
 * Tells the owner about a scan's problems, given biggest first: ONE bell
 * notice, for the biggest, and the first email of the series (series.ts,
 * which decides whether one may go). The dashboard's list, card, badge and
 * bubble read the rows.
 */
export async function deliver(opportunityIds: string[], now = new Date()): Promise<void> {
  if (opportunityIds.length === 0) return;
  const rows = await db
    .select({ row: websiteOpportunities, domain: websites.domain })
    .from(websiteOpportunities)
    .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
    .where(and(inArray(websiteOpportunities.id, opportunityIds), eq(websiteOpportunities.status, "ready"), eq(websiteOpportunities.suppressed, false)));
  const biggest = opportunityIds.map((id) => rows.find((item) => item.row.id === id)).find((item) => item !== undefined);
  if (!biggest) return;
  const { row, domain } = biggest;
  const locale = isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;

  await notify({
    organizationId: row.organizationId,
    type: "website.opportunity",
    title: format(improvementsCopy(locale).notice.title, { domain }),
    body: row.headline,
    href: improvementsHref(row.websiteId, row.id),
  });
  await db
    .update(websiteOpportunities)
    .set({ status: "notified", notifiedAt: now, updatedAt: now })
    .where(and(inArray(websiteOpportunities.id, rows.map((item) => item.row.id)), eq(websiteOpportunities.status, "ready")));
  await sendNextEmail(row.websiteId, rows.map((item) => item.row.id), now);
}

/* ------------------------------------------------------------- the daily job */

/**
 * A run that counts as "looked at" (pacing) and against the daily limit:
 * finished or still going, and a skipped run that had already paid for
 * screenshots (the cost cap stopped it) - else it would be picked again
 * every day, paying again each time. A test scan never counts: the website's
 * own first scan is still to come.
 */
const COUNTED_RUN = sql.raw(`(r.trigger <> 'test' and (r.status in ('running', 'done', 'failed') or (r.status = 'skipped' and r.cost_cents > 0)))`);

/** The most websites read per day for today's picks. */
const CANDIDATE_LIMIT = 500;

/**
 * Today's possible websites, eligible ones only and the longest unseen first,
 * decided in SQL (eligibility() checks each again): a plan, at least the
 * administrators' number of days old, not opted out, never looked at (Free:
 * only ever once) or not for RUN_EVERY_DAYS, and a website of its own rather
 * than a social page or share link (own-website.ts).
 */
export async function candidates(now = new Date(), minAgeDays = MIN_WEBSITE_AGE_DAYS, limit = CANDIDATE_LIMIT): Promise<Candidate[]> {
  const rows = await candidatesQuery(now, minAgeDays, limit);
  return rows.map((row) => ({
    ...row,
    createdAt: new Date(row.createdAt),
    lastRunAt: row.lastRunAt ? new Date(row.lastRunAt) : null,
    lastOpportunityAt: row.lastOpportunityAt ? new Date(row.lastOpportunityAt) : null,
  }));
}

/** The query behind candidates(), on its own so a test can read its SQL. */
export function candidatesQuery(now: Date, minAgeDays: number, limit: number) {
  const oldEnough = new Date(now.getTime() - minAgeDays * 86_400_000);
  const recent = new Date(now.getTime() - RUN_EVERY_DAYS * 86_400_000).toISOString();
  const websiteId = outerColumn(websites.id);
  const facts = db
    .select({
      websiteId: websites.id,
      domain: websites.domain,
      organizationId: websites.organizationId,
      createdAt: websites.createdAt,
      plan: planSql(websites.id).as("plan"),
      lastRunAt: sql<Date | null>`(select max(r.started_at) from website_opportunity_runs r where r.website_id = ${websiteId} and ${COUNTED_RUN})`.as("last_run_at"),
      lastOpportunityAt: sql<Date | null>`(select max(o.detected_at) from website_opportunities o where o.website_id = ${websiteId} and o.signature not like ${`${TEST_PREFIX}%`})`.as("last_opportunity_at"),
      optedOut: sql<boolean>`exists (select 1 from credit_settings cs where cs.key = ${optOutKey("")} || ${websiteId}::text and cs.value > 0)`.as("opted_out"),
    })
    .from(websites)
    .where(and(lte(websites.createdAt, oldEnough), ownWebsiteSql(websites.domain)))
    .as("candidate");
  const last = sql`greatest(${facts.lastRunAt}, ${facts.lastOpportunityAt})`;
  return db
    .select()
    .from(facts)
    .where(
      and(
        sql`${facts.plan} <> 'none'`,
        sql`not ${facts.optedOut}`,
        sql`(${last} is null or (${facts.plan} <> 'free' and ${last} < ${recent}::timestamp))`,
      ),
    )
    .orderBy(sql`${last} asc nulls first`, asc(facts.createdAt))
    .limit(limit);
}

/** Runs counted against today's limit (UTC day): the same runs as the pacing counts. */
export async function runsToday(now = new Date()): Promise<number> {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sql`website_opportunity_runs r`)
    .where(sql`r.started_at >= ${start}::timestamp and ${COUNTED_RUN}`);
  return Number(row?.n ?? 0);
}

/** What a scan needs and does not have, by the environment variables' names. */
function missingKeys(): string[] {
  return [
    getScreenshotProvider().available() ? null : "SCREENSHOTONE_ACCESS_KEY + SCREENSHOTONE_SECRET_KEY",
    isAiConfigured() ? null : "ANTHROPIC_API_KEY",
    siteIntelStorageAvailable() ? null : "NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY",
  ].filter((name): name is string => name !== null);
}

/**
 * Today's websites and, when there are none, why. Reads only. The daily job,
 * Admin's "Run today's scans now" and the number shown next to it all use it.
 */
export async function selectToday(now = new Date()): Promise<TodaysSelection> {
  const settings = await readOpportunitySettings();
  const [usedToday, possible] = await Promise.all([runsToday(now), candidates(now, settings.minAgeDays)]);
  const eligible = pickToday(possible, now, CANDIDATE_LIMIT, settings.minAgeDays);
  const missing = missingKeys();
  const remaining = Math.max(0, settings.dailyLimit - usedToday);
  const reason: NoneReason | null = !settings.enabled
    ? "disabled"
    : !settings.automatic
    ? "automatic_off"
    : missing.length > 0
      ? "missing_keys"
      : remaining === 0
        ? "limit_reached"
        : eligible.length === 0
          ? "nobody_eligible"
          : null;
  return {
    websiteIds: reason ? [] : eligible.slice(0, remaining).map((candidate) => candidate.websiteId),
    reason,
    eligible: eligible.length,
    missingKeys: missing,
    dailyLimit: settings.dailyLimit,
    minAgeDays: settings.minAgeDays,
    usedToday,
  };
}

export const OPPORTUNITY_SCAN_EVENT = "opportunities/website.scan";

/** One website's scan for today. The id is per website and UTC day, whoever starts it: sent twice, it runs once. */
export function todaysScanEvent(websiteId: string, trigger: "cron" | "admin", now = new Date()) {
  return { id: `opportunity-scan:${websiteId}:${now.toISOString().slice(0, 10)}`, name: OPPORTUNITY_SCAN_EVENT, data: { websiteId, trigger } };
}

/** A run killed between saving the opportunity and its pictures leaves it "detected": after this long it is removed. */
export const ABANDONED_AFTER_MS = 60 * 60_000;

/**
 * The daily housekeeping, quick and in one step: "remind me later" over ->
 * new again; an offer nobody answered for 90 days -> expired; an opportunity
 * left half-made by a killed run (still "detected" after an hour) -> removed
 * with its pictures, so its signature is free for the next run.
 */
export async function housekeeping(now = new Date()): Promise<{ woken: number; expired: number; abandoned: number }> {
  const woken = await db
    .update(websiteOpportunities)
    .set({ status: "notified", snoozedUntil: null, updatedAt: now })
    .where(and(eq(websiteOpportunities.status, "snoozed"), lte(websiteOpportunities.snoozedUntil, now)))
    .returning({ id: websiteOpportunities.id });
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 86_400_000);
  const expired = await db
    .update(websiteOpportunities)
    .set({ status: "expired", expiredAt: now, updatedAt: now })
    .where(and(inArray(websiteOpportunities.status, ["ready", "notified", "viewed"]), lt(websiteOpportunities.detectedAt, ninetyDaysAgo)))
    .returning({ id: websiteOpportunities.id });
  const abandoned = await db
    .delete(websiteOpportunities)
    .where(and(eq(websiteOpportunities.status, "detected"), lt(websiteOpportunities.detectedAt, new Date(now.getTime() - ABANDONED_AFTER_MS))))
    .returning({
      id: websiteOpportunities.id,
      websiteId: websiteOpportunities.websiteId,
      evidence: websiteOpportunities.evidence,
      beforeDesktopPath: websiteOpportunities.beforeDesktopPath,
      beforeMobilePath: websiteOpportunities.beforeMobilePath,
      afterPath: websiteOpportunities.afterPath,
    });
  const pictures = abandoned.flatMap(picturePathsOf);
  if (pictures.length) await deleteSiteIntelImages(pictures).catch(() => false);
  return { woken: woken.length, expired: expired.length, abandoned: abandoned.length };
}

/** The monthly re-check's list: open problems not looked at for a month, oldest first. */
export async function dueForRecheck(now = new Date(), limit = 25): Promise<string[]> {
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const rows = await db
    .select({ id: websiteOpportunities.id })
    .from(websiteOpportunities)
    .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
    .where(
      and(
        ownWebsiteSql(websites.domain),
        inArray(websiteOpportunities.status, [...RECHECK_STATUSES]),
        notLike(websiteOpportunities.signature, `${TEST_PREFIX}%`),
        or(lt(websiteOpportunities.lastCheckedAt, monthAgo), and(sql`${websiteOpportunities.lastCheckedAt} is null`, lt(websiteOpportunities.detectedAt, monthAgo))),
      ),
    )
    .orderBy(sql`coalesce(${websiteOpportunities.lastCheckedAt}, ${websiteOpportunities.detectedAt}) asc`)
    .limit(limit);
  return rows.map((row) => row.id);
}

/**
 * The monthly re-check of ONE opportunity (rules only, no screenshots, no
 * AI): a problem that is gone -> fixed, with a friendly note. One Inngest
 * step each, so a slow website cannot take the others past a step's limit.
 */
export async function recheckOne(opportunityId: string, now = new Date()): Promise<"fixed" | "still" | "unknown" | "undecidable" | "gone"> {
  const [found] = await db
    .select({ row: websiteOpportunities, domain: websites.domain })
    .from(websiteOpportunities)
    .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
    .where(and(eq(websiteOpportunities.id, opportunityId), inArray(websiteOpportunities.status, [...RECHECK_STATUSES])))
    .limit(1);
  if (!found) return "gone";
  const { row, domain } = found;
  const checked = () => db.update(websiteOpportunities).set({ lastCheckedAt: now }).where(eq(websiteOpportunities.id, row.id));
  if (row.kind === "no_cta") {
    await checked();
    return "undecidable";
  }
  const { loadSite } = await import("./snapshot");
  const deep = deepMeta(row.kind) === null && row.kind !== "no_faq" ? undefined : new Set([row.kind]);
  const loaded = await loadSite(row.websiteId, { now, pageSpeed: row.kind === "slow_mobile", deep }).catch(() => null);
  // Without the homepage (or, for speed, PageSpeed) nothing can be said; try again next month.
  if (!loaded?.snapshot.homepageHtml || (row.kind === "slow_mobile" && !loaded.snapshot.pageSpeed)) {
    await checked();
    return "unknown";
  }
  const stillThere = detectFindings(loaded.snapshot).some((finding) => finding.kind === row.kind || (row.kind === "stale_blog" && finding.kind === "no_blog"));
  if (stillThere) {
    await checked();
    return "still";
  }
  // The rule stayed quiet because too little of the website could be read, not because the problem is gone.
  if (!canJudge(row.kind, loaded.snapshot)) {
    await checked();
    return "unknown";
  }
  const [done] = await db
    .update(websiteOpportunities)
    .set({ status: "fixed", fixedAt: now, lastCheckedAt: now, updatedAt: now })
    .where(and(eq(websiteOpportunities.id, row.id), inArray(websiteOpportunities.status, [...RECHECK_STATUSES])))
    .returning({ id: websiteOpportunities.id });
  if (!done) return "gone";
  const locale = isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;
  const copy = improvementsCopy(locale);
  const kind = (OPPORTUNITY_KINDS as readonly string[]).includes(row.kind) ? (row.kind as OpportunityKind) : "no_cta";
  await notify({
    organizationId: row.organizationId,
    type: "website.opportunity_fixed",
    title: format(copy.notice.fixedTitle, { thing: copy.kinds[kind], domain }),
    body: format(copy.notice.fixedBody, { domain }),
    href: improvementsHref(row.websiteId),
  });
  return "fixed";
}

/** The opportunity's "after" page for the render route: its spec and brand, checked again. */
export function renderableSpec(previewSpec: unknown): { spec: PreviewSpec; brand: Brand } | null {
  if (!previewSpec || typeof previewSpec !== "object") return null;
  const { brand, ...rest } = previewSpec as { brand?: Partial<Brand> } & Record<string, unknown>;
  const parsed = previewSpecSchema.safeParse(rest);
  if (!parsed.success) return null;
  return { spec: parsed.data, brand: { ...DEFAULT_BRAND, ...(brand ?? {}) } };
}

export function renderStandalone(previewSpec: unknown, locale: Locale): string | null {
  const ready = renderableSpec(previewSpec);
  if (!ready) return null;
  return standalonePage(ready.spec, ready.brand, previewLabels(improvementsCopy(locale)), locale);
}

/** Admin "regenerate": the opportunity is removed (its signature freed) and the website looked at again. */
export async function removeForRegenerate(opportunityId: string): Promise<{ websiteId: string } | null> {
  const [row] = await db
    .delete(websiteOpportunities)
    .where(and(eq(websiteOpportunities.id, opportunityId), isNotNull(websiteOpportunities.id)))
    .returning({ websiteId: websiteOpportunities.websiteId });
  return row ?? null;
}
