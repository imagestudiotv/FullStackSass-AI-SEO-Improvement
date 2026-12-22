import "server-only";

import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { recordAdminAction, type AdminAction } from "@/lib/admin/audit";
import { cleanTopic } from "@/lib/club/shell-rules";
import { db } from "@/lib/db";
import { impactBriefs, impactCommitments, impactProjects, impactPublications, member } from "@/lib/db/schema";
import type { Executor, Transaction } from "@/lib/db/types";
import { storedImagePrefix } from "@/lib/images/storage";

import { isConnectedChannel, METRICS, sourceKeeps, type ConnectedChannel, type Counts } from "./calc";
import {
  BRIEFS_MAX,
  COUNT_MAX,
  IMPACT_BRIEF_KINDS,
  IMPACT_CHANNELS,
  RETIRED_CHANNELS,
  IMPACT_RELATIONSHIPS,
  LINKS_PER_PASTE,
  PUBLICATIONS_MAX,
  TEXT_MAX,
  type ImpactApproval,
  type ImpactBriefKind,
  type ImpactBriefStage,
  type ImpactChannel,
  type ImpactRelationship,
} from "./config";
import { channelOf, coverOf, EVIDENCE_PATH, hasSecret, isImpactSlug, isShortPostLink, keptLink, networkPostIdOf, publicUrl, titleFromUrl, urlKey, youtubeId } from "./links";
import { isCounted, publicRowsOf, type ManageCard, type ManageError, type ManageListCard, type ManageProject, type ManageRow } from "./manage-types";
import { projectNetworkPosts, type NetworkPost } from "./network-posts";
import { projectRows, trendFor } from "./report";

/**
 * The dashboard's work on a project (docs/impact.md, "The dashboard").
 *
 * Every change goes through inProject: one transaction that holds the
 * project's row, after checking that the person is a member of its workspace
 * or an administrator. Somebody else's project answers "not_found", as an
 * unknown one does. What an administrator changes in a workspace that is not
 * theirs is written to the audit log in the same transaction.
 *
 * A refusal throws Refused, which undoes the transaction, and comes back as
 * an error code the dashboard has words for.
 */

export type Actor = { userId: string; admin: { email: string } | null };

export type Answer<T extends object = object> = ({ ok: true } & T) | { ok: false; error: ManageError; detail?: string };

class Refused extends Error {
  constructor(
    readonly code: ManageError,
    readonly detail?: string,
  ) {
    super(code);
  }
}

function refuse(code: ManageError, detail?: string): never {
  throw new Refused(code, detail);
}

type Project = typeof impactProjects.$inferSelect;
type Work = { tx: Transaction; project: Project; userId: string; now: Date };

/** Publications added to one project in an hour. */
const ADDED_PER_HOUR = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const line = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const prose = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
const utcDay = (at: Date) => at.toISOString().slice(0, 10);

function dayOf(value: unknown, latest: string): string {
  const day = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < "1990-01-01" || day > latest) return refuse("date");
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && utcDay(at) === day ? day : refuse("date");
}

/** A number as entered: empty is not known, never 0. */
function countOf(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= COUNT_MAX ? number : refuse("number");
}

/** The project when this person may work on it. `guest`: an administrator in somebody else's workspace. */
export async function actorProject(actor: Actor, projectId: string, executor: Executor = db): Promise<{ project: Project; guest: boolean } | null> {
  if (!isId(projectId)) return null;
  const [project] = await executor.select().from(impactProjects).where(eq(impactProjects.id, projectId)).limit(1);
  if (!project) return null;
  const [own] = await executor.select({ id: member.id }).from(member).where(and(eq(member.userId, actor.userId), eq(member.organizationId, project.organizationId))).limit(1);
  if (own) return { project, guest: false };
  return actor.admin ? { project, guest: true } : null;
}

