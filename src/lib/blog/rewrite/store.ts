import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { REWRITE_BATCH_TRIGGER, REWRITE_TRIGGER, runCost, utcDay } from "@/lib/blog/autopilot/run";
import { blogLocale, blogPath } from "@/lib/blog/locale";
import { MADE_WITH_SLUG } from "@/lib/blog/made-with/category";
import { blogSiteHosts, BlogPostError, cleanBlogPost, type BlogPostInput } from "@/lib/blog/post-fields";
import { readQualityCheck, type QualityCheck } from "@/lib/blog/writer-v2/quality-check";
import { db } from "@/lib/db";
import { blogAutopilotRuns, blogCategories, blogPosts, gscPageMetrics, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { notifyIndexNow } from "@/lib/indexnow";
import { deliverNow, enqueueJob } from "@/lib/jobs/outbox";

import { keepPictures, picturesLost, readText, REWRITE_BATCH_MAX, textOf, type RewrittenText } from "./fields";
import { impressionsByPost, type PageRow, type PostImpressions } from "./impressions";

/**
 * The rewrite tool's records (Admin -> Blog -> Rewrite posts; Daniel,
 * 2026-12-12). No migration: they are rows of blog_autopilot_runs, whose
 * `detail` is jsonb, told apart by their trigger (lib/blog/autopilot/run.ts):
 *
 *  - "rewrite-batch": one batch an administrator started - the posts chosen
 *    (up to 40), "publish when the check passes", the cost cap, and each
 *    post's progress. One at a time; nothing starts by itself. The job is
 *    inngest/functions/blog-rewrite.ts. Its costs are noted on it like a
 *    run's (noteCost), so its spend is runCost.
 *  - "rewrite": one rewritten post (post_id). Holds the new text AND the text
 *    it replaces, the quality check, and its state:
 *        pending   -> written, waiting for the administrator (the live post
 *                     is unchanged until then)
 *        applied   -> the post now has the new text; Restore puts the old back
 *        discarded -> not used
 *        restored  -> was applied, then the old text was put back
 *
 * A post is changed in place (same row, same address, same language, same
 * publish date, same translations) only by applyRewrite and restoreRewrite,
 * each with the post locked and its version checked, like the editor's save.
 */

export const REWRITE_EVENT = "blog/rewrite.batch";

export type BatchItemStatus = "queued" | "writing" | "done" | "failed" | "skipped";
export type BatchItem = {
  postId: string;
  title: string;
  locale: string;
  impressions: number;
  status: BatchItemStatus;
  rewriteId?: string;
  passed?: boolean;
  applied?: boolean;
  costUsd?: number;
  error?: string;
};
export type BatchDetail = {
  kind: "rewrite-batch";
  requestedBy: string;
  publishWhenPasses: boolean;
  costCapUsd: number;
  source: ImpressionSource;
  items: BatchItem[];
};

export type RewriteState = "pending" | "applied" | "discarded" | "restored";
export type RewriteDetail = {
  kind: "rewrite";
  batchId: string | null;
  state: RewriteState;
  /** The post's version when it was read: applying refuses a post edited since. */
  baseVersion: number;
  appliedVersion?: number;
  appliedAt?: string;
  appliedBy?: string;
  restoredAt?: string;
  restoredBy?: string;
  discardedAt?: string;
  discardedBy?: string;
  locale: string;
  slug: string;
  title: string;
  /** The text it replaces (set again when it is applied), with the post's "Updated" date then. */
  backup: RewrittenText & { revisedAt: string | null };
  rewrite: RewrittenText;
  quality: QualityCheck;
  costUsd: number;
  warnings: string[];
  /** The post's pictures the rewrite could not carry (lib/blog/rewrite/fields.ts keepPictures): it is never applied by itself then. */
  missingPictures?: string[];
};

export type ImpressionSource = "search-console" | "csv";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Serialises starting a batch: the same advisory-lock pattern as the autopilot's topics. */
const lockBatches = (tx: Executor) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('blog_rewrite_batches'))`);

/* ------------------------------------------------------------------ */
/* Impressions                                                         */
/* ------------------------------------------------------------------ */

/** Search Console's days the list adds up. */
export const IMPRESSION_DAYS = 90;

/**
 * Search Console's page rows for RepGet's own site, when repget.com is one of
 * the websites a workspace connected to Google (the app imports every
 * connected site's pages into gsc_page_metrics): the last 90 days, per page.
 * Null when no such website exists or it has no rows.
 */
export async function searchConsoleRows(now: Date = new Date()): Promise<{ domain: string; through: string; rows: PageRow[] } | null> {
  const hosts = blogSiteHosts();
  const bare = [...hosts].map((host) => host.replace(/^www\./, ""));
  const sites = await db
    .select({ id: websites.id, domain: websites.domain })
    .from(websites)
    .where(inArray(sql<string>`regexp_replace(lower(${websites.domain}), '^www\\.', '')`, bare));
  if (sites.length === 0) return null;
  const since = utcDay(new Date(now.getTime() - IMPRESSION_DAYS * 86_400_000));
  /*
    repget.com may be connected more than once (two workspaces, or added
    again): each copy imports the same Search Console property, so adding
    them up would count every impression twice. One copy is read: the one
    with the most recent data, then the most rows.
  */
  const copies = await db
    .select({ websiteId: gscPageMetrics.websiteId, through: sql<string>`max(${gscPageMetrics.date})::text`, rows: sql<number>`count(*)::int` })
    .from(gscPageMetrics)
    .where(and(inArray(gscPageMetrics.websiteId, sites.map((site) => site.id)), gte(gscPageMetrics.date, since)))
    .groupBy(gscPageMetrics.websiteId);
  const chosen = [...copies].sort((a, b) => b.through.localeCompare(a.through) || Number(b.rows) - Number(a.rows))[0];
  if (!chosen) return null;
  const rows = await db
    .select({
      url: gscPageMetrics.pageUrl,
      clicks: sql<number>`sum(${gscPageMetrics.clicks})::int`,
      impressions: sql<number>`sum(${gscPageMetrics.impressions})::int`,
      through: sql<string>`max(${gscPageMetrics.date})::text`,
    })
    .from(gscPageMetrics)
    .where(and(eq(gscPageMetrics.websiteId, chosen.websiteId), gte(gscPageMetrics.date, since)))
    .groupBy(gscPageMetrics.pageUrl);
  if (rows.length === 0) return null;
  return {
    domain: sites.find((site) => site.id === chosen.websiteId)?.domain ?? sites[0].domain,
    through: rows.reduce((latest, row) => (row.through > latest ? row.through : latest), ""),
    rows: rows.map((row) => ({ url: row.url, clicks: Number(row.clicks) || 0, impressions: Number(row.impressions) || 0 })),
  };
}

/**
 * Never a "Made with RepGet" post (lib/blog/made-with): it shows an article as
 * RepGet wrote it for its own website, with its links to other websites and
 * the Partner Network's. A rewrite would remove both.
 */
const notMadeWithSql = sql`not exists (
  select 1 from ${blogCategories} where ${blogCategories.slug} = ${MADE_WITH_SLUG} and ${blogCategories.name} = ${blogPosts.category}
)`;

export type RewriteCandidate = {
  id: string;
  title: string;
  slug: string;
  locale: string;
  status: string;
  publishedAt: Date | null;
  impressions: number;
  clicks: number;
  /** The latest rewrite of this post and its state, if any. */
  lastRewrite: { id: string; state: RewriteState; at: Date } | null;
};

/** Posts with impressions, most first, from the rows given (Search Console's, or a pasted CSV's). */
export async function rewriteCandidates(rows: PageRow[]): Promise<RewriteCandidate[]> {
  const posts = await db
    .select({ id: blogPosts.id, title: blogPosts.title, slug: blogPosts.slug, locale: blogPosts.locale, status: blogPosts.status, publishedAt: blogPosts.publishedAt })
    .from(blogPosts)
    .where(and(eq(blogPosts.status, "published"), notMadeWithSql));
  const totals = impressionsByPost(rows, posts, blogSiteHosts());
  const ids = [...totals.keys()];
  const last = await latestRewrites(ids);
  return posts
    .filter((post) => (totals.get(post.id)?.impressions ?? 0) > 0)
    .map((post) => {
      const total = totals.get(post.id) as PostImpressions;
      return { ...post, impressions: total.impressions, clicks: total.clicks, lastRewrite: last.get(post.id) ?? null };
    })
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.title.localeCompare(b.title));
}

async function latestRewrites(postIds: string[]): Promise<Map<string, { id: string; state: RewriteState; at: Date }>> {
  const out = new Map<string, { id: string; state: RewriteState; at: Date }>();
  if (postIds.length === 0) return out;
  const rows = await db
    .select({ id: blogAutopilotRuns.id, postId: blogAutopilotRuns.postId, detail: blogAutopilotRuns.detail, at: blogAutopilotRuns.startedAt })
    .from(blogAutopilotRuns)
    .where(and(eq(blogAutopilotRuns.trigger, REWRITE_TRIGGER), inArray(blogAutopilotRuns.postId, postIds)))
    .orderBy(desc(blogAutopilotRuns.startedAt));
  for (const row of rows) {
    if (!row.postId || out.has(row.postId)) continue;
    out.set(row.postId, { id: row.id, state: rewriteState(row.detail.state), at: row.at });
  }
  return out;
}

const rewriteState = (value: unknown): RewriteState => (value === "applied" || value === "discarded" || value === "restored" ? value : "pending");

/* ------------------------------------------------------------------ */
/* The batch                                                           */
/* ------------------------------------------------------------------ */

export type StartBatchInput = {
  postIds: string[];
  /** Impressions per post when the list was shown, kept with the batch for the progress list. */
  impressions?: Record<string, number>;
  publishWhenPasses: boolean;
  costCapUsd: number;
  source: ImpressionSource;
  requestedBy: string;
};

export class RewriteError extends Error {}

/**
 * Starts a batch: the posts, in the order given, waiting; the job recorded in
 * the same transaction (lib/jobs/outbox.ts) and sent once it commits. Refused
 * while another batch is running.
 */
export async function startRewriteBatch(input: StartBatchInput, now: Date = new Date()): Promise<{ batchId: string; posts: number }> {
  const ids = [...new Set(input.postIds)];
  if (ids.length === 0) throw new RewriteError("Choose at least one post");
  if (ids.length > REWRITE_BATCH_MAX) throw new RewriteError(`Choose at most ${REWRITE_BATCH_MAX} posts`);
  if (!ids.every(isUuid)) throw new RewriteError("A post on the list no longer exists - reload the page");
  const batchId = await db.transaction(async (tx) => {
    await lockBatches(tx);
    const [running] = await tx
      .select({ id: blogAutopilotRuns.id })
      .from(blogAutopilotRuns)
      .where(and(eq(blogAutopilotRuns.trigger, REWRITE_BATCH_TRIGGER), eq(blogAutopilotRuns.status, "running")))
      .limit(1);
    if (running) throw new RewriteError("A batch of rewrites is already running. Wait for it to finish, or stop it.");
    const posts = await tx.select({ id: blogPosts.id, title: blogPosts.title, locale: blogPosts.locale }).from(blogPosts).where(inArray(blogPosts.id, ids));
    if (posts.length !== ids.length) throw new RewriteError("A post on the list no longer exists - reload the page");
    const rewritable = await tx.select({ id: blogPosts.id }).from(blogPosts).where(and(inArray(blogPosts.id, ids), notMadeWithSql));
    if (rewritable.length !== ids.length) throw new RewriteError("A “Made with RepGet” post cannot be rewritten: it shows the article as it was written, with its links");
    const byId = new Map(posts.map((post) => [post.id, post]));
    const detail: BatchDetail = {
      kind: "rewrite-batch",
      requestedBy: input.requestedBy,
      publishWhenPasses: input.publishWhenPasses,
      costCapUsd: input.costCapUsd,
      source: input.source,
      items: ids.map((id) => {
        const post = byId.get(id) as (typeof posts)[number];
        return { postId: id, title: post.title, locale: post.locale, impressions: Math.max(0, Math.trunc(Number(input.impressions?.[id]) || 0)), status: "queued" };
      }),
    };
    const [row] = await tx
      .insert(blogAutopilotRuns)
      .values({ runDate: utcDay(now), trigger: REWRITE_BATCH_TRIGGER, slot: 1, status: "running", detail, startedAt: now })
      .returning({ id: blogAutopilotRuns.id });
    await enqueueJob(tx, { id: `${REWRITE_EVENT}:${row.id}`, name: REWRITE_EVENT, data: { batchId: row.id } });
    await recordAdminAction(
      {
        actorEmail: input.requestedBy,
        action: "blog.rewrite_started",
        targetType: "blog_rewrite",
        targetId: row.id,
        summary: `Started rewriting ${ids.length} blog post${ids.length === 1 ? "" : "s"} with the new writer${input.publishWhenPasses ? " (publish when the check passes)" : ""}, cap $${input.costCapUsd.toFixed(2)}`,
        detail: { posts: ids, publishWhenPasses: input.publishWhenPasses, costCapUsd: input.costCapUsd, source: input.source },
      },
      tx,
    );
    return row.id;
  });
  await deliverNow(`${REWRITE_EVENT}:${batchId}`);
  return { batchId, posts: ids.length };
}

export function readBatchDetail(value: Record<string, unknown>): BatchDetail {
  const items = Array.isArray(value.items) ? (value.items as BatchItem[]).filter((item) => item && typeof item.postId === "string") : [];
  return {
    kind: "rewrite-batch",
    requestedBy: typeof value.requestedBy === "string" ? value.requestedBy : "",
    publishWhenPasses: value.publishWhenPasses === true,
    costCapUsd: Number(value.costCapUsd) > 0 ? Number(value.costCapUsd) : 0,
    source: value.source === "csv" ? "csv" : "search-console",
    items,
  };
}

export type BatchState = { id: string; status: string; error: string | null; startedAt: Date; finishedAt: Date | null; spentUsd: number; detail: BatchDetail };

export async function loadBatch(batchId: string, executor: Executor = db): Promise<BatchState | null> {
  if (!isUuid(batchId)) return null;
  const [row] = await executor.select().from(blogAutopilotRuns).where(and(eq(blogAutopilotRuns.id, batchId), eq(blogAutopilotRuns.trigger, REWRITE_BATCH_TRIGGER))).limit(1);
  if (!row) return null;
  return { id: row.id, status: row.status, error: row.error, startedAt: row.startedAt, finishedAt: row.finishedAt, spentUsd: (await runCost(row.id, executor)) ?? 0, detail: readBatchDetail(row.detail) };
}

/** The latest batch, for the page: running or last finished. */
export async function latestBatch(): Promise<BatchState | null> {
  const [row] = await db
    .select({ id: blogAutopilotRuns.id })
    .from(blogAutopilotRuns)
    .where(eq(blogAutopilotRuns.trigger, REWRITE_BATCH_TRIGGER))
    .orderBy(desc(blogAutopilotRuns.startedAt))
    .limit(1);
  return row ? loadBatch(row.id) : null;
}

/** Changes one post's line of the batch (its status, what it cost, its rewrite), with the batch locked. */
export async function markBatchItem(batchId: string, postId: string, patch: Partial<Omit<BatchItem, "postId">>): Promise<void> {
  await db.transaction((tx) => markItemIn(tx, batchId, postId, patch));
}

/** markBatchItem inside a transaction the caller holds. */
async function markItemIn(tx: Executor, batchId: string, postId: string, patch: Partial<Omit<BatchItem, "postId">>): Promise<void> {
  const [row] = await tx.select({ detail: blogAutopilotRuns.detail }).from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, batchId)).for("update");
  if (!row) return;
  const detail = readBatchDetail(row.detail);
  const items = detail.items.map((item) => (item.postId === postId ? { ...item, ...patch } : item));
  await tx
    .update(blogAutopilotRuns)
    .set({ detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify({ items })}::jsonb` })
    .where(eq(blogAutopilotRuns.id, batchId));
}

