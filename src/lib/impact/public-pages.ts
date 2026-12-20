import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { cache } from "react";

import { createAuthRateLimitStorage } from "@/lib/auth/rate-limit-store";
import { listedProfileSql } from "@/lib/club/listing";
import { db } from "@/lib/db";
import { blogProfiles, clubProfiles, impactProjects, impactPublications, member } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { articlesOf, externalOf, socialOf, type ReportRow } from "./calc";
import { coverOf } from "./links";
import { SAMPLE_SLUG } from "./page-links";
import { portfolioProfile, type PortfolioProfile } from "./portfolio-rules";
import { publicReport, publicRows, readPublicReport, type PublicReport } from "./report";
import { SAMPLE_REFERENCE, SAMPLE_REPORT } from "./sample-report";
import { isMissingImpactSchema } from "./schema-missing";

/**
 * What the pages around a report read (docs/impact.md, "The public pages"):
 * portfolios, "Check a report" and the sitemap. Like ./report.ts: only
 * public projects, and an unknown, private or taken-down one all give the
 * same answer.
 */

const openProject = and(eq(impactProjects.visibility, "public"), isNull(impactProjects.removedAt));

/** A report by its address; "sample" is the built-in one. */
export async function reportForPage(slug: string): Promise<PublicReport | null> {
  return slug === SAMPLE_SLUG ? SAMPLE_REPORT : publicReport(slug);
}

/** How long a portfolio's page is: each project on it is counted live. */
export const PORTFOLIO_PAGE_SIZE = 6;
/** "Selected coverage" shows at most this many articles. */
const COVERAGE_MAX = 12;

type Profile = PortfolioProfile & { description: string | null; logoUrl: string | null };

const profileColumns = { id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, description: clubProfiles.description, logoUrl: clubProfiles.logoUrl };
const shownProfile = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);

/** The Network profiles of some workspaces: each workspace's own, and RepGet's own profiles whose account owns it (as in ./network-posts.ts). */
async function workspaceProfiles(organizationIds: string[], executor: Executor): Promise<Map<string, Profile[]>> {
  const found = new Map<string, Profile[]>(organizationIds.map((id) => [id, []]));
  if (organizationIds.length === 0) return found;
  const [direct, team] = await Promise.all([
    executor
      .select({ ...profileColumns, workspace: sql<string>`${clubProfiles.organizationId}` })
      .from(clubProfiles)
      .where(and(shownProfile, inArray(clubProfiles.organizationId, organizationIds)))
      .orderBy(asc(clubProfiles.createdAt)),
    executor
      .select({ ...profileColumns, workspace: member.organizationId })
      .from(clubProfiles)
      .innerJoin(blogProfiles, eq(blogProfiles.id, clubProfiles.blogProfileId))
      .innerJoin(member, and(eq(member.userId, blogProfiles.ownerUserId), eq(member.role, "owner")))
      .where(and(shownProfile, inArray(member.organizationId, organizationIds)))
      .orderBy(asc(clubProfiles.createdAt)),
  ]);
  for (const { workspace, ...profile } of [...direct, ...team]) {
    const list = found.get(workspace);
    if (list && !list.some((known) => known.id === profile.id)) list.push(profile);
  }
  return found;
}

/** The workspaces a profile can speak for: the same two ties, read from the profile's side. */
async function workspacesOf(handle: string, executor: Executor): Promise<{ profile: Profile; organizationIds: string[] } | null> {
  const [row] = await executor
    .select({ ...profileColumns, organizationId: clubProfiles.organizationId, ownerUserId: blogProfiles.ownerUserId })
    .from(clubProfiles)
    .leftJoin(blogProfiles, eq(blogProfiles.id, clubProfiles.blogProfileId))
    .where(and(shownProfile, eq(clubProfiles.handle, handle)))
    .limit(1);
  if (!row) return null;
  const { organizationId, ownerUserId, ...profile } = row;
  const owned = ownerUserId ? await executor.select({ id: member.organizationId }).from(member).where(and(eq(member.userId, ownerUserId), eq(member.role, "owner"))) : [];
  return { profile, organizationIds: [...new Set([organizationId, ...owned.map((workspace) => workspace.id)].filter((id): id is string => Boolean(id)))] };
}

