"use server";

import { and, asc, desc, eq, gt, gte, inArray, lt, max, min, not, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isAiConfigured } from "@/lib/ai/client";
import { cleanComparison, comparisonKey, comparisonTitleMismatch, readComparison, type ArticleType, type ComparisonBrief } from "@/lib/blog/autopilot/comparison-brief";
import { REWRITE_BATCH_TRIGGER, REWRITE_TRIGGER, startAutopilotRun, TRANSLATION_TRIGGER } from "@/lib/blog/autopilot/run";
import { AUTOPILOT_AUTHORS, type AutopilotAuthor } from "@/lib/blog/authors";
import { SuggestError, suggestTopics } from "@/lib/blog/autopilot/suggest";
import {
  AUTOPILOT_KEY,
  AUTOPILOT_MAX_PER_DAY,
  autopilotLanguages,
  readAutopilotSettings,
  TOPIC_LIMITS,
  type AutopilotLanguage,
  type AutopilotSettings,
  type TopicStatus,
} from "@/lib/blog/autopilot/settings";
import { db } from "@/lib/db";
import { blogAutopilot, blogAutopilotRuns, blogAutopilotTopics, blogPosts } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Blog -> Autopilot: the settings and the topic list (see
 * lib/blog/autopilot/settings.ts for what the autopilot does and the
 * client's choices). Every action checks admin access on the server; changes
 * are recorded in the admin audit log.
 *
 * Topic rules:
 *  - The queue is written in order (lowest sort_order first). New topics join
 *    the end of the administrators' own - ahead of topics RepGet chose that
 *    are still waiting (client's choice 3: his list first) - and "Try again"
 *    puts a failed one back at the front.
 *  - Only a topic that is not being written can be edited or deleted. A
 *    written topic is history: deleting it leaves its post untouched.
 *  - The same topic cannot wait twice, and one already written is refused,
 *    so a pasted list cannot make the blog write the same article again. The
 *    same comparison is the same topic however it is worded: "A vs B" and
 *    "B vs A" are one article.
 */

export type AdminAutopilotTopic = {
  id: string;
  topic: string;
  keyword: string | null;
  notes: string | null;
  articleType: ArticleType;
  /** What to compare, for a comparison. */
  comparison: ComparisonBrief | null;
  source: string;
  status: TopicStatus;
  error: string | null;
  createdAt: Date;
  writtenAt: Date | null;
  /** The English post written for it, while it exists. */
  post: { id: string; title: string; status: string } | null;
};

export type AdminAutopilotRun = {
  id: string;
  runDate: string;
  trigger: string;
  status: string;
  topic: string | null;
  postId: string | null;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  /** From the run's record: what its AI cost (in all, and for the research, the writing, the pictures and the translations), its length, what fell short of the house style. */
  costUsd: number | null;
  costs: { research: number; writing: number; pictures: number; translations: number };
  words: number | null;
  /** The translations it saved, once it has finished. */
  translations: number | null;
  warnings: string[];
  /** Links to other websites the check took out of the generated article, with their addresses. For administrators only. */
  removedLinks: { href: string; text: string; reason: string }[];
  /** A comparison's research and fact sheet. For administrators only: none of it is in the article. */
  provenance: RunProvenance | null;
};

export type RunProvenance = {
  checkedAt: string | null;
  entities: { name: string; status: string; notes: string[] }[];
  sources: { id: string; entity: string; url: string; title: string; retrievedAt: string }[];
  facts: { entity: string; claim: string; sourceId: string; quote: string }[];
  unverified: string[];
};

export type AdminAutopilot = {
  settings: AutopilotSettings;
  /** Waiting, in the order they will be written. */
  queued: AdminAutopilotTopic[];
  /** Being written right now. */
  writing: AdminAutopilotTopic[];
  failed: AdminAutopilotTopic[];
  /** Most recent first. */
  written: AdminAutopilotTopic[];
  runs: AdminAutopilotRun[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = "That topic no longer exists - reload the page";
const BUSY = "That topic is being written right now - wait for the run to finish";

function refresh() {
  revalidatePath("/admin/blog/autopilot");
}

const oneLine = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
/** Compared without case or spacing: "Local SEO  tips" waits once, however it is typed. */
const sameTopic = (value: string) => oneLine(value).toLowerCase();

type TopicInput = { topic: string; keyword?: string; notes?: string; articleType?: string; comparison?: unknown };
type CleanTopic = { topic: string; keyword: string | null; notes: string | null; articleType: ArticleType; comparison: ComparisonBrief | null };

function cleanTopic(input: TopicInput): CleanTopic | string {
  const topic = oneLine(input.topic);
  if (topic.length < TOPIC_LIMITS.topicMin) return "Write what the article should be about";
  if (topic.length > TOPIC_LIMITS.topic) return `Keep the topic under ${TOPIC_LIMITS.topic} characters - add the details as notes`;
  const keyword = oneLine(input.keyword);
  if (keyword.length > TOPIC_LIMITS.keyword) return `Keep the search phrase under ${TOPIC_LIMITS.keyword} characters`;
  /*
    A description is not a search phrase (2026-10-20: nine topics were added
    with their description as the search phrase and "Category - phrase" as
    the notes, so the writer was told to rank for a sentence). A sentence
    ends with a full stop or runs long; a phrase people search for does not.
  */
  if (keyword && (/[.!]$/.test(keyword) || keyword.split(" ").length > TOPIC_LIMITS.keywordWords)) {
    return 'That looks like a description, not a search phrase. A search phrase is the few words people type into Google, like "SEO content calendar" - put the description in the notes';
  }
  const notes = String(input.notes ?? "").trim();
  if (notes.length > TOPIC_LIMITS.notes) return `Keep the notes under ${TOPIC_LIMITS.notes} characters`;
  if (input.articleType === "comparison") {
    const comparison = cleanComparison(input.comparison);
    if (typeof comparison === "string") return comparison;
    const mismatch = comparisonTitleMismatch(topic, comparison);
    if (mismatch) return mismatch;
    return { topic, keyword: keyword || null, notes: notes || null, articleType: "comparison", comparison };
  }
  return { topic, keyword: keyword || null, notes: notes || null, articleType: "informative", comparison: null };
}

/** Comparisons already waiting or written, by what they compare (all of them when `except` is not given). */
async function comparisonsTaken(tx: Pick<typeof db, "select">, except?: string): Promise<Set<string>> {
  const rows = await tx
    .select({ id: blogAutopilotTopics.id, comparison: blogAutopilotTopics.comparison })
    .from(blogAutopilotTopics)
    .where(and(eq(blogAutopilotTopics.articleType, "comparison"), inArray(blogAutopilotTopics.status, ["queued", "writing", "written"])));
  const keys = new Set<string>();
  for (const row of rows) {
    const brief = row.id === except ? null : readComparison(row.comparison);
    if (brief) keys.add(comparisonKey(brief));
  }
  return keys;
}

/**
 * The figures the autopilot kept with the run, read defensively: the cost of
 * each step by its name (lib/blog/autopilot/run.ts noteCost) - "plan-article"
 * and "write-part-N" are the writing, "picture-*" the pictures,
 * "translate-*" the translations - and the checks' report.
 */
function runFigures(detail: Record<string, unknown>): Pick<AdminAutopilotRun, "costUsd" | "costs" | "words" | "translations" | "warnings" | "removedLinks" | "provenance"> {
  const costs = { research: 0, writing: 0, pictures: 0, translations: 0 };
  let any = false;
  for (const [stepId, value] of Object.entries((detail.costs ?? {}) as Record<string, unknown>)) {
    const usd = Number(value);
    if (!Number.isFinite(usd)) continue;
    any = true;
    if (stepId.startsWith("research-")) costs.research += usd;
    else if (stepId.startsWith("picture-")) costs.pictures += usd;
    else if (stepId.startsWith("translate-")) costs.translations += usd;
    else costs.writing += usd;
  }
  return {
    costUsd: any ? costs.research + costs.writing + costs.pictures + costs.translations : null,
    costs,
    words: typeof detail.words === "number" ? detail.words : null,
    translations: detail.translations && typeof detail.translations === "object" ? Object.keys(detail.translations).length : null,
    warnings: Array.isArray(detail.warnings) ? detail.warnings.filter((warning): warning is string => typeof warning === "string") : [],
    removedLinks: removedLinks(detail),
    provenance: provenance(detail),
  };
}

function removedLinks(detail: Record<string, unknown>): AdminAutopilotRun["removedLinks"] {
  const removed = (detail.links as { removed?: unknown } | undefined)?.removed;
  if (!Array.isArray(removed)) return [];
  return removed
    .map((link) => link as { href?: unknown; text?: unknown; reason?: unknown })
    .filter((link) => typeof link.href === "string" && link.href !== "")
    .map((link) => ({ href: String(link.href), text: String(link.text ?? ""), reason: String(link.reason ?? "") }));
}

/** A comparison's research (noted when it ran) and fact sheet (noted with the checks), read defensively. */
function provenance(detail: Record<string, unknown>): RunProvenance | null {
  const research = (detail.research ?? null) as Partial<RunProvenance> | null;
  const sheet = (detail.comparison ?? null) as Partial<RunProvenance> | null;
  if (!research && !sheet) return null;
  return {
    checkedAt: typeof research?.checkedAt === "string" ? research.checkedAt : null,
    entities: Array.isArray(research?.entities) ? research.entities : [],
    sources: Array.isArray(research?.sources) ? research.sources : [],
    facts: Array.isArray(sheet?.facts) ? sheet.facts : [],
    unverified: Array.isArray(sheet?.unverified) ? sheet.unverified.filter((item) => typeof item === "string") : [],
  };
}

/** Everything the page shows. */
export async function getBlogAutopilotAdmin(): Promise<AdminAutopilot> {
  await requireAdmin();
  const settings = await readAutopilotSettings();
  const rows = await db
    .select({
      topic: blogAutopilotTopics,
      postTitle: blogPosts.title,
      postStatus: blogPosts.status,
    })
    .from(blogAutopilotTopics)
    .leftJoin(blogPosts, eq(blogPosts.id, blogAutopilotTopics.postId))
    .orderBy(asc(blogAutopilotTopics.sortOrder), asc(blogAutopilotTopics.createdAt));
  const topics: AdminAutopilotTopic[] = rows.map(({ topic, postTitle, postStatus }) => ({
    id: topic.id,
    topic: topic.topic,
    keyword: topic.keyword,
    notes: topic.notes,
    articleType: topic.articleType === "comparison" ? "comparison" : "informative",
    comparison: topic.articleType === "comparison" ? readComparison(topic.comparison) : null,
    source: topic.source,
    status: topic.status as TopicStatus,
    error: topic.error,
    createdAt: topic.createdAt,
    writtenAt: topic.writtenAt,
    post: topic.postId && postTitle && postStatus ? { id: topic.postId, title: postTitle, status: postStatus } : null,
  }));
  const runRows = await db
    .select({ run: blogAutopilotRuns, topic: blogAutopilotTopics.topic })
    .from(blogAutopilotRuns)
    .leftJoin(blogAutopilotTopics, eq(blogAutopilotTopics.id, blogAutopilotRuns.topicId))
    // The rewrite tool keeps its batches and rewrites in the same table (lib/blog/rewrite/store.ts), and the translations panel its AI drafts (lib/blog/translation-jobs.ts): not the autopilot's runs.
    .where(not(inArray(blogAutopilotRuns.trigger, [REWRITE_BATCH_TRIGGER, REWRITE_TRIGGER, TRANSLATION_TRIGGER])))
    .orderBy(desc(blogAutopilotRuns.startedAt))
    .limit(14);
  return {
    settings,
    queued: topics.filter((topic) => topic.status === "queued"),
    writing: topics.filter((topic) => topic.status === "writing"),
    failed: topics.filter((topic) => topic.status === "failed"),
    written: topics
      .filter((topic) => topic.status === "written")
      .sort((a, b) => (b.writtenAt?.getTime() ?? 0) - (a.writtenAt?.getTime() ?? 0)),
    runs: runRows.map(({ run, topic }) => ({
      id: run.id,
      runDate: run.runDate,
      trigger: run.trigger,
      status: run.status,
      topic,
      postId: run.postId,
      error: run.error,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      ...runFigures(run.detail),
    })),
  };
}

/** Turns the autopilot on or off, and sets its hour, languages and the author of its new posts. */
export async function saveBlogAutopilotSettings(input: {
  enabled: boolean;
  runHour: number;
  /** 1 when not given (a form from before 2026-10-20). */
  articlesPerDay?: number;
  languages: string[];
  /** Who new posts are written as; unchanged when not given (a form from before 2026-12-02). */
  author?: string;
}): Promise<ActionResult<AutopilotSettings>> {
  const admin = await requireAdmin();
  const runHour = Number(input.runHour);
  if (!Number.isInteger(runHour) || runHour < 0 || runHour > 23) return { ok: false, error: "Choose the hour to write at" };
  const articlesPerDay = input.articlesPerDay === undefined ? 1 : Number(input.articlesPerDay);
  if (!Number.isInteger(articlesPerDay) || articlesPerDay < 1 || articlesPerDay > AUTOPILOT_MAX_PER_DAY) {
    return { ok: false, error: `Choose 1 to ${AUTOPILOT_MAX_PER_DAY} articles a day` };
  }
  const languages: AutopilotLanguage[] = autopilotLanguages(input.languages);
  if (input.author !== undefined && !(AUTOPILOT_AUTHORS as readonly string[]).includes(input.author)) return { ok: false, error: "Choose who the articles are written as" };
  const enabled = input.enabled === true;
  const before = await readAutopilotSettings();
  const author: AutopilotAuthor = (input.author as AutopilotAuthor | undefined) ?? before.author;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(blogAutopilot)
      .values({ key: AUTOPILOT_KEY, enabled, runHour, articlesPerDay, languages, author, updatedBy: admin.email, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: blogAutopilot.key, set: { enabled, runHour, articlesPerDay, languages, author, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "blog.autopilot_settings_saved",
        targetType: "blog_autopilot",
        summary:
          before.enabled !== enabled
            ? `Turned the blog autopilot ${enabled ? "on" : "off"}`
            : "Changed the blog autopilot's settings",
        detail: { enabled, runHour, articlesPerDay, languages, author },
      },
      tx,
    );
  });
  refresh();
  return { ok: true, data: await readAutopilotSettings() };
}

/**
 * Adds topics to the end of the queue: one from the form, or a pasted list
 * (one per line; "topic | search phrase" sets the phrase). Lines already
 * waiting or written are skipped and counted, not added again.
 */
export async function addBlogAutopilotTopics(input: {
  topics: TopicInput[];
}): Promise<ActionResult<{ added: number; skipped: string[] }>> {
  const admin = await requireAdmin();
  const rows = Array.isArray(input.topics) ? input.topics : [];
  if (rows.length === 0) return { ok: false, error: "Write what the article should be about" };
  if (rows.length > TOPIC_LIMITS.bulk) return { ok: false, error: `Add up to ${TOPIC_LIMITS.bulk} topics at a time` };
  const cleaned: CleanTopic[] = [];
  for (const [index, row] of rows.entries()) {
    const clean = cleanTopic(row);
    if (typeof clean === "string") return { ok: false, error: rows.length > 1 ? `Line ${index + 1}: ${clean}` : clean };
    cleaned.push(clean);
  }

  const result = await db.transaction(async (tx) => {
    // Serialises additions, so two pastes at once cannot both add the same topic.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('blog_autopilot_topics'))`);
    const existing = await tx
      .select({ topic: blogAutopilotTopics.topic })
      .from(blogAutopilotTopics)
      .where(inArray(blogAutopilotTopics.status, ["queued", "writing", "written"]));
    const taken = new Set(existing.map((row) => sameTopic(row.topic)));
    const comparing = await comparisonsTaken(tx);
    const fresh: CleanTopic[] = [];
    const skipped: string[] = [];
    for (const topic of cleaned) {
      const key = sameTopic(topic.topic);
      const compared = topic.comparison ? comparisonKey(topic.comparison) : null;
      if (taken.has(key) || (compared && comparing.has(compared))) skipped.push(topic.topic);
      else {
        taken.add(key);
        if (compared) comparing.add(compared);
        fresh.push(topic);
      }
    }
    if (fresh.length === 0) return { added: 0, skipped };
    // After the administrators' own topics, ahead of RepGet's suggestions still waiting.
    const waitingSuggestion = and(eq(blogAutopilotTopics.source, "suggested"), eq(blogAutopilotTopics.status, "queued"));
    const [{ last }] = await tx.select({ last: max(blogAutopilotTopics.sortOrder) }).from(blogAutopilotTopics).where(not(waitingSuggestion!));
    const start = (last ?? 0) + 1;
    await tx
      .update(blogAutopilotTopics)
      .set({ sortOrder: sql`${blogAutopilotTopics.sortOrder} + ${fresh.length}` })
      .where(and(waitingSuggestion, gte(blogAutopilotTopics.sortOrder, start)));
    const now = new Date();
    await tx.insert(blogAutopilotTopics).values(
      fresh.map((topic, index) => ({
        ...topic,
        source: "admin",
        status: "queued",
        sortOrder: start + index,
        createdBy: admin.email,
        createdAt: now,
        updatedAt: now,
      })),
    );
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "blog.autopilot_topics_added",
        targetType: "blog_autopilot",
        summary:
          fresh.length === 1
            ? `Added "${fresh[0].topic}" to the blog autopilot's topics`
            : `Added ${fresh.length} topics to the blog autopilot`,
        detail: { topics: fresh.map((topic) => topic.topic), skipped },
      },
      tx,
    );
    return { added: fresh.length, skipped };
  });
  refresh();
  return { ok: true, data: result };
}

/** Rewrites a topic that is waiting or failed. */
export async function saveBlogAutopilotTopic(input: TopicInput & { id: string }): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(input.id))) return { ok: false, error: NOT_FOUND };
  const clean = cleanTopic(input);
  if (typeof clean === "string") return { ok: false, error: clean };
  const error = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('blog_autopilot_topics'))`);
    const [current] = await tx.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, input.id)).for("update");
    if (!current) return NOT_FOUND;
    if (current.status === "writing") return BUSY;
    if (current.status === "written") return "That topic has been written - add a new topic instead";
    const [clash] = await tx
      .select({ id: blogAutopilotTopics.id })
      .from(blogAutopilotTopics)
      .where(
        and(
          inArray(blogAutopilotTopics.status, ["queued", "writing", "written"]),
          sql`lower(regexp_replace(btrim(${blogAutopilotTopics.topic}), '\\s+', ' ', 'g')) = ${sameTopic(clean.topic)}`,
          sql`${blogAutopilotTopics.id} <> ${current.id}`,
        ),
      )
      .limit(1);
    if (clash) return "Another topic already says that";
    if (clean.comparison && (await comparisonsTaken(tx, current.id)).has(comparisonKey(clean.comparison))) return "Another topic already compares those";
    // A failed topic's old error was about what it said before: it goes with the edit.
    await tx
      .update(blogAutopilotTopics)
      .set({ ...clean, ...(current.status === "failed" ? { error: null } : {}), updatedAt: new Date() })
      .where(eq(blogAutopilotTopics.id, current.id));
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "blog.autopilot_topic_saved",
        targetType: "blog_autopilot_topic",
        targetId: current.id,
        summary: `Changed the blog autopilot topic "${clean.topic}"`,
        detail: { before: current.topic },
      },
      tx,
    );
    return null;
  });
  if (error) return { ok: false, error };
  refresh();
  return { ok: true, data: null };
}

/** Removes a topic that is not being written. A written topic's post stays. */
export async function deleteBlogAutopilotTopic(id: string): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(id))) return { ok: false, error: NOT_FOUND };
  const error = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id)).for("update");
    if (!current) return NOT_FOUND;
    if (current.status === "writing") return BUSY;
    await tx.delete(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, current.id));
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "blog.autopilot_topic_deleted",
        targetType: "blog_autopilot_topic",
        targetId: current.id,
        summary: `Removed "${current.topic}" from the blog autopilot's topics`,
        detail: { status: current.status, postId: current.postId },
      },
      tx,
    );
    return null;
  });
  if (error) return { ok: false, error };
  refresh();
  return { ok: true, data: null };
}