/** Ends a batch: done, or failed with the reason; posts still waiting are skipped with it. Ending twice changes nothing. */
export async function endBatch(batchId: string, outcome: { status: "done" | "failed"; error?: string; skipReason?: string }, now: Date = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, batchId)).for("update");
    if (!row || row.status !== "running") return false;
    const detail = readBatchDetail(row.detail);
    const items = detail.items.map((item) => (item.status === "queued" || item.status === "writing" ? { ...item, status: "skipped" as const, error: outcome.skipReason ?? item.error } : item));
    await tx
      .update(blogAutopilotRuns)
      .set({
        status: outcome.status,
        error: outcome.error?.slice(0, 500) ?? null,
        finishedAt: now,
        detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify({ items })}::jsonb`,
      })
      .where(eq(blogAutopilotRuns.id, batchId));
    return true;
  });
}

/** The administrator's Stop: the post being written finishes, nothing after it starts. */
export async function stopRewriteBatch(batchId: string, actor: string): Promise<boolean> {
  const stopped = await endBatch(batchId, { status: "failed", error: `Stopped by ${actor}`, skipReason: "Stopped before it started" });
  if (stopped) {
    await recordAdminAction({ actorEmail: actor, action: "blog.rewrite_stopped", targetType: "blog_rewrite", targetId: batchId, summary: "Stopped a batch of blog rewrites" });
  }
  return stopped;
}

/* ------------------------------------------------------------------ */
/* One post                                                            */
/* ------------------------------------------------------------------ */

export type RewriteSource = {
  id: string;
  slug: string;
  locale: string;
  status: string;
  title: string;
  seoTitle: string | null;
  primaryKeyword: string | null;
  category: string;
  author: string;
  version: number;
  text: RewrittenText;
  /** Its English original's address, when it is a translation: not offered to itself as a link. */
  originalSlug: string | null;
};

/** The post as it stands, for the writer; null once it is deleted. */
export async function rewriteSource(postId: string): Promise<RewriteSource | null> {
  if (!isUuid(postId)) return null;
  const [post] = await db.select().from(blogPosts).where(eq(blogPosts.id, postId)).limit(1);
  if (!post) return null;
  const [original] = post.translationOf ? await db.select({ slug: blogPosts.slug }).from(blogPosts).where(eq(blogPosts.id, post.translationOf)).limit(1) : [];
  return {
    id: post.id,
    slug: post.slug,
    locale: post.locale,
    status: post.status,
    title: post.title,
    seoTitle: post.seoTitle,
    primaryKeyword: post.primaryKeyword,
    category: post.category,
    author: post.author,
    version: post.version,
    text: textOf(post),
    originalSlug: original?.slug ?? null,
  };
}

/**
 * Keeps one rewrite: its new text (cleaned like any save, with ALL the post's
 * pictures carried over), the text it would replace, and the check. With
 * `apply` (the batch's "publish when the check passes", and the check
 * passed), the post is changed in the same transaction - unless a picture of
 * the post could not be carried: then it waits for the administrator.
 *
 * Idempotent per batch and post: the rewrite, the post's change and the
 * batch's line for it commit together, and a retry after that commit (the
 * job's step ran but its answer was not recorded) finds the rewrite already
 * kept and returns it, instead of keeping a second one.
 */
export async function saveRewrite(input: {
  batchId: string | null;
  source: RewriteSource;
  draft: BlogPostInput;
  quality: QualityCheck;
  costUsd: number;
  warnings: string[];
  apply: boolean;
  actor: string;
  now?: Date;
}): Promise<{ rewriteId: string; applied: boolean; missingPictures: string[] }> {
  const now = input.now ?? new Date();
  const pictures = keepPictures(input.source.text.bodyHtml, input.draft.bodyHtml);
  // The same rules as a post an administrator saves (BlogPostError says what is wrong); the post's own fields stay.
  const cleaned = cleanBlogPost(
    {
      ...input.draft,
      title: input.source.title,
      slug: input.source.slug,
      seoTitle: input.source.seoTitle ?? "",
      primaryKeyword: input.source.primaryKeyword ?? "",
      category: input.source.category,
      author: input.source.author,
      bodyHtml: pictures.html,
    },
    input.source.status === "published",
  );
  const missingPictures = [...pictures.missing, ...picturesLost(cleaned.bodyHtml, pictures.carried)];
  const warnings = missingPictures.length
    ? [
        ...input.warnings,
        `${missingPictures.length} of the post's pictures could not be carried into the rewrite (${missingPictures.slice(0, 3).join(", ")}${missingPictures.length > 3 ? " and more" : ""}). Add them by hand before applying it.`,
      ]
    : input.warnings;
  // Never put on the post by itself while a picture would be lost.
  const apply = input.apply && missingPictures.length === 0;
  const rewrite: RewrittenText = { description: cleaned.description, shortAnswer: cleaned.shortAnswer, tldr: cleaned.tldr ?? [], bodyHtml: cleaned.bodyHtml, faqs: cleaned.faqs };
  const result = await db.transaction(async (tx) => {
    if (input.batchId) {
      // The batch row, locked: one save per post at a time, and the lookup below sees an earlier one.
      await tx.select({ id: blogAutopilotRuns.id }).from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, input.batchId)).for("update");
      const [kept] = await tx
        .select({ id: blogAutopilotRuns.id, detail: blogAutopilotRuns.detail })
        .from(blogAutopilotRuns)
        .where(and(eq(blogAutopilotRuns.trigger, REWRITE_TRIGGER), eq(blogAutopilotRuns.postId, input.source.id), sql`${blogAutopilotRuns.detail}->>'batchId' = ${input.batchId}`))
        .limit(1);
      if (kept) {
        const missing = Array.isArray(kept.detail.missingPictures) ? kept.detail.missingPictures.filter((src): src is string => typeof src === "string") : [];
        return { rewriteId: kept.id, applied: null, already: rewriteState(kept.detail.state) === "applied", missing };
      }
    }
    const detail: RewriteDetail = {
      kind: "rewrite",
      batchId: input.batchId,
      state: "pending",
      baseVersion: input.source.version,
      locale: input.source.locale,
      slug: input.source.slug,
      title: input.source.title,
      backup: { ...input.source.text, revisedAt: null },
      rewrite,
      quality: input.quality,
      costUsd: Math.round(input.costUsd * 10_000) / 10_000,
      warnings,
      missingPictures,
    };
    const [row] = await tx
      .insert(blogAutopilotRuns)
      .values({ runDate: utcDay(now), trigger: REWRITE_TRIGGER, slot: 1, status: "done", postId: input.source.id, detail, startedAt: now, finishedAt: now })
      .returning({ id: blogAutopilotRuns.id });
    const applied = apply ? await applyInTransaction(tx, row.id, input.actor, now) : null;
    if (input.batchId) {
      await markItemIn(tx, input.batchId, input.source.id, {
        status: "done",
        rewriteId: row.id,
        passed: input.quality.passed,
        applied: Boolean(applied),
        costUsd: detail.costUsd,
        ...(missingPictures.length ? { error: `${missingPictures.length} picture${missingPictures.length === 1 ? "" : "s"} could not be carried over: waiting for you` } : {}),
      });
    }
    return { rewriteId: row.id, applied, already: false, missing: missingPictures };
  });
  if (result.applied) afterChange(result.applied);
  return { rewriteId: result.rewriteId, applied: Boolean(result.applied) || result.already, missingPictures: result.missing };
}

