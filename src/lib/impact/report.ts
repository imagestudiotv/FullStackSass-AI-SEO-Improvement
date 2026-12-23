import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/lib/db";
import { impactProjects, impactPublications, impactSnapshots, member } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { socialOf, total, type ReportRow } from "./calc";
import { trendOf, type TrendPoint } from "./chart";
import { IMPACT_LIST_PAGE_SIZE, SLUG_PATTERN, type ImpactApproval, type ImpactChannel, type ImpactRelationship, type ImpactSource } from "./config";
import { coverOf, evidenceOf, networkPostIdOf, publicUrl } from "./links";
import { publicRowsOf, type ManageRow } from "./manage-types";
import { projectNetworkPosts } from "./network-posts";
import { isMissingImpactSchema } from "./schema-missing";

/**
 * Reading a project as a report (docs/impact.md). What leaves this file for
 * a page is what anybody may see: approved publications that are in the
 * public report, evidence only where the owner shares it, and no ids of
 * people or workspaces.
 */

const utcDay = (at: Date) => at.toISOString().slice(0, 10);

type ProjectRow = typeof impactProjects.$inferSelect;

type RowScope = Pick<ProjectRow, "id" | "organizationId" | "networkTopic" | "isSample">;

/**
 * Every publication of a project, for its own people: entered ones in the
 * order they were added, then its Network posts, oldest first. The public
 * report is cut out of these (publicRowsOf), so the two cannot disagree.
 */
export async function projectRows(project: RowScope, executor: Executor = db, now: Date = new Date()): Promise<ManageRow[]> {
  const [records, posts] = await Promise.all([
    executor.select().from(impactPublications).where(eq(impactPublications.projectId, project.id)).orderBy(asc(impactPublications.createdAt), asc(impactPublications.id)),
    // A sample's numbers are made up as a whole; real posts under the same hashtag do not belong in it.
    project.isSample ? Promise.resolve([]) : projectNetworkPosts({ projectId: project.id, organizationId: project.organizationId, topic: project.networkTopic }, executor, now),
  ]);
  const titles = new Map(records.map((row) => [row.id, row.title]));
  for (const post of posts) if (post.recordId) titles.set(post.recordId, post.title);
  const original = (id: string | null) => (id ? (titles.get(id) ?? null) : null);
  // A post linked by hand that its hashtag also finds is one publication: the live one, or none when the owner hid it.
  const collected = new Set(posts.filter((post) => post.approval !== "pending").map((post) => post.postId));
  const rows = records
    .filter((row) => !row.networkPostId && !collected.has(networkPostIdOf(row.url) ?? ""))
    .map((row): ManageRow => {
      const evidence = evidenceOf(row.evidenceUrl);
      return {
        id: row.id,
        channel: row.channel as ImpactChannel,
        relationship: row.relationship as ImpactRelationship,
        publisher: row.publisher,
        handle: row.handle,
        title: row.title,
        url: publicUrl(row.url),
        evidenceUrl: row.shareEvidence ? evidence : null,
        recordedOn: row.recordedOn,
        counts: [row.views, row.likes, row.comments, row.shares, row.saves],
        source: row.source as ImpactSource,
        backlink: row.backlink,
        credit: row.directCredit,
        summary: row.summary,
        original: original(row.originalId),
        recordId: row.id,
        networkPostId: null,
        own: false,
        approval: row.approval as ImpactApproval,
        inReport: row.inPublicReport,
        evidence,
        shareEvidence: row.shareEvidence,
        originalId: row.originalId,
        featured: row.featured,
        destinationUrl: publicUrl(row.destinationUrl),
        trackedOn: row.trackedOn,
        language: row.language,
        workspaceClicks: row.workspaceClicks,
        reportClicks: row.reportClicks,
        checkedAt: row.checkedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        suggestedAt: row.suggestedAt?.toISOString() ?? null,
        suggesterEmail: row.suggesterEmail,
      };
    });
  const network = posts.toReversed().map(
    (post): ManageRow => ({
      id: post.postId,
      channel: "network",
      relationship: post.relationship,
      publisher: post.publisher,
      handle: post.handle,
      title: post.title,
      url: post.path,
      evidenceUrl: null,
      recordedOn: utcDay(now),
      counts: post.counts,
      source: "automatic",
      backlink: false,
      credit: false,
      summary: null,
      original: original(post.originalId),
      recordId: post.recordId,
      networkPostId: post.postId,
      own: post.own,
      approval: post.approval,
      inReport: post.included,
      evidence: null,
      shareEvidence: false,
      originalId: post.originalId,
      featured: false,
      destinationUrl: null,
      trackedOn: null,
      language: null,
      workspaceClicks: 0,
      reportClicks: 0,
      checkedAt: null,
      createdAt: post.createdAt.toISOString(),
    }),
  );
  return [...rows, ...network];
}