async function inProject<T extends object>(
  actor: Actor,
  projectId: string,
  what: string,
  executor: Executor,
  now: Date,
  work: (held: Work) => Promise<T>,
  action: AdminAction = "impact.project_changed",
): Promise<Answer<T>> {
  try {
    return await executor.transaction(async (tx) => {
      const held = (await actorProject(actor, projectId, tx)) ?? refuse("not_found");
      // One change at a time, so a duplicate or a limit cannot slip between two requests.
      const [project] = await tx.select().from(impactProjects).where(eq(impactProjects.id, projectId)).for("update");
      if (!project) refuse("not_found");
      const done = await work({ tx, project, userId: actor.userId, now });
      if (held.guest && actor.admin) {
        await recordAdminAction(
          { actorEmail: actor.admin.email, action, targetType: "impact_project", targetId: project.id, organizationId: project.organizationId, summary: `Impact project "${project.name}": ${what}` },
          tx,
        );
      }
      return { ok: true as const, ...done };
    });
  } catch (error) {
    if (error instanceof Refused) return { ok: false, error: error.code, ...(error.detail ? { detail: error.detail } : {}) };
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

/** A project with everything its dashboard shows; null when this person may not see it. */
export async function readManageProject(actor: Actor, projectId: string, executor: Executor = db, now: Date = new Date()): Promise<{ project: ManageProject; organizationId: string; guest: boolean } | null> {
  const held = await actorProject(actor, projectId, executor);
  if (!held) return null;
  const { project, guest } = held;
  const [rows, commitments, briefs] = await Promise.all([
    projectRows(project, executor, now),
    executor.select({ channel: impactCommitments.channel, agreed: impactCommitments.agreed }).from(impactCommitments).where(eq(impactCommitments.projectId, project.id)),
    executor.select().from(impactBriefs).where(eq(impactBriefs.projectId, project.id)).orderBy(asc(impactBriefs.createdAt), asc(impactBriefs.id)),
  ]);
  const { trend } = await trendFor(project, publicRowsOf(rows), executor, now);
  return {
    guest,
    organizationId: project.organizationId,
    project: {
      ...cardOf(project),
      reference: project.reportReference,
      periodStart: project.periodStart,
      periodEnd: project.periodEnd,
      results: { visits: project.resultVisits, inquiries: project.resultInquiries, bookings: project.resultBookings, note: project.resultsNote },
      rows,
      commitments: commitments.map((row) => ({ channel: row.channel as ImpactChannel, agreed: row.agreed })).sort((a, b) => IMPACT_CHANNELS.indexOf(a.channel) - IMPACT_CHANNELS.indexOf(b.channel)),
      briefs: briefs.map((brief) => ({
        id: brief.id,
        kind: brief.kind as ImpactBriefKind,
        title: brief.title,
        audience: brief.audience,
        targetUrl: brief.targetUrl,
        body: brief.body,
        sources: brief.sources,
        stage: brief.stage as ImpactBriefStage,
        liveUrl: brief.liveUrl,
      })),
      trend,
      today: utcDay(now),
    },
  };
}

const cardOf = (project: Project): ManageCard => ({
  id: project.id,
  slug: project.slug,
  name: project.name,
  subtitle: project.subtitle,
  preparedBy: project.preparedBy,
  coverUrl: coverOf(project.coverUrl),
  topic: project.networkTopic,
  isPublic: project.visibility === "public",
  sample: project.isSample,
  featured: project.featured,
  removed: project.removedAt !== null,
});

/** A workspace's projects for its list and the project picker, the featured ones first, then the newest. */
export const listManageProjects = async (organizationId: string, executor: Executor = db): Promise<ManageCard[]> => (await projectsOf(organizationId, executor)).map(cardOf);

/** Projects whose publications are counted for the list. */
const COUNTED_PROJECTS = 24;

/** The same list with what each project holds and what waits in it. */
export async function listManageCards(organizationId: string, executor: Executor = db, now: Date = new Date()): Promise<ManageListCard[]> {
  const projects = await projectsOf(organizationId, executor);
  return Promise.all(
    projects.map(async (project, index) => {
      if (index >= COUNTED_PROJECTS) return { ...cardOf(project), publications: null, waiting: null };
      const rows = await projectRows(project, executor, now);
      return { ...cardOf(project), publications: rows.filter(isCounted).length, waiting: rows.filter((row) => row.approval === "pending").length };
    }),
  );
}

function projectsOf(organizationId: string, executor: Executor): Promise<Project[]> {
  return executor
    .select()
    .from(impactProjects)
    .where(eq(impactProjects.organizationId, organizationId))
    .orderBy(desc(impactProjects.featured), desc(impactProjects.createdAt), desc(impactProjects.id))
    .limit(200);
}

/* ------------------------------------------------------------------ */
/* The project itself                                                  */
/* ------------------------------------------------------------------ */

export type ProjectFields = {
  name: string;
  preparedBy: string;
  subtitle?: string | null;
  networkTopic?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  /** Left out: stays as it is. */
  coverUrl?: string | null;
  slug?: string | null;
};

/** Whether a cover is a picture uploaded for this workspace; only those can be set. */
export function isOwnCover(url: string, organizationId: string): boolean {
  const prefix = storedImagePrefix();
  return prefix !== null && url.startsWith(`${prefix}impact/${organizationId}/`) && coverOf(url) === url;
}

export function saveProject(actor: Actor, projectId: string, fields: ProjectFields, executor: Executor = db, now: Date = new Date()): Promise<Answer<{ slug: string }>> {
  return inProject(actor, projectId, "details saved", executor, now, async ({ tx, project }) => {
    const name = line(fields.name, TEXT_MAX.name) || refuse("name");
    const preparedBy = line(fields.preparedBy, TEXT_MAX.preparedBy) || refuse("prepared_by");
    const far = "2100-12-31";
    const periodStart = fields.periodStart ? dayOf(fields.periodStart, far) : null;
    const periodEnd = fields.periodEnd ? dayOf(fields.periodEnd, far) : null;
    if (periodStart && periodEnd && periodEnd < periodStart) refuse("period");
    const slug = line(fields.slug, 200).toLowerCase() || project.slug;
    if (slug !== project.slug) {
      if (!isImpactSlug(slug)) refuse("address");
      const [taken] = await tx.select({ id: impactProjects.id }).from(impactProjects).where(and(eq(impactProjects.slug, slug), ne(impactProjects.id, project.id))).limit(1);
      if (taken) refuse("address_taken");
    }
    const cover = fields.coverUrl === undefined ? project.coverUrl : line(fields.coverUrl, TEXT_MAX.url) || null;
    if (cover && cover !== project.coverUrl && !isOwnCover(cover, project.organizationId)) refuse("cover");
    await tx
      .update(impactProjects)
      .set({ name, preparedBy, subtitle: line(fields.subtitle, TEXT_MAX.subtitle) || null, networkTopic: cleanTopic(fields.networkTopic) || null, periodStart, periodEnd, slug, coverUrl: cover })
      .where(eq(impactProjects.id, project.id));
    return { slug };
  });
}

/** Public is what /impact/<slug> and /network/impact show. One that an administrator took down stays down. */
export function publishProject(actor: Actor, projectId: string, open: boolean, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, open ? "made public" : "made private", executor, now, async ({ tx, project }) => {
    await tx
      .update(impactProjects)
      .set({ visibility: open ? "public" : "private", publishedAt: open ? (project.publishedAt ?? now) : project.publishedAt })
      .where(eq(impactProjects.id, project.id));
    return {};
  });
}

export function deleteProject(actor: Actor, projectId: string, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(
    actor,
    projectId,
    "deleted",
    executor,
    now,
    async ({ tx, project }) => {
      await tx.delete(impactProjects).where(eq(impactProjects.id, project.id));
      return {};
    },
    "impact.project_deleted",
  );
}

/** How many own publications were agreed per channel; an empty or 0 channel is not part of the plan. */
export function saveCommitments(actor: Actor, projectId: string, agreed: Partial<Record<ImpactChannel, unknown>>, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "commitments saved", executor, now, async ({ tx, project }) => {
    const rows = IMPACT_CHANNELS.flatMap((channel) => {
      const count = countOf(agreed[channel]) ?? 0;
      if (count > 9999) refuse("number");
      return count > 0 ? [{ projectId: project.id, channel, agreed: count }] : [];
    });
    await tx.delete(impactCommitments).where(eq(impactCommitments.projectId, project.id));
    if (rows.length) await tx.insert(impactCommitments).values(rows);
    return {};
  });
}