type Changed = { postId: string; locale: string; slug: string; live: boolean };

/** What the admin pages and the blog show again after a post's text changed; live posts are reported to IndexNow. */
function afterChange(changed: Changed) {
  const path = blogPath(blogLocale(changed.locale), changed.slug);
  for (const page of ["/admin/blog", `/admin/blog/${changed.postId}`, "/admin/blog/rewrite", ...(changed.live ? [path, blogPath(blogLocale(changed.locale))] : [])]) {
    try {
      revalidatePath(page);
    } catch {
      // Outside a request (the background job): the pages are dynamic or rebuilt on their next visit.
    }
  }
  if (changed.live) notifyIndexNow([path]);
}

async function lockedRewrite(tx: Executor, rewriteId: string) {
  const [row] = await tx
    .select()
    .from(blogAutopilotRuns)
    .where(and(eq(blogAutopilotRuns.id, rewriteId), eq(blogAutopilotRuns.trigger, REWRITE_TRIGGER)))
    .for("update");
  if (!row || !row.postId) throw new BlogPostError("That rewrite no longer exists - reload the page");
  const detail = row.detail as Partial<RewriteDetail>;
  const rewrite = readText(detail.rewrite);
  const backup = readText(detail.backup);
  if (!rewrite || !backup) throw new BlogPostError("That rewrite is incomplete and cannot be used");
  return { row, postId: row.postId, detail, rewrite, backup, state: rewriteState(detail.state) };
}