/** The rows of a project's public report. */
export async function publicRows(project: RowScope, executor: Executor = db, now: Date = new Date()): Promise<ReportRow[]> {
  return publicRowsOf(await projectRows(project, executor, now));
}

export type PublicReport = {
  slug: string;
  name: string;
  subtitle: string | null;
  preparedBy: string;
  reference: string;
  coverUrl: string | null;
  topic: string | null;
  sample: boolean;
  /** The day the report shows: today, or a sample's last day. */
  date: string;
  rows: ReportRow[];
  trend: TrendPoint[];
  /** Not public: shown only to its own people and administrators, before they publish it. */
  ownerOnly?: true;
};

/** A public project's report by its address; null for an unknown, private or taken-down one: the reader cannot tell which. */
export async function readPublicReport(slug: string, executor: Executor = db, now: Date = new Date()): Promise<PublicReport | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const [project] = await executor
    .select()
    .from(impactProjects)
    .where(and(eq(impactProjects.slug, slug), eq(impactProjects.visibility, "public"), isNull(impactProjects.removedAt)))
    .limit(1);
  return project ? reportOf(project, executor, now) : null;
}

/** A report that is not public, for a member of its workspace or an administrator ("Preview"); null for everybody else. */
export async function readOwnReport(slug: string, reader: { userId: string; admin: boolean }, executor: Executor = db, now: Date = new Date()): Promise<PublicReport | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const [project] = await executor.select().from(impactProjects).where(eq(impactProjects.slug, slug)).limit(1);
  if (!project) return null;
  if (!reader.admin) {
    const [own] = await executor.select({ id: member.id }).from(member).where(and(eq(member.organizationId, project.organizationId), eq(member.userId, reader.userId))).limit(1);
    if (!own) return null;
  }
  return { ...(await reportOf(project, executor, now)), ownerOnly: true };
}

async function reportOf(project: ProjectRow, executor: Executor, now: Date): Promise<PublicReport> {
  const rows = await publicRows(project, executor, now);
  return {
    slug: project.slug,
    name: project.name,
    subtitle: project.subtitle,
    preparedBy: project.preparedBy,
    reference: project.reportReference,
    coverUrl: coverOf(project.coverUrl),
    topic: project.networkTopic,
    sample: project.isSample,
    ...(await trendFor(project, rows, executor, now)),
    rows,
  };
}

/** The stored days of "Social views over time" with today's number at the end, and the day the report shows. */
export async function trendFor(project: Pick<ProjectRow, "id" | "isSample">, rows: readonly ReportRow[], executor: Executor = db, now: Date = new Date()): Promise<{ date: string; trend: TrendPoint[] }> {
  const snapshots = await executor
    .select({ day: impactSnapshots.day, views: impactSnapshots.views })
    .from(impactSnapshots)
    .where(eq(impactSnapshots.projectId, project.id))
    .orderBy(asc(impactSnapshots.day));
  const today = utcDay(now);
  const views = total(socialOf(rows), 0);
  return {
    date: project.isSample ? (snapshots.at(-1)?.day ?? today) : today,
    trend: trendOf(snapshots, project.isSample || views === null ? null : { day: today, views }),
  };
}