/** "Business results", entered by hand: numbers need a note that says where they come from. */
export function saveResults(actor: Actor, projectId: string, results: { visits?: unknown; inquiries?: unknown; bookings?: unknown; note?: string }, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "business results saved", executor, now, async ({ tx, project }) => {
    const [resultVisits, resultInquiries, resultBookings] = [results.visits, results.inquiries, results.bookings].map(countOf);
    const resultsNote = prose(results.note, TEXT_MAX.note) || null;
    if (!resultsNote && [resultVisits, resultInquiries, resultBookings].some((value) => value !== null)) refuse("note");
    await tx.update(impactProjects).set({ resultVisits, resultInquiries, resultBookings, resultsNote }).where(eq(impactProjects.id, project.id));
    return {};
  });
}

/* ------------------------------------------------------------------ */
/* RepGet Network posts                                                */
/* ------------------------------------------------------------------ */

type Decision = { approval: ImpactApproval; inPublicReport: boolean; relationship: ImpactRelationship; originalId: string | null; featured: boolean; urlKey?: string };

const livePosts = ({ tx, project, now }: Work) => projectNetworkPosts({ projectId: project.id, organizationId: project.organizationId, topic: project.networkTopic }, tx, now);

async function livePost(work: Work, postId: string | null): Promise<NetworkPost> {
  return (await livePosts(work)).find((post) => post.postId === postId) ?? refuse("network_post");
}

/** Writes what the owner decided about a post; its numbers stay with the Network. */
async function writeDecision({ tx, project, userId, now }: Work, post: Pick<NetworkPost, "postId" | "publisher" | "handle" | "title" | "path">, decision: Decision): Promise<string> {
  const [row] = await tx
    .insert(impactPublications)
    .values({
      projectId: project.id,
      channel: "network",
      networkPostId: post.postId,
      source: "automatic",
      publisher: post.publisher,
      handle: post.handle,
      title: post.title,
      url: post.path,
      recordedOn: utcDay(now),
      addedBy: userId,
      ...decision,
    })
    .onConflictDoUpdate({ target: [impactPublications.projectId, impactPublications.networkPostId], targetWhere: sql`${impactPublications.networkPostId} is not null`, set: decision })
    .returning({ id: impactPublications.id });
  return row.id;
}

const decisionOf = (post: NetworkPost, change: Partial<Decision>): Decision => ({
  approval: post.approval,
  inPublicReport: post.included,
  relationship: post.relationship,
  originalId: post.originalId,
  featured: post.featured,
  ...change,
});

/** Approves or hides posts under the hashtag: the given ones, or every one that waits. Approved ones are in the report at once. */
export function decidePosts(actor: Actor, projectId: string, posts: readonly string[] | "pending", approval: "approved" | "hidden", executor: Executor = db, now: Date = new Date()): Promise<Answer<{ count: number }>> {
  const approved = approval === "approved";
  return inProject(actor, projectId, approved ? "Network posts approved" : "Network posts hidden", executor, now, async (work) => {
    const found = (await livePosts(work)).filter((post) => (posts === "pending" ? post.approval === "pending" : posts.includes(post.postId)));
    if (posts !== "pending" && found.length === 0) refuse("not_found");
    for (const post of found) await writeDecision(work, post, decisionOf(post, { approval: approved ? "approved" : "hidden", inPublicReport: approved }));
    return { count: found.length };
  });
}

/* ------------------------------------------------------------------ */
/* Publications                                                        */
/* ------------------------------------------------------------------ */

/** A row as the dashboard names it: its id here, or the Network post it stands for. */
export type RowRef = { recordId?: string | null; networkPostId?: string | null };

const rowsOf = ({ tx, project, now }: Work): Promise<ManageRow[]> => projectRows(project, tx, now);

