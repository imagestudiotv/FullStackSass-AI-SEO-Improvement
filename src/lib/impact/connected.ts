import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, lt, max, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { impactProjects, impactPublications, socialAccounts, socialTeams, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { CONNECTIONS_ANCHOR } from "@/lib/social/connect-return";
import { importedPosts, isBundleConfigured, postImports, refreshImportedPost, startPostImport, type ImportedNumbers, type ImportedPost, type ImportType } from "@/lib/social/bundle";
import { isSocialPlatform } from "@/lib/social/platforms";

import { CONNECTED_CHANNELS, CONNECTED_READS, isConnectedChannel, type ConnectedChannel, type Metric } from "./calc";
import { importedKeys, linkedinByTime, postKeys } from "./links";

/**
 * The platforms' own numbers for the posts people link in Impact (Instagram
 * 21 Dec 2026, the others 22 Dec; docs/impact.md, "Connected accounts"),
 * through the accounts the customer connected in RepGet (bundle.social, the
 * same Connect as for publishing).
 *
 * - bundle.social imports an account's posts, also the ones made in the
 *   platform's app, with their numbers. A link in a project of the same
 *   workspace that opens one of them (a shared key, links.ts postKeys) gets
 *   the numbers the platform gives (calc.ts CONNECTED_READS), and source
 *   "connected".
 * - Every day (the snapshot job) and on "Refresh" the numbers are read
 *   again, so the chart shows them over time. Numbers older than STALE_HOURS,
 *   or without views where the platform has views, are asked for fresh, at
 *   most FRESH_MAX posts a workspace and platform at a time.
 * - A link no imported post matches starts an import of the newest posts
 *   (at most once in IMPORT_EVERY_HOURS a platform): the numbers come at the
 *   next read. Each link starts one import only (import_asked_at, until the
 *   link changes), so a post that is never there (another account's, too
 *   old) does not use up the monthly allowance; it keeps the numbers typed
 *   in. A link that is not a post's full address (a short link) imports
 *   nothing: it could never be matched.
 * - Without bundle.social, without a connected account, or when it does not
 *   answer, nothing changes and the owner enters numbers by hand.
 */

const TYPES: Record<ConnectedChannel, ImportType> = {
  instagram: "INSTAGRAM",
  facebook: "FACEBOOK",
  tiktok: "TIKTOK",
  linkedin: "LINKEDIN",
  threads: "THREADS",
  pinterest: "PINTEREST",
  reddit: "REDDIT",
  bluesky: "BLUESKY",
};

/** The first import of a platform: the account's newest posts. Each counts against the workspace's monthly import allowance (Pro: 100, all platforms together). */
export const FIRST_IMPORT = 20;
/** A later import, for links to posts made after the last one. */
export const NEXT_IMPORT = 10;
export const IMPORT_EVERY_HOURS = 12;
export const STALE_HOURS = 36;
export const FRESH_MAX = 20;
/** Imported posts read per team: pages of PAGE. */
const PAGE = 100;
const PAGES_MAX = 10;
/** "Refresh" at most once in this many minutes a project and platform, like YouTube's. */
export const REFRESH_MINUTES = 15;

const RUNNING = new Set(["PENDING", "FETCHING_POSTS", "FETCHING_ANALYTICS"]);

export type ConnectedApi = {
  importedPosts: typeof importedPosts;
  postImports: typeof postImports;
  startPostImport: typeof startPostImport;
  refreshImportedPost: typeof refreshImportedPost;
};
const bundleApi: ConnectedApi = { importedPosts, postImports, startPostImport, refreshImportedPost };

export const connectedConfigured = (): boolean => isBundleConfigured();

export type ConnectedRefresh = {
  state: "done" | "off" | "not_connected" | "refused" | "wait" | "none";
  checked: number;
  updated: number;
  /** Links no imported post matched (yet). */
  missing: number;
  /** Links that are not a post's full address: never matched. */
  unreadable: number;
  /** An import is running: the missing ones may come at the next read. */
  importing: boolean;
};

const none = (state: ConnectedRefresh["state"]): ConnectedRefresh => ({ state, checked: 0, updated: 0, missing: 0, unreadable: 0, importing: false });

const isPostLink = and(isNotNull(impactPublications.url), isNull(impactPublications.networkPostId));
const isConnectedLink = and(inArray(impactPublications.channel, [...CONNECTED_CHANNELS]), isPostLink);

/** The bundle.social teams of a workspace's websites that have this platform's account connected. */
export async function connectedTeams(organizationId: string, channel: ConnectedChannel, executor: Executor = db): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ teamId: socialTeams.teamId })
    .from(websites)
    .innerJoin(socialTeams, eq(socialTeams.websiteId, websites.id))
    .innerJoin(socialAccounts, and(eq(socialAccounts.websiteId, websites.id), eq(socialAccounts.platform, channel), isNotNull(socialAccounts.bundleAccountId)))
    .where(eq(websites.organizationId, organizationId));
  return rows.map((row) => row.teamId);
}