/**
 * readPublicReport once per request (the page and its metadata both ask);
 * null too before migration 0130. A report that is not public opens for its
 * own people and administrators, marked `ownerOnly`.
 */
export const publicReport = cache(async (slug: string): Promise<PublicReport | null> => {
  try {
    const open = await readPublicReport(slug);
    if (open) return open;
    // Loaded here only: the daily job reads reports too and has no session.
    const [{ getSession }, { isAdmin }] = await Promise.all([import("@/lib/auth-guard"), import("@/lib/admin/guard")]);
    const user = (await getSession())?.user;
    return user ? await readOwnReport(slug, { userId: user.id, admin: await isAdmin() }) : null;
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return null;
  }
});

export type ImpactCard = {
  slug: string;
  name: string;
  subtitle: string | null;
  preparedBy: string;
  coverUrl: string | null;
  sample: boolean;
  /** The last stored day's totals; null before the first one. */
  numbers: { day: string; views: number | null; interactions: number | null; posts: number; articles: number } | null;
};

/** The public projects for /network/impact, the featured ones first, then the newest, with their last stored totals (one query, whatever their size). */
export async function listPublicImpact(page = 1, executor: Executor = db): Promise<{ cards: ImpactCard[]; total: number }> {
  const open = and(eq(impactProjects.visibility, "public"), isNull(impactProjects.removedAt));
  try {
    const [[count], projects] = await Promise.all([
      executor.select({ n: sql<number>`count(*)::int` }).from(impactProjects).where(open),
      executor
        .select()
        .from(impactProjects)
        .where(open)
        .orderBy(desc(impactProjects.featured), sql`${impactProjects.publishedAt} desc nulls last`, desc(impactProjects.createdAt), desc(impactProjects.id))
        .limit(IMPACT_LIST_PAGE_SIZE)
        .offset((Math.max(1, page) - 1) * IMPACT_LIST_PAGE_SIZE),
    ]);
    const ids = projects.map((project) => project.id);
    const last = ids.length
      ? await executor.selectDistinctOn([impactSnapshots.projectId]).from(impactSnapshots).where(inArray(impactSnapshots.projectId, ids)).orderBy(impactSnapshots.projectId, desc(impactSnapshots.day))
      : [];
    const byProject = new Map(last.map((row) => [row.projectId, row]));
    return {
      total: Number(count?.n ?? 0),
      cards: projects.map((project) => {
        const row = byProject.get(project.id);
        const known = row ? [row.likes, row.comments, row.shares, row.saves].filter((value): value is number => value !== null) : [];
        return {
          slug: project.slug,
          name: project.name,
          subtitle: project.subtitle,
          preparedBy: project.preparedBy,
          coverUrl: coverOf(project.coverUrl),
          sample: project.isSample,
          numbers: row ? { day: row.day, views: row.views, interactions: known.length ? known.reduce((sum, value) => sum + value, 0) : null, posts: row.posts, articles: row.articles } : null,
        };
      }),
    };
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return { cards: [], total: 0 };
  }
}

/** Whether readers may open an uploaded screenshot: it belongs to a row the public report shows with its evidence. */
export async function isSharedEvidence(projectId: string, path: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: impactPublications.id })
    .from(impactPublications)
    .innerJoin(impactProjects, eq(impactProjects.id, impactPublications.projectId))
    .where(
      and(
        eq(impactPublications.projectId, projectId),
        eq(impactPublications.evidenceUrl, path),
        eq(impactPublications.shareEvidence, true),
        eq(impactPublications.approval, "approved"),
        eq(impactPublications.inPublicReport, true),
        eq(impactProjects.visibility, "public"),
        isNull(impactProjects.removedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