/**
 * Puts the rewrite on the post: the post locked; refused when it was edited
 * after the rewrite read it (its version moved), so nobody's edit is lost.
 * The text it replaces is kept (again, as it is now) for Restore.
 */
async function applyInTransaction(tx: Executor, rewriteId: string, actor: string, now: Date): Promise<Changed> {
  const found = await lockedRewrite(tx, rewriteId);
  if (found.state !== "pending") throw new BlogPostError(`That rewrite is already ${found.state}`);
  const [post] = await tx.select().from(blogPosts).where(eq(blogPosts.id, found.postId)).for("update");
  if (!post) throw new BlogPostError("The post was deleted");
  if (post.version !== found.detail.baseVersion) {
    throw new BlogPostError("The post was edited after this rewrite was written. Discard it and rewrite the post again, so those edits are not lost.");
  }
  const live = post.status === "published";
  const version = post.version + 1;
  await tx
    .update(blogPosts)
    .set({
      ...found.rewrite,
      // A change readers see on a live post: "Updated" on the post, and dateModified.
      revisedAt: live ? now : post.revisedAt,
      version,
      updatedBy: actor,
      updatedAt: now,
    })
    .where(eq(blogPosts.id, post.id));
  const detail = {
    state: "applied",
    appliedVersion: version,
    appliedAt: now.toISOString(),
    appliedBy: actor,
    backup: { ...textOf(post), revisedAt: post.revisedAt?.toISOString() ?? null },
  };
  await tx
    .update(blogAutopilotRuns)
    .set({ detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify(detail)}::jsonb` })
    .where(eq(blogAutopilotRuns.id, rewriteId));
  await recordAdminAction(
    {
      actorEmail: actor,
      action: "blog.rewrite_applied",
      targetType: "blog_post",
      targetId: post.id,
      summary: `Put the new writer's rewrite on the blog post "${post.title}"`,
      detail: { rewriteId, slug: post.slug, locale: post.locale, version, live },
    },
    tx,
  );
  return { postId: post.id, locale: post.locale, slug: post.slug, live };
}