/** Moves a waiting topic one place earlier or later in the queue. */
export async function moveBlogAutopilotTopic(id: string, direction: "up" | "down"): Promise<ActionResult<null>> {
  await requireAdmin();
  if (!UUID.test(String(id)) || (direction !== "up" && direction !== "down")) return { ok: false, error: NOT_FOUND };
  const moved = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id)).for("update");
    if (!current || current.status !== "queued") return false;
    const [neighbour] = await tx
      .select()
      .from(blogAutopilotTopics)
      .where(
        and(
          eq(blogAutopilotTopics.status, "queued"),
          direction === "up" ? lt(blogAutopilotTopics.sortOrder, current.sortOrder) : gt(blogAutopilotTopics.sortOrder, current.sortOrder),
        ),
      )
      .orderBy(direction === "up" ? desc(blogAutopilotTopics.sortOrder) : asc(blogAutopilotTopics.sortOrder))
      .limit(1)
      .for("update");
    if (!neighbour) return true;
    // The order is not an edit of either topic.
    await tx.update(blogAutopilotTopics).set({ sortOrder: neighbour.sortOrder }).where(eq(blogAutopilotTopics.id, current.id));
    await tx.update(blogAutopilotTopics).set({ sortOrder: current.sortOrder }).where(eq(blogAutopilotTopics.id, neighbour.id));
    return true;
  });
  if (!moved) return { ok: false, error: NOT_FOUND };
  refresh();
  return { ok: true, data: null };
}

