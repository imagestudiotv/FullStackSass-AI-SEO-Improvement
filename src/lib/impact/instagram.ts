import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, lt, max, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { impactProjects, impactPublications, socialAccounts, socialTeams, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { importedPosts, isBundleConfigured, postImports, refreshImportedPost, startPostImport, type ImportedNumbers, type ImportedPost } from "@/lib/social/bundle";

import { instagramCode } from "./links";

/**
 * Instagram's own numbers for the posts people link in Impact (21 Dec 2026;
 * docs/impact.md, "Instagram"), through the Instagram account the customer
 * connected in RepGet (bundle.social, the same Connect as for publishing).
 *
 * - bundle.social imports the account's posts, also the ones made in the
 *   Instagram app, with views, likes, comments, shares and saves. A link in
 *   a project of the same workspace that opens one of them (same post code)
 *   gets its numbers, and source "connected".
 * - Every day (the snapshot job) and on "Refresh" the numbers are read
 *   again, so the chart shows them over time. Numbers older than STALE_HOURS
 *   are asked for fresh, at most FRESH_MAX posts a workspace at a time.
 * - A link no imported post matches starts an import of the newest posts
 *   (at most once in IMPORT_EVERY_HOURS): the numbers come at the next read.
 *   An older post that is never imported keeps the numbers typed in.
 * - Without bundle.social, without a connected Instagram, or when it does
 *   not answer, nothing changes and the owner enters numbers by hand.
 */

export const TYPE = "INSTAGRAM" as const;
/** The first import: the account's newest posts. Each counts against the account's monthly import allowance (Pro: 100). */
export const FIRST_IMPORT = 50;
/** A later import, for links to posts made after the last one. */
export const NEXT_IMPORT = 10;
export const IMPORT_EVERY_HOURS = 12;
export const STALE_HOURS = 36;
export const FRESH_MAX = 20;
/** Imported posts read per team: pages of PAGE. */
const PAGE = 100;
const PAGES_MAX = 10;
/** "Refresh" at most once in this many minutes a project, like YouTube's. */
export const REFRESH_MINUTES = 15;

const RUNNING = new Set(["PENDING", "FETCHING_POSTS", "FETCHING_ANALYTICS"]);

export type InstagramApi = {
  importedPosts: typeof importedPosts;
  postImports: typeof postImports;
  startPostImport: typeof startPostImport;
  refreshImportedPost: typeof refreshImportedPost;
};
const bundleApi: InstagramApi = { importedPosts, postImports, startPostImport, refreshImportedPost };

export const instagramConfigured = (): boolean => isBundleConfigured();

export type InstagramRefresh = {
  state: "done" | "off" | "not_connected" | "refused" | "wait" | "none";
  checked: number;
  updated: number;
  /** Links no imported post matched (yet). */
  missing: number;
  /** An import is running: the missing ones may come at the next read. */
  importing: boolean;
};

const none = (state: InstagramRefresh["state"]): InstagramRefresh => ({ state, checked: 0, updated: 0, missing: 0, importing: false });

const isInstagramLink = and(eq(impactPublications.channel, "instagram"), isNotNull(impactPublications.url), isNull(impactPublications.networkPostId));

/** The bundle.social teams of a workspace's websites that have an Instagram account connected. */
export async function instagramTeams(organizationId: string, executor: Executor = db): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ teamId: socialTeams.teamId })
    .from(websites)
    .innerJoin(socialTeams, eq(socialTeams.websiteId, websites.id))
    .innerJoin(socialAccounts, and(eq(socialAccounts.websiteId, websites.id), eq(socialAccounts.platform, "instagram"), isNotNull(socialAccounts.bundleAccountId)))
    .where(eq(websites.organizationId, organizationId));
  return rows.map((row) => row.teamId);
}

export type InstagramConnection = { on: boolean; connected: boolean; connectHref: string | null };

/** For the Instagram table's note: whether numbers can come, and where the workspace connects its Instagram (a website's Videos page, Settings: Instagram is a video platform there). */
export async function instagramConnection(organizationId: string, executor: Executor = db): Promise<InstagramConnection> {
  if (!instagramConfigured()) return { on: false, connected: false, connectHref: null };
  const [teams, [site]] = await Promise.all([
    instagramTeams(organizationId, executor),
    executor.select({ id: websites.id }).from(websites).where(eq(websites.organizationId, organizationId)).orderBy(asc(websites.createdAt)).limit(1),
  ]);
  return { on: true, connected: teams.length > 0, connectHref: site ? `/websites/${site.id}/videos?tab=settings` : null };
}