export async function applyRewrite(rewriteId: string, actor: string, now: Date = new Date()): Promise<void> {
  if (!isUuid(rewriteId)) throw new BlogPostError("That rewrite no longer exists - reload the page");
  const changed = await db.transaction((tx) => applyInTransaction(tx, rewriteId, actor, now));
  afterChange(changed);
}

export async function discardRewrite(rewriteId: string, actor: string, now: Date = new Date()): Promise<void> {
  if (!isUuid(rewriteId)) throw new BlogPostError("That rewrite no longer exists - reload the page");
  await db.transaction(async (tx) => {
    const found = await lockedRewrite(tx, rewriteId);
    if (found.state !== "pending") throw new BlogPostError(`That rewrite is already ${found.state}`);
    await tx
      .update(blogAutopilotRuns)
      .set({ detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify({ state: "discarded", discardedAt: now.toISOString(), discardedBy: actor })}::jsonb` })
      .where(eq(blogAutopilotRuns.id, rewriteId));
    await recordAdminAction(
      { actorEmail: actor, action: "blog.rewrite_discarded", targetType: "blog_post", targetId: found.postId, summary: `Discarded the new writer's rewrite of "${found.detail.title ?? "a blog post"}"`, detail: { rewriteId } },
      tx,
    );
  });
}