export type ConnectedLink = { connected: boolean; connectHref: string | null };
export type ConnectedLinks = { on: boolean; channels: Record<ConnectedChannel, ConnectedLink> };

/**
 * For each platform table's note: whether numbers can come, whether the
 * workspace connected that platform, and where it connects it (a website's
 * Social Distribution page for its platforms, else Social Content's
 * Settings: Instagram, Facebook and TikTok are video platforms there).
 */
export async function connectedLinks(organizationId: string, executor: Executor = db): Promise<ConnectedLinks> {
  const off = Object.fromEntries(CONNECTED_CHANNELS.map((channel) => [channel, { connected: false, connectHref: null }])) as Record<ConnectedChannel, ConnectedLink>;
  if (!connectedConfigured()) return { on: false, channels: off };
  const [accounts, [site]] = await Promise.all([
    executor
      .selectDistinct({ platform: socialAccounts.platform })
      .from(websites)
      .innerJoin(socialTeams, eq(socialTeams.websiteId, websites.id))
      .innerJoin(socialAccounts, and(eq(socialAccounts.websiteId, websites.id), isNotNull(socialAccounts.bundleAccountId)))
      .where(eq(websites.organizationId, organizationId)),
    executor.select({ id: websites.id }).from(websites).where(eq(websites.organizationId, organizationId)).orderBy(asc(websites.createdAt)).limit(1),
  ]);
  const connected = new Set(accounts.map((account) => account.platform));
  const href = (channel: ConnectedChannel) => (!site ? null : isSocialPlatform(channel) ? `/websites/${site.id}/social#${CONNECTIONS_ANCHOR}` : `/websites/${site.id}/videos?tab=settings`);
  return { on: true, channels: Object.fromEntries(CONNECTED_CHANNELS.map((channel) => [channel, { connected: connected.has(channel), connectHref: href(channel) }])) as Record<ConnectedChannel, ConnectedLink> };
}

type Found = { teamId: string; post: ImportedPost };

type Imported = { byKey: Map<string, Found>; all: Found[] };

/** Every imported post of these teams on one platform, by each of its keys, and all of them (for LinkedIn's match by time). */
async function postsByKey(channel: ConnectedChannel, teams: readonly string[], api: ConnectedApi): Promise<Imported> {
  const byKey = new Map<string, Found>();
  const all: Found[] = [];
  for (const teamId of teams) {
    for (let page = 0; page < PAGES_MAX; page += 1) {
      const { posts, total } = await api.importedPosts(teamId, TYPES[channel], page * PAGE, PAGE);
      for (const post of posts) {
        all.push({ teamId, post });
        for (const key of importedKeys(channel, post.permalink, post.externalId)) if (!byKey.has(key)) byKey.set(key, { teamId, post });
      }
      if (posts.length < PAGE || (page + 1) * PAGE >= total) break;
    }
  }
  return { byKey, all };
}