type Found = { teamId: string; post: ImportedPost };

/** Every imported Instagram post of these teams, by post code. */
async function postsByCode(teams: readonly string[], api: InstagramApi): Promise<Map<string, Found>> {
  const found = new Map<string, Found>();
  for (const teamId of teams) {
    for (let page = 0; page < PAGES_MAX; page += 1) {
      const { posts, total } = await api.importedPosts(teamId, TYPE, page * PAGE, PAGE);
      for (const post of posts) {
        const code = instagramCode(post.permalink);
        if (code && !found.has(code)) found.set(code, { teamId, post });
      }
      if (posts.length < PAGE || (page + 1) * PAGE >= total) break;
    }
  }
  return found;
}

/** Starts an import where links are missing and none ran lately. True when one is running now. */
async function importMissing(teams: readonly string[], api: InstagramApi, now: Date): Promise<boolean> {
  let importing = false;
  for (const teamId of teams) {
    try {
      const [latest] = await api.postImports(teamId, TYPE);
      if (latest && RUNNING.has(latest.status)) {
        importing = true;
        continue;
      }
      const at = latest?.createdAt ? Date.parse(latest.createdAt) : NaN;
      if (latest && Number.isFinite(at) && now.getTime() - at < IMPORT_EVERY_HOURS * 3_600_000) continue;
      await api.startPostImport({ teamId, type: TYPE, count: latest ? NEXT_IMPORT : FIRST_IMPORT, onlyLatest: Boolean(latest) });
      importing = true;
    } catch (error) {
      // The month's allowance used up, or bundle.social refused: the numbers stay as they are.
      console.warn("[impact] Instagram posts were not imported", error instanceof Error ? error.message.slice(0, 200) : "error");
    }
  }
  return importing;
}

const hoursOld = (numbers: ImportedNumbers, now: Date): number => {
  const at = numbers.at ? Date.parse(numbers.at) : NaN;
  return Number.isFinite(at) ? (now.getTime() - at) / 3_600_000 : Infinity;
};

type Row = { id: string; url: string | null };

/** Reads the posts of a workspace's teams and writes their numbers on these rows, in one statement per row. */
async function refreshRows(organizationId: string, rows: readonly Row[], executor: Executor, now: Date, api: InstagramApi): Promise<InstagramRefresh> {
  const links = rows.flatMap((row) => {
    const code = instagramCode(row.url);
    return code ? [{ ...row, code }] : [];
  });
  if (links.length === 0) return none("none");
  const teams = await instagramTeams(organizationId, executor);
  if (teams.length === 0) return none("not_connected");
  let found: Map<string, Found>;
  try {
    found = await postsByCode(teams, api);
  } catch (error) {
    console.warn("[impact] Instagram posts were not read", error instanceof Error ? error.message.slice(0, 200) : "error");
    return none("refused");
  }
  const day = now.toISOString().slice(0, 10);
  let updated = 0;
  let missing = 0;
  let fresh = 0;
  for (const row of links) {
    const match = found.get(row.code);
    let numbers = match?.post.numbers ?? null;
    // No views yet: Instagram's insights were not read for it (an imported post gets them from a later refresh).
    if (match && (!numbers || numbers.views === 0 || hoursOld(numbers, now) > STALE_HOURS) && fresh < FRESH_MAX) {
      fresh += 1;
      try {
        numbers = await api.refreshImportedPost(match.post.id, TYPE);
      } catch (error) {
        console.warn("[impact] fresh Instagram numbers were not read", error instanceof Error ? error.message.slice(0, 200) : "error");
      }
    }
    if (!numbers) {
      missing += 1;
      continue;
    }
    // 0 views is "Instagram gave no insights", not "nobody saw it": then views, shares and
    // saves (insights too) stay as they are, typed by hand or read before.
    const insights = numbers.views > 0 ? { views: numbers.views, shares: numbers.shares, saves: numbers.saves } : {};
    const written = await executor
      .update(impactPublications)
      .set({ ...insights, likes: numbers.likes, comments: numbers.comments, source: "connected", recordedOn: day })
      // Not when its owner changed the link meanwhile.
      .where(and(eq(impactPublications.id, row.id), eq(impactPublications.url, row.url ?? "")))
      .returning({ id: impactPublications.id });
    updated += written.length;
  }
  const importing = missing > 0 ? await importMissing(teams, api, now) : false;
  return { state: "done", checked: links.length, updated, missing, importing };
}