/** Puts a topic that could not be written back at the front of the queue. */
export async function retryBlogAutopilotTopic(id: string): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(id))) return { ok: false, error: NOT_FOUND };
  const error = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('blog_autopilot_topics'))`);
    const [current] = await tx.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id)).for("update");
    if (!current) return NOT_FOUND;
    if (current.status !== "failed") return "Only a topic that could not be written can be tried again";
    // The same comparison may have been added since this one failed: trying again would pay for it twice.
    const comparison = current.articleType === "comparison" ? readComparison(current.comparison) : null;
    // Saved before titles were checked: trying it again as it is would fail the same way, and be paid for again.
    const mismatch = comparison ? comparisonTitleMismatch(current.topic, comparison) : null;
    if (mismatch) return `${mismatch}. Edit the topic first`;
    if (comparison && (await comparisonsTaken(tx, current.id)).has(comparisonKey(comparison))) {
      return "Another topic already compares those, waiting or written. Remove this one instead of trying it again";
    }
    const [{ first }] = await tx
      .select({ first: min(blogAutopilotTopics.sortOrder) })
      .from(blogAutopilotTopics)
      .where(eq(blogAutopilotTopics.status, "queued"));
    await tx
      .update(blogAutopilotTopics)
      .set({ status: "queued", error: null, sortOrder: (first ?? current.sortOrder + 1) - 1, updatedAt: new Date() })
      .where(eq(blogAutopilotTopics.id, current.id));
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "blog.autopilot_topic_saved",
        targetType: "blog_autopilot_topic",
        targetId: current.id,
        summary: `Queued "${current.topic}" to be written again`,
        detail: { previousError: current.error },
      },
      tx,
    );
    return null;
  });
  if (error) return { ok: false, error };
  refresh();
  return { ok: true, data: null };
}

/**
 * Writes the next topic now, without waiting for the day's hour (and
 * whether or not the daily article is switched on). The topic is taken at
 * once - the page shows it being written - and a second press is refused
 * until it is done. Saved as a draft, like every autopilot article.
 */
export async function writeBlogAutopilotNow(): Promise<ActionResult<{ topic: string }>> {
  const admin = await requireAdmin();
  if (!isAiConfigured()) return { ok: false, error: "The AI is not set up on this server (ANTHROPIC_API_KEY), so nothing can be written yet" };
  const outcome = await startAutopilotRun({
    trigger: "manual",
    requestedBy: admin.email,
    record: (tx, claim) =>
      recordAdminAction(
        {
          actorEmail: admin.email,
          action: "blog.autopilot_run_started",
          targetType: "blog_autopilot_topic",
          targetId: claim.topicId,
          summary: `Started writing "${claim.topic}" with the blog autopilot`,
          detail: { runId: claim.runId },
        },
        tx,
      ),
  });
  if ("skipped" in outcome) {
    return {
      ok: false,
      error: outcome.skipped === "empty" ? "Add a topic first - nothing is waiting to be written" : "An article is being written right now - wait for it to finish",
    };
  }
  refresh();
  return { ok: true, data: { topic: outcome.claimed.topic } };
}

/**
 * Lets RepGet choose topics now, from search data (lib/blog/autopilot/suggest.ts):
 * added after the administrators' own, marked "Chosen by RepGet". About a minute.
 */
export async function suggestBlogAutopilotTopics(): Promise<ActionResult<{ added: string[] }>> {
  const admin = await requireAdmin();
  if (!isAiConfigured()) return { ok: false, error: "The AI is not set up on this server (ANTHROPIC_API_KEY), so RepGet cannot choose topics yet" };
  let added: string[];
  let costUsd: number;
  try {
    ({ added, costUsd } = await suggestTopics({ requestedBy: admin.email }));
  } catch (error) {
    if (error instanceof SuggestError) return { ok: false, error: error.message };
    console.error("[admin/blog-autopilot] topic suggestions failed", error);
    return { ok: false, error: "RepGet could not choose topics just now. Try again in a minute." };
  }
  if (added.length > 0) {
    await recordAdminAction({
      actorEmail: admin.email,
      action: "blog.autopilot_topics_added",
      targetType: "blog_autopilot",
      summary: `RepGet chose ${added.length} topic${added.length === 1 ? "" : "s"} for the blog autopilot`,
      detail: { topics: added, source: "suggested", costUsd },
    });
  }
  refresh();
  return { ok: true, data: { added } };
}