/**
 * One-click restore: the text the rewrite replaced goes back on the post,
 * with its "Updated" date. When the post was edited after the rewrite was
 * applied, restoring would undo those edits too: refused unless `force`
 * (the administrator confirmed).
 */
export async function restoreRewrite(rewriteId: string, actor: string, options: { force?: boolean; now?: Date } = {}): Promise<{ restored: true } | { editedSince: true }> {
  if (!isUuid(rewriteId)) throw new BlogPostError("That rewrite no longer exists - reload the page");
  const now = options.now ?? new Date();
  const result = await db.transaction(async (tx): Promise<{ editedSince: true } | { changed: Changed }> => {
    const found = await lockedRewrite(tx, rewriteId);
    if (found.state !== "applied") throw new BlogPostError(found.state === "restored" ? "That post's old text is already back" : "Only a rewrite that was put on the post can be undone");
    const [post] = await tx.select().from(blogPosts).where(eq(blogPosts.id, found.postId)).for("update");
    if (!post) throw new BlogPostError("The post was deleted");
    if (post.version !== found.detail.appliedVersion && !options.force) return { editedSince: true };
    const revisedAt = typeof found.detail.backup?.revisedAt === "string" ? new Date(found.detail.backup.revisedAt) : null;
    await tx
      .update(blogPosts)
      .set({ ...found.backup, revisedAt, version: post.version + 1, updatedBy: actor, updatedAt: now })
      .where(eq(blogPosts.id, post.id));
    await tx
      .update(blogAutopilotRuns)
      .set({ detail: sql`${blogAutopilotRuns.detail} || ${JSON.stringify({ state: "restored", restoredAt: now.toISOString(), restoredBy: actor })}::jsonb` })
      .where(eq(blogAutopilotRuns.id, rewriteId));
    await recordAdminAction(
      {
        actorEmail: actor,
        action: "blog.rewrite_restored",
        targetType: "blog_post",
        targetId: post.id,
        summary: `Put back the text of "${post.title}" from before the new writer's rewrite`,
        detail: { rewriteId, slug: post.slug, locale: post.locale, version: post.version + 1, forced: post.version !== found.detail.appliedVersion },
      },
      tx,
    );
    return { changed: { postId: post.id, locale: post.locale, slug: post.slug, live: post.status === "published" } };
  });
  if (!("changed" in result)) return { editedSince: true };
  afterChange(result.changed);
  return { restored: true };
}