function findRow(rows: readonly ManageRow[], ref: RowRef): ManageRow {
  return rows.find((row) => (ref.networkPostId ? row.networkPostId === ref.networkPostId : Boolean(ref.recordId) && row.recordId === ref.recordId)) ?? refuse("not_found");
}

/** The publication a repost names as its original: one of the project's social originals. Null: "Link later". */
async function originalFor(work: Work, rows: readonly ManageRow[], ref: string | null | undefined, self: ManageRow | null): Promise<string | null> {
  if (!ref) return null;
  const row = rows.find((item) => item.recordId === ref || item.networkPostId === ref);
  if (!row || row === self || row.channel === "article" || row.relationship === "repost" || row.approval !== "approved") return refuse("original");
  if (row.recordId) return row.recordId;
  // An own Network post nobody decided about has no row yet; a repost needs one to point at.
  const post = await livePost(work, row.networkPostId);
  return writeDecision(work, post, decisionOf(post, {}));
}

/** Refuses when the project would hold too many entered publications, or gets too many at once. */
async function room({ tx, project, now }: Work, adding: number): Promise<void> {
  const hourAgo = new Date(now.getTime() - 3_600_000);
  const [row] = await tx
    .select({ all: sql<number>`count(*)::int`, recent: sql<number>`(count(*) filter (where ${gte(impactPublications.createdAt, hourAgo)}))::int` })
    .from(impactPublications)
    .where(and(eq(impactPublications.projectId, project.id), isNotNull(impactPublications.urlKey)));
  if (Number(row?.all ?? 0) + adding > PUBLICATIONS_MAX) refuse("project_full");
  if (Number(row?.recent ?? 0) + adding > ADDED_PER_HOUR) refuse("busy");
}

/** The channel a link may be kept under: the one it is recognised as, unless the owner says "other". */
function channelFor(url: string, chosen: string | null | undefined): ImpactChannel {
  const detected = channelOf(url);
  if (!chosen) return detected;
  const channel = IMPACT_CHANNELS.find((item) => item === chosen) ?? refuse("channel", detected);
  // A Google Maps link is "other" now; a row already kept as Google Business Profile stays there.
  if (RETIRED_CHANNELS.includes(channel) && detected === "other") return channel;
  return detected !== "article" && detected !== channel && channel !== "other" ? refuse("channel", detected) : channel;
}

const relationshipOf = (value: unknown): ImpactRelationship => IMPACT_RELATIONSHIPS.find((item) => item === value) ?? refuse("original");

/** A Network post linked by hand: its live numbers, whatever hashtag it has. */
async function linkNetworkPost(work: Work, url: string, change: Pick<Decision, "inPublicReport" | "relationship" | "originalId">): Promise<string> {
  const { tx, project } = work;
  const postId = networkPostIdOf(url) ?? refuse("network_post");
  const [exists] = await tx.execute(sql`select 1 as one from club_posts where id = ${postId}`).then(rowList);
  if (!exists) refuse("network_post");
  const id = await writeDecision(work, { postId, publisher: "-", handle: "", title: "-", path: url }, { approval: "approved", featured: false, urlKey: urlKey(url) ?? refuse("url"), ...change });
  // Only a post anybody can see: a deleted one, or a hidden profile's, is not found here and undoes the row.
  const post = await livePost(work, postId);
  await tx
    .update(impactPublications)
    .set({ publisher: post.publisher, handle: post.handle, title: post.title, url: post.path })
    .where(and(eq(impactPublications.id, id), eq(impactPublications.projectId, project.id)));
  return id;
}

/** A raw query's rows: the two drivers hand them over differently. */
const rowList = (result: unknown): unknown[] => (Array.isArray(result) ? result : ((result as { rows?: unknown[] }).rows ?? []));

export type NewLinks = { publisher: string; handle?: string | null; channel?: string | null; relationship: string; original?: string | null; urls: string; inReport?: boolean };

/**
 * "Add links": one address per line. Links the project already has are
 * skipped; one that is not a public address stops the whole paste, so nobody
 * wonders which ones went in. Network posts bring their own name and numbers.
 */