/** The imported post a link opens: by a shared key, or on LinkedIn by the moment it was made (links.ts linkedinByTime). */
function matchOf(channel: ConnectedChannel, keys: readonly string[], found: Imported): Found | undefined {
  const byKey = keys.map((key) => found.byKey.get(key)).find(Boolean);
  if (byKey || channel !== "linkedin") return byKey;
  const posts = found.all.map((item) => ({ item, permalink: item.post.permalink, externalId: item.post.externalId, publishedAt: item.post.publishedAt }));
  return linkedinByTime(keys, posts) ?? undefined;
}

/**
 * Starts an import where links are missing and none ran lately; with `mayStart` false (every missing
 * link already had its import) only says whether one is still running. `started`: an import began now.
 */
async function importMissing(channel: ConnectedChannel, teams: readonly string[], api: ConnectedApi, now: Date, mayStart: boolean): Promise<{ importing: boolean; started: boolean }> {
  let importing = false;
  let started = false;
  const type = TYPES[channel];
  for (const teamId of teams) {
    try {
      const [latest] = await api.postImports(teamId, type);
      if (latest && RUNNING.has(latest.status)) {
        importing = true;
        continue;
      }
      const at = latest?.createdAt ? Date.parse(latest.createdAt) : NaN;
      if (!mayStart || (latest && Number.isFinite(at) && now.getTime() - at < IMPORT_EVERY_HOURS * 3_600_000)) continue;
      await api.startPostImport({ teamId, type, count: latest ? NEXT_IMPORT : FIRST_IMPORT, onlyLatest: Boolean(latest) });
      importing = true;
      started = true;
    } catch (error) {
      // The month's allowance used up, or bundle.social refused: the numbers stay as they are.
      console.warn(`[impact] ${channel} posts were not imported`, error instanceof Error ? error.message.slice(0, 200) : "error");
    }
  }
  return { importing, started };
}

const hoursOld = (numbers: ImportedNumbers, now: Date): number => {
  const at = numbers.at ? Date.parse(numbers.at) : NaN;
  return Number.isFinite(at) ? (now.getTime() - at) / 3_600_000 : Infinity;
};

/** `importAskedAt`: when the link last started an import (one a link). */
type Row = { id: string; url: string | null; importAskedAt: Date | null };

/** Reads the posts of a workspace's teams on one platform and writes their numbers on these rows, in one statement per row. */
async function refreshRows(organizationId: string, channel: ConnectedChannel, rows: readonly Row[], executor: Executor, now: Date, api: ConnectedApi): Promise<ConnectedRefresh> {
  const links = rows.map((row) => ({ ...row, keys: postKeys(channel, row.url) }));
  const readable = links.filter((row) => row.keys.length > 0);
  const unreadable = links.length - readable.length;
  if (links.length === 0) return none("none");
  const teams = await connectedTeams(organizationId, channel, executor);
  if (teams.length === 0) return { ...none("not_connected"), unreadable };
  if (readable.length === 0) return { ...none("done"), checked: links.length, unreadable };
  let found: Imported;
  try {
    found = await postsByKey(channel, teams, api);
  } catch (error) {
    console.warn(`[impact] ${channel} posts were not read`, error instanceof Error ? error.message.slice(0, 200) : "error");
    return { ...none("refused"), unreadable };
  }
  const reads = CONNECTED_READS[channel];
  const hasViews = reads.withViews.includes("views");
  const day = now.toISOString().slice(0, 10);
  let updated = 0;
  const missingRows: Row[] = [];
  let fresh = 0;
  for (const row of readable) {
    const match = matchOf(channel, row.keys, found);
    let numbers = match?.post.numbers ?? null;
    // No views yet where the platform has them: its insights were not read for it (an imported post gets them from a later refresh).
    if (match && (!numbers || (hasViews && numbers.views === 0) || hoursOld(numbers, now) > STALE_HOURS) && fresh < FRESH_MAX) {
      fresh += 1;
      try {
        numbers = await api.refreshImportedPost(match.post.id);
      } catch (error) {
        console.warn(`[impact] fresh ${channel} numbers were not read`, error instanceof Error ? error.message.slice(0, 200) : "error");
      }
    }
    if (!numbers) {
      missingRows.push(row);
      continue;
    }
    // Only what the platform gives; insights only with views. The rest stays as typed or read before.
    const read = numbers;
    const given = [...reads.always, ...(!hasViews || read.views > 0 ? reads.withViews : [])];
    const values: Partial<Record<Metric, number>> = Object.fromEntries(given.map((metric) => [metric, read[metric]]));
    const written = await executor
      .update(impactPublications)
      .set({ ...values, source: "connected", recordedOn: day })
      // Not when its owner changed the link meanwhile.
      .where(and(eq(impactPublications.id, row.id), eq(impactPublications.url, row.url ?? "")))
      .returning({ id: impactPublications.id });
    updated += written.length;
  }
  const unasked = missingRows.filter((row) => row.importAskedAt === null);
  const { importing, started } = missingRows.length > 0 ? await importMissing(channel, teams, api, now, unasked.length > 0) : { importing: false, started: false };
  if (started) {
    await executor
      .update(impactPublications)
      .set({ importAskedAt: now })
      .where(
        inArray(
          impactPublications.id,
          unasked.map((row) => row.id),
        ),
      );
  }
  return { state: "done", checked: links.length, updated, missing: missingRows.length, unreadable, importing };
}