/* ------------------------------------------------------------------ */
/* For the admin pages                                                 */
/* ------------------------------------------------------------------ */

export type RewriteRow = {
  id: string;
  postId: string;
  title: string;
  locale: string;
  slug: string;
  postStatus: string | null;
  state: RewriteState;
  at: Date;
  quality: QualityCheck | null;
  costUsd: number;
  warnings: string[];
  appliedAt: string | null;
  /** The post was edited after the rewrite was written (pending) or applied: applying, or restoring without confirmation, is refused. */
  editedSince: boolean;
  /** The post's pictures the rewrite could not carry: applying it would lose them. */
  missingPictures: string[];
};

function rewriteRow(row: typeof blogAutopilotRuns.$inferSelect, post: { title: string; status: string; version: number } | null): RewriteRow {
  const detail = row.detail as Partial<RewriteDetail>;
  const state = rewriteState(detail.state);
  const version = state === "applied" ? detail.appliedVersion : detail.baseVersion;
  return {
    id: row.id,
    postId: row.postId ?? "",
    title: post?.title ?? detail.title ?? "Deleted post",
    locale: typeof detail.locale === "string" ? detail.locale : "en",
    slug: typeof detail.slug === "string" ? detail.slug : "",
    postStatus: post?.status ?? null,
    state,
    at: row.startedAt,
    quality: readQualityCheck(detail.quality),
    costUsd: Number(detail.costUsd) || 0,
    warnings: Array.isArray(detail.warnings) ? detail.warnings.filter((warning): warning is string => typeof warning === "string") : [],
    appliedAt: typeof detail.appliedAt === "string" ? detail.appliedAt : null,
    editedSince: Boolean(post) && (state === "pending" || state === "applied") && post?.version !== version,
    missingPictures: Array.isArray(detail.missingPictures) ? detail.missingPictures.filter((src): src is string => typeof src === "string") : [],
  };
}