export function addLinks(actor: Actor, projectId: string, input: NewLinks, executor: Executor = db, now: Date = new Date()): Promise<Answer<{ ids: string[]; skipped: number; secret: boolean; youtube: number; connected: ConnectedChannel[] }>> {
  return inProject(actor, projectId, "links added", executor, now, async (work) => {
    const words = String(input.urls ?? "").split(/\s+/).filter(Boolean);
    if (words.length === 0) refuse("url");
    if (words.length > LINKS_PER_PASTE) refuse("too_many");
    const relationship = relationshipOf(input.relationship);
    const rows = await rowsOf(work);
    const known = new Set<string | null>(rows.flatMap((row) => [urlKey(row.url), row.networkPostId]));
    // A post that waits or was hidden may be linked by hand: that approves it.
    const open = new Set(rows.filter((row) => row.networkPostId && row.approval !== "approved").map((row) => row.networkPostId));
    const links: { url: string; key: string; channel: ImpactChannel }[] = [];
    let skipped = 0;
    let secret = false;
    for (const word of words) {
      const link = keptLink(word) ?? refuse("url", word.slice(0, 120));
      const key = urlKey(link.url) ?? refuse("url", word.slice(0, 120));
      const channel = channelFor(link.url, input.channel);
      const post = channel === "network" ? (networkPostIdOf(link.url) ?? refuse("network_post", word.slice(0, 120))) : null;
      // A short link of a platform RepGet reads could never get its numbers: the full address is asked for.
      if (isConnectedChannel(channel) && isShortPostLink(link.url)) refuse("short_link", word.slice(0, 120));
      if (channel === "article" && relationship === "repost") refuse("article_repost");
      if (post ? known.has(post) && !open.has(post) : known.has(key)) {
        skipped += 1;
        continue;
      }
      known.add(post ?? key);
      open.delete(post);
      secret ||= link.secret;
      links.push({ url: link.url, key, channel });
    }
    if (links.length === 0) refuse("duplicate");
    const publisher = line(input.publisher, TEXT_MAX.publisher);
    if (!publisher && links.some((link) => link.channel !== "network")) refuse("publisher");
    await room(work, links.length);
    const originalId = relationship === "repost" ? await originalFor(work, rows, input.original, null) : null;
    const ids: string[] = [];
    for (const link of links) {
      if (link.channel === "network") {
        ids.push(await linkNetworkPost(work, link.url, { inPublicReport: input.inReport === true, relationship, originalId }));
        continue;
      }
      const [row] = await work.tx
        .insert(impactPublications)
        .values({
          projectId: work.project.id,
          channel: link.channel,
          relationship,
          publisher,
          handle: line(input.handle, TEXT_MAX.handle) || null,
          title: titleFromUrl(link.url),
          url: link.url,
          urlKey: link.key,
          originalId,
          recordedOn: utcDay(now),
          inPublicReport: input.inReport === true,
          addedBy: work.userId,
          // The rows of one paste keep its order.
          createdAt: new Date(now.getTime() + ids.length),
        })
        .returning({ id: impactPublications.id });
      ids.push(row.id);
    }
    return {
      ids,
      skipped,
      secret,
      youtube: links.filter((link) => link.channel === "youtube" && youtubeId(link.url)).length,
      // The connected platforms with links among them, asked right away.
      connected: [...new Set(links.map((link) => link.channel).filter(isConnectedChannel))],
    };
  });
}

export type RowFields = {
  url?: string | null;
  channel: string;
  publisher: string;
  handle?: string | null;
  title: string;
  relationship: string;
  original?: string | null;
  /** views, likes, comments, shares, saves as entered; empty is not known. */
  counts: readonly unknown[];
  recordedOn: string;
  evidence?: string | null;
  shareEvidence?: boolean;
  inReport: boolean;
  /** Only the form for articles has these; left out they stay as they are. */
  summary?: string | null;
  language?: string | null;
  credit?: boolean;
};

function evidenceFor(raw: string | null | undefined, projectId: string, pageKey: string | null): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const uploaded = EVIDENCE_PATH.exec(value);
  if (uploaded) return uploaded[1] === projectId ? value : refuse("evidence");
  const url = publicUrl(value);
  if (!url?.startsWith("https://")) return refuse("evidence");
  if (hasSecret(url)) refuse("evidence_secret");
  if (pageKey && urlKey(url) === pageKey) refuse("evidence_same");
  return url;
}

