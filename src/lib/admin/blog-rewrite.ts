"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isAiConfigured } from "@/lib/ai/client";
import { BlogPostError } from "@/lib/blog/post-fields";
import { DEFAULT_REWRITE_CAP_USD, MAX_REWRITE_CAP_USD, REWRITE_BATCH_MAX, REWRITE_ESTIMATE_USD } from "@/lib/blog/rewrite/fields";
import { readSearchConsoleCsv } from "@/lib/blog/rewrite/impressions";
import {
  applyRewrite,
  discardRewrite,
  IMPRESSION_DAYS,
  latestBatch,
  listRewrites,
  loadRewrite,
  qualityByPost,
  restoreRewrite,
  rewriteCandidates,
  RewriteError,
  searchConsoleRows,
  startRewriteBatch,
  stopRewriteBatch,
  type BatchState,
  type ImpressionSource,
  type RewriteCandidate,
  type RewriteRow,
} from "@/lib/blog/rewrite/store";
import type { QualityCheck } from "@/lib/blog/writer-v2/quality-check";
import { BLOG_WRITER_V2_CONTROL_KEY, blogWriterV2Enabled } from "@/lib/blog/writer-v2/switch";
import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Blog -> Rewrite posts (Daniel, 2026-12-12), and the "New blog
 * writer" switch on Admin -> Blog -> Autopilot. Every action is the
 * administrator's: nothing here runs by itself.
 */

export type RewriteAdmin = {
  writerOn: boolean;
  aiReady: boolean;
  /** RepGet's own pages in Search Console, when repget.com is a connected website; null means paste a CSV. */
  searchConsole: { domain: string; through: string; days: number } | null;
  candidates: RewriteCandidate[];
  batch: BatchState | null;
  rewrites: RewriteRow[];
  limits: { maxPosts: number; estimateUsd: number; defaultCapUsd: number; maxCapUsd: number };
};

const LIMITS = { maxPosts: REWRITE_BATCH_MAX, estimateUsd: REWRITE_ESTIMATE_USD, defaultCapUsd: DEFAULT_REWRITE_CAP_USD, maxCapUsd: MAX_REWRITE_CAP_USD };

export async function getBlogRewriteAdmin(): Promise<RewriteAdmin> {
  await requireAdmin();
  const [writerOn, found, batch, rewrites] = await Promise.all([blogWriterV2Enabled(), searchConsoleRows(), latestBatch(), listRewrites()]);
  return {
    writerOn,
    aiReady: isAiConfigured(),
    searchConsole: found ? { domain: found.domain, through: found.through, days: IMPRESSION_DAYS } : null,
    candidates: found ? await rewriteCandidates(found.rows) : [],
    batch,
    rewrites,
    limits: LIMITS,
  };
}

/** The posts with impressions in a Search Console "Pages" export the administrator pasted or uploaded. Nothing is stored. */
export async function matchRewriteCsv(text: string): Promise<ActionResult<{ candidates: RewriteCandidate[]; rows: number }>> {
  await requireAdmin();
  const read = readSearchConsoleCsv(typeof text === "string" ? text : "");
  if (read.problem) return { ok: false, error: read.problem };
  const candidates = await rewriteCandidates(read.rows);
  if (candidates.length === 0) return { ok: false, error: `None of the ${read.rows.length} pages in the file is a published post on RepGet's blog` };
  return { ok: true, data: { candidates, rows: read.rows.length } };
}