/** The portfolio a public project is in, for the bar on its report; null when it is in none. */
export async function portfolioHandleOf(slug: string, executor: Executor = db): Promise<string | null> {
  try {
    const [project] = await executor
      .select({ organizationId: impactProjects.organizationId, preparedBy: impactProjects.preparedBy })
      .from(impactProjects)
      .where(and(openProject, eq(impactProjects.slug, slug)))
      .limit(1);
    if (!project) return null;
    const profiles = await workspaceProfiles([project.organizationId], executor);
    return portfolioProfile(project.preparedBy, profiles.get(project.organizationId) ?? [])?.handle ?? null;
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return null;
  }
}

export type PortfolioProject = {
  slug: string;
  name: string;
  subtitle: string | null;
  preparedBy: string;
  coverUrl: string | null;
  sample: boolean;
  featured: boolean;
  posts: number;
  external: number;
  articles: number;
};

export type Portfolio = {
  name: string;
  /** The Network profile; null for the sample. */
  handle: string | null;
  description: string | null;
  projects: PortfolioProject[];
  total: number;
  /** "Selected coverage": the articles the owner marked as featured, or all of them while none is. */
  coverage: ReportRow[];
};

const countsOf = (rows: ReportRow[]) => ({ posts: socialOf(rows).length, external: externalOf(rows).length, articles: articlesOf(rows).length });

/** One business's public projects, featured first, then the newest. Null without a listed profile or without a public project. */
export async function readPortfolio(handle: string, page = 1, executor: Executor = db, now: Date = new Date()): Promise<Portfolio | null> {
  const owner = await workspacesOf(handle.toLowerCase(), executor);
  if (!owner || owner.organizationIds.length === 0) return null;
  const [projects, profiles] = await Promise.all([
    executor
      .select()
      .from(impactProjects)
      .where(and(openProject, inArray(impactProjects.organizationId, owner.organizationIds)))
      .orderBy(desc(impactProjects.featured), sql`${impactProjects.publishedAt} desc nulls last`, desc(impactProjects.createdAt), desc(impactProjects.id)),
    workspaceProfiles(owner.organizationIds, executor),
  ]);
  const own = projects.filter((project) => portfolioProfile(project.preparedBy, profiles.get(project.organizationId) ?? [])?.id === owner.profile.id);
  if (own.length === 0) return null;
  const start = (Math.max(1, page) - 1) * PORTFOLIO_PAGE_SIZE;
  const shown = own.slice(start, start + PORTFOLIO_PAGE_SIZE);
  const ids = shown.map((project) => project.id);
  const [rows, marked] = await Promise.all([
    Promise.all(shown.map((project) => publicRows(project, executor, now))),
    ids.length
      ? executor
          .select({ id: impactPublications.id })
          .from(impactPublications)
          .where(and(inArray(impactPublications.projectId, ids), eq(impactPublications.channel, "article"), eq(impactPublications.featured, true)))
      : Promise.resolve([]),
  ]);
  const featured = new Set(marked.map((row) => row.id));
  const articles = rows.flatMap(articlesOf);
  const chosen = articles.filter((row) => featured.has(row.id));
  return {
    name: owner.profile.businessName,
    handle: owner.profile.handle,
    description: owner.profile.description,
    projects: shown.map((project, index) => ({
      slug: project.slug,
      name: project.name,
      subtitle: project.subtitle,
      preparedBy: project.preparedBy,
      coverUrl: coverOf(project.coverUrl),
      sample: project.isSample,
      featured: project.featured,
      ...countsOf(rows[index]),
    })),
    total: own.length,
    // One article can be in two projects: shown once.
    coverage: (chosen.length ? chosen : articles).filter((row, index, all) => !row.url || all.findIndex((other) => other.url === row.url) === index).slice(0, COVERAGE_MAX),
  };
}