/** Adds a row, or saves one. `review`: the numbers or the link changed, so the evidence is private again until it is looked at. */
export function saveRow(actor: Actor, projectId: string, ref: RowRef | null, fields: RowFields, executor: Executor = db, now: Date = new Date()): Promise<Answer<{ id: string; review: boolean; secret: boolean }>> {
  return inProject(actor, projectId, ref ? "a publication saved" : "a publication added", executor, now, async (work) => {
    const { tx, project, userId } = work;
    const rows = await rowsOf(work);
    const row = ref ? findRow(rows, ref) : null;
    const relationship = relationshipOf(fields.relationship);
    const inPublicReport = fields.inReport === true;
    const hasReposts = Boolean(row?.recordId) && rows.some((item) => item.originalId === row?.recordId);
    if (relationship === "repost" && hasReposts) refuse("has_reposts");

    if (row?.networkPostId) {
      const post = await livePost(work, row.networkPostId);
      const originalId = relationship === "repost" ? await originalFor(work, rows, fields.original, row) : null;
      // Saving a post that waits is the owner's yes to it.
      return { id: await writeDecision(work, post, decisionOf(post, { approval: "approved", inPublicReport, relationship, originalId })), review: false, secret: false };
    }

    const link = fields.url?.trim() ? (keptLink(fields.url) ?? refuse("url")) : null;
    // A row may stay without an address only when it never had one (a sample's).
    if (!link && !(row && !row.url)) refuse("url");
    const key = link ? urlKey(link.url) : null;
    const channel = link ? channelFor(link.url, fields.channel) : (IMPACT_CHANNELS.find((item) => item === fields.channel) ?? refuse("channel"));
    if (channel === "article" && relationship === "repost") refuse("article_repost");
    if (channel === "article" && hasReposts) refuse("has_reposts");
    // A new or changed short link of a platform RepGet reads (addLinks); a row saved with one before keeps it.
    if (link && isConnectedChannel(channel) && isShortPostLink(link.url) && (!row || urlKey(row.url) !== key)) refuse("short_link", link.url.slice(0, 120));

    if (link && channel === "network") {
      const postId = networkPostIdOf(link.url) ?? refuse("network_post");
      if (rows.some((item) => item.networkPostId === postId && item.approval === "approved")) refuse("duplicate");
      const originalId = relationship === "repost" ? await originalFor(work, rows, fields.original, row) : null;
      if (!row) await room(work, 1);
      const id = await linkNetworkPost(work, link.url, { inPublicReport, relationship, originalId });
      if (row?.recordId) {
        // The row it was: the Network post takes its place, also as the original of its reposts.
        await tx.update(impactPublications).set({ originalId: id }).where(eq(impactPublications.originalId, row.recordId));
        await tx.delete(impactPublications).where(eq(impactPublications.id, row.recordId));
      }
      return { id, review: false, secret: link.secret };
    }

    if (key && rows.some((item) => item !== row && urlKey(item.url) === key)) refuse("duplicate");
    const originalId = relationship === "repost" ? await originalFor(work, rows, fields.original, row) : null;
    // The row form no longer asks for them (Daniel, 22 Dec 2026): the row's own, else the project's brand and a title from the address.
    const publisher = line(fields.publisher, TEXT_MAX.publisher) || row?.publisher || line(project.preparedBy, TEXT_MAX.publisher) || refuse("publisher");
    const title = line(fields.title, TEXT_MAX.title) || row?.title || (link ? line(titleFromUrl(link.url), TEXT_MAX.title) : "") || refuse("title");
    const recordedOn = dayOf(fields.recordedOn, utcDay(now));
    const entered = METRICS.map((_, index) => countOf(fields.counts[index])) as Counts;
    const urlChanged = row !== null && urlKey(row.url) !== key;
    // YouTube counted views, likes and comments; a connected account what its platform always gives
    // (calc.ts CONNECTED_READS; the rest can be typed). Only they change those, until the link is another one.
    const counted = !urlChanged && ((row?.source === "youtube" && channel === "youtube") || (row?.source === "connected" && row.channel === channel && isConnectedChannel(channel))) ? row : null;
    const counts: Counts = counted ? (METRICS.map((_, index) => (sourceKeeps(counted.source, channel, index) ? counted.counts[index] : entered[index])) as Counts) : entered;
    const evidence = evidenceFor(fields.evidence, project.id, key);
    if (fields.shareEvidence && !evidence) refuse("evidence_missing");
    const review = Boolean(row && evidence && row.evidence === evidence && row.shareEvidence && (urlChanged || counts.some((value, index) => value !== row.counts[index])));
    const isArticle = channel === "article";
    const keepsBacklink = Boolean(row?.backlink) && isArticle && (relationship === "mention" || relationship === "placement");
    const values = {
      channel,
      relationship,
      publisher,
      handle: line(fields.handle, TEXT_MAX.handle) || null,
      title,
      url: link?.url ?? null,
      urlKey: key,
      originalId,
      views: counts[0],
      likes: counts[1],
      comments: counts[2],
      shares: counts[3],
      saves: counts[4],
      source: counted ? counted.source : "manual",
      evidenceUrl: evidence,
      shareEvidence: fields.shareEvidence === true && !review,
      // The day YouTube or a connected account was read stays with their numbers.
      recordedOn: counted ? counted.recordedOn : recordedOn,
      inPublicReport,
      approval: "approved",
      summary: !isArticle ? null : fields.summary !== undefined ? prose(fields.summary, TEXT_MAX.summary) || null : urlChanged ? null : (row?.summary ?? null),
      language: !isArticle ? null : fields.language !== undefined ? line(fields.language, 12).toUpperCase() || null : urlChanged ? null : (row?.language ?? null),
      directCredit: isArticle && (fields.credit ?? (!urlChanged && (row?.credit ?? false))),
      ...(keepsBacklink ? {} : { backlink: false, destinationUrl: null, trackedOn: null }),
      ...(urlChanged ? { workspaceClicks: 0, reportClicks: 0, checkedAt: null, importAskedAt: null } : {}),
    };
    if (row?.recordId) {
      await tx
        .update(impactPublications)
        .set(values)
        .where(and(eq(impactPublications.id, row.recordId), eq(impactPublications.projectId, project.id)));
      return { id: row.recordId, review, secret: link?.secret ?? false };
    }
    await room(work, 1);
    const [added] = await tx
      .insert(impactPublications)
      .values({ projectId: project.id, addedBy: userId, createdAt: now, ...values })
      .returning({ id: impactPublications.id });
    return { id: added.id, review: false, secret: link?.secret ?? false };
  });
}

/** "Public": in the report or not. Ticking a post that waits approves it. */
export function setInReport(actor: Actor, projectId: string, ref: RowRef, on: boolean, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, on ? "a publication put in the report" : "a publication taken out of the report", executor, now, async (work) => {
    const row = findRow(await rowsOf(work), ref);
    if (row.networkPostId) {
      const post = await livePost(work, row.networkPostId);
      await writeDecision(work, post, decisionOf(post, { approval: on ? "approved" : post.approval, inPublicReport: on }));
    } else if (row.recordId) {
      await work.tx
        .update(impactPublications)
        .set({ inPublicReport: on, ...(on ? { approval: "approved" } : {}) })
        .where(eq(impactPublications.id, row.recordId));
    }
    return {};
  });
}

/** "Clear selection": nothing is in the public report until it is ticked again. */
export function clearReport(actor: Actor, projectId: string, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "every publication taken out of the report", executor, now, async (work) => {
    // Own Network posts without a row count by themselves, so each needs one that says no.
    for (const post of await livePosts(work)) if (post.included && !post.recordId) await writeDecision(work, post, decisionOf(post, { inPublicReport: false }));
    await work.tx.update(impactPublications).set({ inPublicReport: false }).where(eq(impactPublications.projectId, work.project.id));
    return {};
  });
}

