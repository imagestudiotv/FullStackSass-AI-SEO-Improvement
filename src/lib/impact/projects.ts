import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { cleanTopic } from "@/lib/club/shell-rules";
import { db } from "@/lib/db";
import { impactProjects, impactPublications, member } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { IMPACT_RELATIONSHIPS, type ImpactRelationship } from "./config";
import { coverOf, referenceBase, slugBase } from "./links";
import { projectNetworkPosts } from "./network-posts";

/**
 * Changing a project (docs/impact.md, "Who may do what"). Every function
 * asks for the person and checks that they are a member of the project's
 * workspace; somebody else's project answers "not_found", as an unknown one
 * does. The dashboard (round 2) calls these; nothing on the site does yet.
 */

async function isMember(userId: string, organizationId: string, executor: Executor): Promise<boolean> {
  const [row] = await executor.select({ id: member.id }).from(member).where(and(eq(member.userId, userId), eq(member.organizationId, organizationId))).limit(1);
  return Boolean(row);
}

/** The project when this person may work on it; null otherwise. */
export async function managedProject(userId: string, projectId: string, executor: Executor = db): Promise<typeof impactProjects.$inferSelect | null> {
  const [row] = await executor
    .select({ project: impactProjects })
    .from(impactProjects)
    .innerJoin(member, and(eq(member.organizationId, impactProjects.organizationId), eq(member.userId, userId)))
    .where(eq(impactProjects.id, projectId))
    .limit(1);
  return row?.project ?? null;
}

export type NewProject = { name: string; preparedBy: string; subtitle?: string | null; networkTopic?: string | null; coverUrl?: string | null; periodStart?: string | null; periodEnd?: string | null };

const clean = (value: string | null | undefined) => String(value ?? "").replace(/\s+/g, " ").trim();

/** A new, private project. Its address and its reference come from its name; taken ones get a number. */
export async function createImpactProject(
  input: { userId: string; organizationId: string; project: NewProject; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string; slug: string; reference: string } | { ok: false; error: "not_found" | "name" | "prepared_by" | "period" | "busy" }> {
  if (!(await isMember(input.userId, input.organizationId, executor))) return { ok: false, error: "not_found" };
  const { project } = input;
  const name = clean(project.name).slice(0, 160);
  const preparedBy = clean(project.preparedBy).slice(0, 160);
  if (!name) return { ok: false, error: "name" };
  if (!preparedBy) return { ok: false, error: "prepared_by" };
  if (project.periodStart && project.periodEnd && project.periodEnd < project.periodStart) return { ok: false, error: "period" };
  const slug = slugBase(name);
  const reference = referenceBase(name, (input.now ?? new Date()).getUTCFullYear());
  for (let attempt = 1; attempt <= 100; attempt += 1) {
    const suffix = attempt === 1 ? "" : `-${attempt}`;
    const [row] = await executor
      .insert(impactProjects)
      .values({
        organizationId: input.organizationId,
        createdBy: input.userId,
        name,
        subtitle: clean(project.subtitle).slice(0, 200) || null,
        preparedBy,
        slug: `${slug}${suffix}`,
        reportReference: `${reference}${suffix}`,
        networkTopic: cleanTopic(project.networkTopic) || null,
        coverUrl: coverOf(project.coverUrl),
        periodStart: project.periodStart || null,
        periodEnd: project.periodEnd || null,
      })
      .onConflictDoNothing()
      .returning({ id: impactProjects.id, slug: impactProjects.slug, reference: impactProjects.reportReference });
    if (row) return { ok: true, ...row };
  }
  return { ok: false, error: "busy" };
}

/** Makes a project public or private. Public is what /impact/<slug> and /network/impact show. */
export async function setImpactVisibility(input: { userId: string; projectId: string; visibility: "private" | "public"; now?: Date }, executor: Executor = db): Promise<{ ok: boolean }> {
  const project = await managedProject(input.userId, input.projectId, executor);
  if (!project) return { ok: false };
  const visibility = input.visibility === "public" ? "public" : "private";
  await executor
    .update(impactProjects)
    .set({ visibility, publishedAt: visibility === "public" ? (project.publishedAt ?? input.now ?? new Date()) : project.publishedAt })
    .where(eq(impactProjects.id, project.id));
  return { ok: true };
}

/**
 * The owner's decision about a Network post of the project's hashtag:
 * approved (it counts, as a mention unless they say otherwise) or hidden. A
 * post the hashtag does not find, or that nobody can see any more, cannot be
 * decided about.
 */
export async function decideNetworkPost(
  input: { userId: string; projectId: string; postId: string; approval: "approved" | "hidden"; relationship?: ImpactRelationship; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "relationship" }> {
  const project = await managedProject(input.userId, input.projectId, executor);
  if (!project) return { ok: false, error: "not_found" };
  if (input.relationship && !IMPACT_RELATIONSHIPS.includes(input.relationship)) return { ok: false, error: "relationship" };
  const now = input.now ?? new Date();
  const posts = await projectNetworkPosts({ projectId: project.id, organizationId: project.organizationId, topic: project.networkTopic }, executor, now);
  const post = posts.find((item) => item.postId === input.postId);
  if (!post) return { ok: false, error: "not_found" };
  const decision = { approval: input.approval === "approved" ? "approved" : "hidden", inPublicReport: input.approval === "approved", relationship: input.relationship ?? post.relationship };
  await executor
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
      recordedOn: now.toISOString().slice(0, 10),
      addedBy: input.userId,
      ...decision,
    })
    .onConflictDoUpdate({ target: [impactPublications.projectId, impactPublications.networkPostId], targetWhere: sql`${impactPublications.networkPostId} is not null`, set: decision });
  return { ok: true };
}