export async function startBlogRewrites(input: {
  postIds: string[];
  impressions?: Record<string, number>;
  publishWhenPasses: boolean;
  costCapUsd: number;
  source: ImpressionSource;
}): Promise<ActionResult<{ batchId: string; posts: number }>> {
  const admin = await requireAdmin();
  if (!isAiConfigured()) return { ok: false, error: "The AI is not set up on this server (ANTHROPIC_API_KEY), so nothing can be rewritten yet" };
  const postIds = Array.isArray(input.postIds) ? input.postIds.filter((id): id is string => typeof id === "string") : [];
  const cap = Number(input.costCapUsd);
  if (!Number.isFinite(cap) || cap < 1 || cap > MAX_REWRITE_CAP_USD) return { ok: false, error: `Set a cost cap from $1 to $${MAX_REWRITE_CAP_USD}` };
  if (cap < REWRITE_ESTIMATE_USD) return { ok: false, error: `The cap is below one post (about $${REWRITE_ESTIMATE_USD.toFixed(2)})` };
  try {
    const started = await startRewriteBatch({
      postIds,
      impressions: input.impressions && typeof input.impressions === "object" ? input.impressions : undefined,
      publishWhenPasses: input.publishWhenPasses === true,
      costCapUsd: Math.round(cap * 100) / 100,
      source: input.source === "csv" ? "csv" : "search-console",
      requestedBy: admin.email,
    });
    revalidatePath("/admin/blog/rewrite");
    return { ok: true, data: started };
  } catch (error) {
    if (error instanceof RewriteError) return { ok: false, error: error.message };
    throw error;
  }
}

export async function stopBlogRewrites(batchId: string): Promise<ActionResult<{ stopped: boolean }>> {
  const admin = await requireAdmin();
  const stopped = await stopRewriteBatch(String(batchId ?? ""), admin.email);
  revalidatePath("/admin/blog/rewrite");
  return stopped ? { ok: true, data: { stopped } } : { ok: false, error: "That batch has already finished" };
}

/** Runs one of the store's changes, turning its refusals (BlogPostError) into the action's error. */
async function refusalsAsErrors<T>(change: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await change();
    revalidatePath("/admin/blog/rewrite");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BlogPostError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Puts a waiting rewrite on its post (live at once when the post is published). */
export async function applyBlogRewrite(rewriteId: string): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  return refusalsAsErrors(async () => {
    await applyRewrite(String(rewriteId ?? ""), admin.email);
    return null;
  });
}

export async function discardBlogRewrite(rewriteId: string): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  return refusalsAsErrors(async () => {
    await discardRewrite(String(rewriteId ?? ""), admin.email);
    return null;
  });
}

/** One-click restore. `force` after the administrator confirmed undoing edits made since. */
export async function restoreBlogRewrite(rewriteId: string, force = false): Promise<ActionResult<{ restored: boolean; editedSince: boolean }>> {
  const admin = await requireAdmin();
  return refusalsAsErrors(async () => {
    const result = await restoreRewrite(String(rewriteId ?? ""), admin.email, { force: force === true });
    return "editedSince" in result ? { restored: false, editedSince: true } : { restored: true, editedSince: false };
  });
}

/** THE SWITCH "New blog writer" (lib/blog/writer-v2/switch.ts): OFF by default, the autopilot as before. */
export async function setBlogWriterV2(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: BLOG_WRITER_V2_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: BLOG_WRITER_V2_CONTROL_KEY,
        summary: on ? "Turned the new blog writer on for the blog autopilot" : "Turned the new blog writer off: the blog autopilot writes as before",
        detail: { key: BLOG_WRITER_V2_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/blog/autopilot");
  return { ok: true, data: { enabled: on } };
}

/** The quality check of each post's current text, by post, for the badges in Admin -> Blog and the editor. */
export async function blogQualityBadges(postIds: string[]): Promise<Record<string, QualityCheck>> {
  await requireAdmin();
  const found = await qualityByPost(Array.isArray(postIds) ? postIds : []);
  return Object.fromEntries([...found].map(([postId, entry]) => [postId, entry.quality]));
}

/** Whether "New blog writer" is on, for Admin -> Blog -> Autopilot. */
export async function getBlogWriterV2(): Promise<boolean> {
  await requireAdmin();
  return blogWriterV2Enabled();
}

/** One rewrite with its new and old text, for its preview page; null when there is no such rewrite. */
export async function getBlogRewrite(rewriteId: string) {
  await requireAdmin();
  return loadRewrite(String(rewriteId ?? ""));
}