/** Removes a publication. A Network post is hidden instead: it stays on the Network and can be brought back. */
export function removeRow(actor: Actor, projectId: string, ref: RowRef, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "a publication removed", executor, now, async (work) => {
    const row = findRow(await rowsOf(work), ref);
    if (row.recordId) await work.tx.update(impactPublications).set({ originalId: null }).where(eq(impactPublications.originalId, row.recordId));
    if (row.networkPostId) {
      const post = await livePost(work, row.networkPostId);
      await writeDecision(work, post, decisionOf(post, { approval: "hidden", inPublicReport: false }));
    } else if (row.recordId) {
      await work.tx.delete(impactPublications).where(eq(impactPublications.id, row.recordId));
    }
    return {};
  });
}

/** "Feature" on an article: first in the list and in the press handout. */
export function featureRow(actor: Actor, projectId: string, recordId: string, on: boolean, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "a featured article changed", executor, now, async ({ tx, project }) => {
    if (!isId(recordId)) refuse("not_found");
    const done = await tx
      .update(impactPublications)
      .set({ featured: on })
      .where(and(eq(impactPublications.id, recordId), eq(impactPublications.projectId, project.id), eq(impactPublications.channel, "article")))
      .returning({ id: impactPublications.id });
    if (done.length === 0) refuse("not_found");
    return {};
  });
}

/* ------------------------------------------------------------------ */
/* Backlinks                                                           */
/* ------------------------------------------------------------------ */

export type TrackedArticle = { source: string; relationship: string; inReport?: boolean; title?: string | null; publisher?: string | null; target?: string | null };

const hostOf = (href: string) => new URL(href).hostname.replace(/^www\./, "");

/** "Track an article": a new mention, or one the project has already, marked as linking to it. Whether it really does is not checked. */
export function trackArticle(actor: Actor, projectId: string, input: TrackedArticle, executor: Executor = db, now: Date = new Date()): Promise<Answer<{ added: boolean; inReport: boolean; secret: boolean }>> {
  return inProject(actor, projectId, "an article tracked", executor, now, async (work) => {
    const link = keptLink(input.source) ?? refuse("url");
    const target = input.target?.trim() ? (keptLink(input.target) ?? refuse("target")) : null;
    if (channelOf(link.url) !== "article") refuse("not_article");
    const key = urlKey(link.url) ?? refuse("url");
    if (target && urlKey(target.url) === key) refuse("target_same");
    const prior = (await rowsOf(work)).find((row) => urlKey(row.url) === key);
    if (prior?.backlink) refuse("tracked");
    if (prior && (prior.channel !== "article" || !["mention", "placement"].includes(prior.relationship))) refuse("in_tables");
    const tracked = { backlink: true, trackedOn: utcDay(now), destinationUrl: target?.url ?? null };
    const secret = link.secret || (target?.secret ?? false);
    if (prior?.recordId) {
      await work.tx
        .update(impactPublications)
        .set({ ...tracked, ...(input.inReport ? { inPublicReport: true } : {}) })
        .where(eq(impactPublications.id, prior.recordId));
      return { added: false, inReport: prior.inReport || input.inReport === true, secret };
    }
    await room(work, 1);
    await work.tx.insert(impactPublications).values({
      projectId: work.project.id,
      channel: "article",
      relationship: input.relationship === "placement" ? "placement" : "mention",
      publisher: line(input.publisher, TEXT_MAX.publisher) || hostOf(link.url),
      title: line(input.title, TEXT_MAX.title) || titleFromUrl(link.url),
      url: link.url,
      urlKey: key,
      recordedOn: utcDay(now),
      inPublicReport: input.inReport === true,
      addedBy: work.userId,
      createdAt: now,
      ...tracked,
    });
    return { added: true, inReport: input.inReport === true, secret };
  });
}

export type BriefFields = { kind: string; title: string; audience: string; targetUrl: string; body: string; sources: readonly string[]; checked?: boolean };

/** A publisher brief. It is a text to send by hand: nothing is sent and no link is looked up. */
export function saveBrief(actor: Actor, projectId: string, briefId: string | null, fields: BriefFields, executor: Executor = db, now: Date = new Date()): Promise<Answer<{ id: string }>> {
  return inProject(actor, projectId, "a publisher brief saved", executor, now, async (work) => {
    const { tx, project } = work;
    const kind = IMPACT_BRIEF_KINDS.find((item) => item === fields.kind) ?? refuse("brief");
    const articles = (await rowsOf(work)).filter((row) => row.channel === "article" && row.relationship === "mention");
    const sources = articles.filter((row) => row.recordId && fields.sources.includes(row.recordId)).map((row) => row.recordId as string);
    const target = keptLink(fields.targetUrl) ?? refuse("target");
    if (articles.some((row) => urlKey(row.url) === urlKey(target.url))) refuse("target_same");
    if (kind === "follow_up" && (fields.checked !== true || sources.length !== 1)) refuse("follow_up");
    const values = {
      kind,
      title: line(fields.title, TEXT_MAX.title) || refuse("brief"),
      audience: line(fields.audience, TEXT_MAX.audience) || refuse("brief"),
      targetUrl: target.url,
      body: prose(fields.body, TEXT_MAX.body) || refuse("brief"),
      sources,
    };
    if (briefId) {
      const [current] = isId(briefId)
        ? await tx
            .select()
            .from(impactBriefs)
            .where(and(eq(impactBriefs.id, briefId), eq(impactBriefs.projectId, project.id)))
            .limit(1)
        : [];
      if (!current) return refuse("not_found");
      // A changed brief is a draft again, unless it is reported live.
      await tx
        .update(impactBriefs)
        .set({ ...values, stage: current.liveUrl ? "recorded" : "draft" })
        .where(eq(impactBriefs.id, current.id));
      return { id: current.id };
    }
    const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(impactBriefs).where(eq(impactBriefs.projectId, project.id));
    if (Number(count?.n ?? 0) >= BRIEFS_MAX) refuse("project_full");
    const [row] = await tx
      .insert(impactBriefs)
      .values({ projectId: project.id, createdAt: now, ...values })
      .returning({ id: impactBriefs.id });
    return { id: row.id };
  });
}