/** readPortfolio once per request (the page and its metadata both ask); null too before migration 0130. */
export const portfolio = cache(async (handle: string, page: number): Promise<Portfolio | null> => {
  try {
    return await readPortfolio(handle, page);
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return null;
  }
});

/** The sample's portfolio: one project, from the built-in data. */
export function samplePortfolio(name: string): Portfolio {
  const { slug, subtitle, preparedBy, coverUrl, rows } = SAMPLE_REPORT;
  return { name, handle: null, description: null, projects: [{ slug, name: SAMPLE_REPORT.name, subtitle, preparedBy, coverUrl, sample: true, featured: true, ...countsOf(rows) }], total: 1, coverage: articlesOf(rows) };
}

/** A reference as printed: "RGI-HORA-2026", "rgi hora 2026" -> the same. "" when it cannot be one. */
export function cleanReference(raw: string): string {
  const value = raw.trim().toUpperCase().replace(/[\s_–—]+/g, "-");
  return /^[A-Z0-9](?:[A-Z0-9-]{0,58}[A-Z0-9])?$/.test(value) ? value : "";
}

/** The public report with this reference; null for an unknown, private or taken-down one: the reader cannot tell which. */
export async function findByReference(raw: string, executor: Executor = db, now: Date = new Date()): Promise<PublicReport | null> {
  const reference = cleanReference(raw);
  if (!reference) return null;
  if (reference === SAMPLE_REFERENCE) return SAMPLE_REPORT;
  const [project] = await executor
    .select({ slug: impactProjects.slug })
    .from(impactProjects)
    .where(and(openProject, sql`upper(${impactProjects.reportReference}) = ${reference}`))
    .limit(1);
  return project ? readPublicReport(project.slug, executor, now) : null;
}

/** "Check a report": lookups per visitor and hour. Enough for a client with a folder of reports, too few to guess references. */
export const CHECKS_PER_HOUR = 30;

export type CheckResult = { state: "found"; report: PublicReport } | { state: "missing" | "limited" | "unavailable" };

/** One lookup for one visitor (`visitor`: lib/visitor-key.ts). The limit counts before the answer, and when it cannot count there is no answer. */
export async function checkReference(raw: string, visitor: string, executor: Executor = db, now: Date = new Date()): Promise<CheckResult> {
  try {
    const { allowed } = await createAuthRateLimitStorage(executor as typeof db).consume(`impact-check:${visitor}`, { window: 3600, max: CHECKS_PER_HOUR });
    if (!allowed) return { state: "limited" };
    const report = await findByReference(raw, executor, now);
    return report ? { state: "found", report } : { state: "missing" };
  } catch (error) {
    console.error("[impact] a reference could not be checked", error);
    return { state: "unavailable" };
  }
}

/** What the sitemap lists of RepGet Impact while it is open: real public reports and the portfolios they are in. */
export async function impactSitemap(executor: Executor = db): Promise<{ reports: { slug: string; updatedAt: Date }[]; portfolios: { handle: string; updatedAt: Date }[] }> {
  try {
    const projects = await executor
      .select({ slug: impactProjects.slug, organizationId: impactProjects.organizationId, preparedBy: impactProjects.preparedBy, updatedAt: impactProjects.updatedAt })
      .from(impactProjects)
      .where(and(openProject, eq(impactProjects.isSample, false)))
      .orderBy(asc(impactProjects.createdAt), asc(impactProjects.id));
    const profiles = await workspaceProfiles([...new Set(projects.map((project) => project.organizationId))], executor);
    const portfolios = new Map<string, Date>();
    for (const project of projects) {
      const handle = portfolioProfile(project.preparedBy, profiles.get(project.organizationId) ?? [])?.handle;
      if (handle && project.updatedAt > (portfolios.get(handle) ?? new Date(0))) portfolios.set(handle, project.updatedAt);
    }
    return { reports: projects.map(({ slug, updatedAt }) => ({ slug, updatedAt })), portfolios: [...portfolios].map(([handle, updatedAt]) => ({ handle, updatedAt })) };
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return { reports: [], portfolios: [] };
  }
}