/**
 * One project's Instagram links. "new": after links were added. "all": the
 * Refresh button, at most once in REFRESH_MINUTES. The rows are marked as
 * asked first, under the project's lock, so two presses at once ask once.
 */
export async function refreshProjectInstagram(
  input: { projectId: string; which: "new" | "all" },
  executor: Executor = db,
  now: Date = new Date(),
  api: InstagramApi = bundleApi,
): Promise<InstagramRefresh> {
  if (!instagramConfigured()) return none("off");
  const due = await executor.transaction(async (tx) => {
    const [project] = await tx.select({ sample: impactProjects.isSample, organizationId: impactProjects.organizationId }).from(impactProjects).where(eq(impactProjects.id, input.projectId)).for("update");
    if (!project || project.sample) return null;
    const mine = and(isInstagramLink, eq(impactPublications.projectId, input.projectId));
    if (input.which === "all") {
      const [last] = await tx.select({ at: max(impactPublications.checkedAt) }).from(impactPublications).where(mine);
      if (last?.at && now.getTime() - last.at.getTime() < REFRESH_MINUTES * 60_000) return "wait" as const;
    }
    const rows = await tx.select({ id: impactPublications.id, url: impactPublications.url }).from(impactPublications).where(mine).orderBy(asc(impactPublications.id));
    if (rows.length && input.which === "all") {
      await tx
        .update(impactPublications)
        .set({ checkedAt: now })
        .where(
          inArray(
            impactPublications.id,
            rows.map((row) => row.id),
          ),
        );
    }
    return { organizationId: project.organizationId, rows };
  });
  if (due === "wait") return none("wait");
  if (!due) return none("none");
  return refreshRows(due.organizationId, due.rows, executor, now, api);
}

/**
 * One step of the daily job: the workspaces with Instagram links not read
 * in the last 12 hours, ORGS_PER_STEP at a time. `more`: another step is
 * worth it.
 */
export const ORGS_PER_STEP = 20;

export async function refreshInstagramBatch(executor: Executor = db, now: Date = new Date(), api: InstagramApi = bundleApi): Promise<{ workspaces: number; updated: number; more: boolean }> {
  if (!instagramConfigured()) return { workspaces: 0, updated: 0, more: false };
  const due = and(isInstagramLink, eq(impactProjects.isSample, false), or(isNull(impactPublications.checkedAt), lt(impactPublications.checkedAt, new Date(now.getTime() - 12 * 3_600_000))));
  const orgs = await executor
    .selectDistinct({ organizationId: impactProjects.organizationId })
    .from(impactPublications)
    .innerJoin(impactProjects, eq(impactProjects.id, impactPublications.projectId))
    .where(due)
    .orderBy(asc(impactProjects.organizationId))
    .limit(ORGS_PER_STEP);
  let updated = 0;
  for (const { organizationId } of orgs) {
    const rows = await executor
      .select({ id: impactPublications.id, url: impactPublications.url })
      .from(impactPublications)
      .innerJoin(impactProjects, eq(impactProjects.id, impactPublications.projectId))
      .where(and(due, eq(impactProjects.organizationId, organizationId)));
    try {
      updated += (await refreshRows(organizationId, rows, executor, now, api)).updated;
    } catch (error) {
      console.error("[impact] Instagram numbers were not written", error);
    }
    // Asked, whatever the answer: the next workspaces come next, and this one again in 12 hours.
    if (rows.length === 0) continue;
    await executor
      .update(impactPublications)
      .set({ checkedAt: now })
      .where(
        inArray(
          impactPublications.id,
          rows.map((row) => row.id),
        ),
      );
  }
  return { workspaces: orgs.length, updated, more: orgs.length === ORGS_PER_STEP };
}