export function readyBrief(actor: Actor, projectId: string, briefId: string, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "a publisher brief marked ready", executor, now, async ({ tx, project }) => {
    if (!isId(briefId)) refuse("not_found");
    const done = await tx
      .update(impactBriefs)
      .set({ stage: "ready" })
      .where(and(eq(impactBriefs.id, briefId), eq(impactBriefs.projectId, project.id), eq(impactBriefs.stage, "draft")))
      .returning({ id: impactBriefs.id });
    if (done.length === 0) refuse("not_found");
    return {};
  });
}

export function deleteBrief(actor: Actor, projectId: string, briefId: string, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "a publisher brief removed", executor, now, async ({ tx, project }) => {
    if (!isId(briefId)) refuse("not_found");
    await tx.delete(impactBriefs).where(and(eq(impactBriefs.id, briefId), eq(impactBriefs.projectId, project.id)));
    return {};
  });
}

/** "Record publication": its owner says a brief is online. A new article comes in as a partner placement, private; a follow-up marks the article it was about. */
export function recordBrief(actor: Actor, projectId: string, briefId: string, rawUrl: string, executor: Executor = db, now: Date = new Date()): Promise<Answer> {
  return inProject(actor, projectId, "a published brief recorded", executor, now, async (work) => {
    const { tx, project } = work;
    const briefs = await tx.select().from(impactBriefs).where(eq(impactBriefs.projectId, project.id));
    const brief = briefs.find((item) => item.id === briefId && item.stage === "ready") ?? refuse("not_found");
    const link = keptLink(rawUrl) ?? refuse("url");
    const key = urlKey(link.url) ?? refuse("url");
    if (key === urlKey(brief.targetUrl) || briefs.some((item) => item.liveUrl && urlKey(item.liveUrl) === key)) refuse("live_url");
    if (channelOf(link.url) !== "article") refuse("not_article");
    const tracked = { backlink: true, trackedOn: utcDay(now), destinationUrl: brief.targetUrl };
    const known = (await rowsOf(work)).find((row) => urlKey(row.url) === key);
    if (brief.kind === "follow_up") {
      if (!known?.recordId || !brief.sources.includes(known.recordId)) return refuse("follow_up");
      await tx.update(impactPublications).set(tracked).where(eq(impactPublications.id, known.recordId));
    } else {
      if (known) refuse("duplicate");
      await room(work, 1);
      await tx.insert(impactPublications).values({
        projectId: project.id,
        channel: "article",
        relationship: "placement",
        publisher: hostOf(link.url),
        title: brief.title,
        url: link.url,
        urlKey: key,
        recordedOn: utcDay(now),
        addedBy: work.userId,
        createdAt: now,
        ...tracked,
      });
    }
    await tx.update(impactBriefs).set({ stage: "recorded", liveUrl: link.url }).where(eq(impactBriefs.id, brief.id));
    return {};
  });
}

/* ------------------------------------------------------------------ */
/* Clicks                                                              */
/* ------------------------------------------------------------------ */

/**
 * An article was opened from the dashboard or from the public report. From
 * the report only what the report shows can be counted; from the dashboard
 * only for its own people.
 */
export async function countArticleClick(input: { recordId: string; from: "workspace" | "report"; actor: Actor | null }, executor: Executor = db): Promise<boolean> {
  if (!isId(input.recordId)) return false;
  const report = input.from === "report";
  if (!report) {
    const [row] = await executor.select({ projectId: impactPublications.projectId }).from(impactPublications).where(eq(impactPublications.id, input.recordId)).limit(1);
    if (!row || !input.actor || !(await actorProject(input.actor, row.projectId, executor))) return false;
  }
  const open = executor
    .select({ id: impactProjects.id })
    .from(impactProjects)
    .where(and(eq(impactProjects.visibility, "public"), isNull(impactProjects.removedAt)));
  const done = await executor
    .update(impactPublications)
    .set(report ? { reportClicks: sql`${impactPublications.reportClicks} + 1` } : { workspaceClicks: sql`${impactPublications.workspaceClicks} + 1` })
    .where(
      and(
        eq(impactPublications.id, input.recordId),
        eq(impactPublications.channel, "article"),
        isNotNull(impactPublications.url),
        report ? and(eq(impactPublications.approval, "approved"), eq(impactPublications.inPublicReport, true), inArray(impactPublications.projectId, open)) : undefined,
      ),
    )
    .returning({ id: impactPublications.id });
  return done.length > 0;
}