/** The most recent rewrites, newest first. */
export async function listRewrites(limit = 100): Promise<RewriteRow[]> {
  const rows = await db
    .select({ run: blogAutopilotRuns, title: blogPosts.title, status: blogPosts.status, version: blogPosts.version })
    .from(blogAutopilotRuns)
    .leftJoin(blogPosts, eq(blogPosts.id, blogAutopilotRuns.postId))
    .where(eq(blogAutopilotRuns.trigger, REWRITE_TRIGGER))
    .orderBy(desc(blogAutopilotRuns.startedAt))
    .limit(limit);
  return rows.map(({ run, title, status, version }) => rewriteRow(run, title !== null && status !== null && version !== null ? { title, status, version } : null));
}

/** One rewrite with its new and old text, for its preview page. */
export async function loadRewrite(rewriteId: string): Promise<(RewriteRow & { rewrite: RewrittenText; backup: RewrittenText }) | null> {
  if (!isUuid(rewriteId)) return null;
  const [found] = await db
    .select({ run: blogAutopilotRuns, title: blogPosts.title, status: blogPosts.status, version: blogPosts.version })
    .from(blogAutopilotRuns)
    .leftJoin(blogPosts, eq(blogPosts.id, blogAutopilotRuns.postId))
    .where(and(eq(blogAutopilotRuns.id, rewriteId), eq(blogAutopilotRuns.trigger, REWRITE_TRIGGER)))
    .limit(1);
  if (!found) return null;
  const detail = found.run.detail as Partial<RewriteDetail>;
  const rewrite = readText(detail.rewrite);
  const backup = readText(detail.backup);
  if (!rewrite || !backup) return null;
  const post = found.title !== null && found.status !== null && found.version !== null ? { title: found.title, status: found.status, version: found.version } : null;
  return { ...rewriteRow(found.run, post), rewrite, backup };
}

export type PostQuality = { quality: QualityCheck; source: "autopilot" | "rewrite"; runId: string };

/**
 * The quality check of each post's current text, for the badges in Admin ->
 * Blog: the autopilot run that wrote it (new writer), or the rewrite that was
 * put on it. A rewrite still waiting, discarded or restored is not the
 * post's text, so it does not count.
 */
export async function qualityByPost(postIds: string[]): Promise<Map<string, PostQuality>> {
  const out = new Map<string, PostQuality>();
  const ids = postIds.filter(isUuid);
  if (ids.length === 0) return out;
  const rows = await db
    .select({ id: blogAutopilotRuns.id, postId: blogAutopilotRuns.postId, trigger: blogAutopilotRuns.trigger, detail: blogAutopilotRuns.detail })
    .from(blogAutopilotRuns)
    .where(and(inArray(blogAutopilotRuns.postId, ids), isNotNull(blogAutopilotRuns.postId), sql`${blogAutopilotRuns.detail} ? 'quality'`))
    .orderBy(desc(blogAutopilotRuns.startedAt));
  for (const row of rows) {
    if (!row.postId || out.has(row.postId)) continue;
    const rewrite = row.trigger === REWRITE_TRIGGER;
    if (rewrite && row.detail.state !== "applied") continue;
    const quality = readQualityCheck(row.detail.quality);
    if (quality) out.set(row.postId, { quality, source: rewrite ? "rewrite" : "autopilot", runId: row.id });
  }
  return out;
}