/**
 * One project's links of one platform. "new": after links were added.
 * "all": the Refresh button, at most once in REFRESH_MINUTES. The rows are
 * marked as asked first, under the project's lock, so two presses at once
 * ask once.
 */
export async function refreshProjectConnected(
  input: { projectId: string; channel: ConnectedChannel; which: "new" | "all" },
  executor: Executor = db,
  now: Date = new Date(),
  api: ConnectedApi = bundleApi,
): Promise<ConnectedRefresh> {
  if (!connectedConfigured()) return none("off");
  if (!isConnectedChannel(input.channel)) return none("none");
  const due = await executor.transaction(async (tx) => {
    const [project] = await tx.select({ sample: impactProjects.isSample, organizationId: impactProjects.organizationId }).from(impactProjects).where(eq(impactProjects.id, input.projectId)).for("update");
    if (!project || project.sample) return null;
    const mine = and(eq(impactPublications.channel, input.channel), isPostLink, eq(impactPublications.projectId, input.projectId));
    if (input.which === "all") {
      const [last] = await tx.select({ at: max(impactPublications.checkedAt) }).from(impactPublications).where(mine);
      if (last?.at && now.getTime() - last.at.getTime() < REFRESH_MINUTES * 60_000) return "wait" as const;
    }
    const rows = await tx.select({ id: impactPublications.id, url: impactPublications.url, importAskedAt: impactPublications.importAskedAt }).from(impactPublications).where(mine).orderBy(asc(impactPublications.id));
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
  return refreshRows(due.organizationId, input.channel, due.rows, executor, now, api);
}

/**
 * One step of the daily job: the workspaces with links of connected
 * platforms not read in the last 12 hours, ORGS_PER_STEP at a time. `more`:
 * another step is worth it.
 */
export const ORGS_PER_STEP = 20;

export async function refreshConnectedBatch(executor: Executor = db, now: Date = new Date(), api: ConnectedApi = bundleApi): Promise<{ workspaces: number; updated: number; more: boolean }> {
  if (!connectedConfigured()) return { workspaces: 0, updated: 0, more: false };
  const due = and(isConnectedLink, eq(impactProjects.isSample, false), or(isNull(impactPublications.checkedAt), lt(impactPublications.checkedAt, new Date(now.getTime() - 12 * 3_600_000))));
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
      .select({ id: impactPublications.id, url: impactPublications.url, channel: impactPublications.channel, importAskedAt: impactPublications.importAskedAt })
      .from(impactPublications)
      .innerJoin(impactProjects, eq(impactProjects.id, impactPublications.projectId))
      .where(and(due, eq(impactProjects.organizationId, organizationId)));
    for (const channel of CONNECTED_CHANNELS) {
      const mine = rows.filter((row) => row.channel === channel);
      if (mine.length === 0) continue;
      try {
        updated += (await refreshRows(organizationId, channel, mine, executor, now, api)).updated;
      } catch (error) {
        console.error(`[impact] ${channel} numbers were not written`, error);
      }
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
