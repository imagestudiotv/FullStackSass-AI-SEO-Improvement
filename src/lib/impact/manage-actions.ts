"use server";

import { revalidatePath } from "next/cache";

import { deleteArticleImage } from "@/lib/images/storage";
import { requireOrg } from "@/lib/tenant";

import { currentActor } from "./actor";
import { takeTurn } from "./brake";
import type { ImpactChannel } from "./config";
import { createProjectWithinPlan } from "./limits";
import {
  actorProject,
  addLinks,
  clearReport,
  decidePosts,
  deleteBrief,
  deleteProject,
  featureRow,
  isOwnCover,
  publishProject,
  readyBrief,
  recordBrief,
  removeRow,
  saveBrief,
  saveCommitments,
  saveProject,
  saveResults,
  saveRow,
  setInReport,
  trackArticle,
  type Actor,
  type Answer,
  type BriefFields,
  type NewLinks,
  type ProjectFields,
  type RowFields,
  type RowRef,
  type TrackedArticle,
} from "./manage";
import { isConnectedChannel, type ConnectedChannel } from "./calc";
import { connectedSent, importOlderPosts, refreshProjectConnected, type ConnectedRefresh, type ConnectedSent, type OlderImport } from "./connected";
import { dropEvidence } from "./pictures";
import { refreshProjectVideos, type VideoRefresh } from "./youtube";

/**
 * The Impact dashboard's server actions: who asks (actor.ts), a brake, the
 * change (manage.ts, which checks the project is theirs) and fresh pages. An
 * action a closed or signed-out browser sends answers "not_found".
 */

const CHANGES_PER_MINUTE = 90;

async function change<T extends object>(work: (actor: Actor) => Promise<Answer<T>>): Promise<Answer<T>> {
  const actor = await currentActor();
  if (!actor) return { ok: false, error: "not_found" };
  if (!takeTurn(`change:${actor.userId}`, CHANGES_PER_MINUTE)) return { ok: false, error: "busy" };
  try {
    const answer = await work(actor);
    if (answer.ok) {
      revalidatePath("/dashboard/impact", "layout");
      revalidatePath("/admin/impact", "layout");
    }
    return answer;
  } catch (error) {
    console.error("[impact] a change was not saved", error);
    return { ok: false, error: "generic" };
  }
}

export async function createProjectAction(project: ProjectFields): Promise<Answer<{ id: string }>> {
  return change<{ id: string }>(async (actor) => {
    const { orgId } = await requireOrg();
    if (project.coverUrl && !isOwnCover(project.coverUrl, orgId)) return { ok: false, error: "cover" };
    const day = /^\d{4}-\d{2}-\d{2}$/;
    if ([project.periodStart, project.periodEnd].some((value) => value && (!day.test(value) || Number.isNaN(Date.parse(value))))) return { ok: false, error: "date" };
    const made = await createProjectWithinPlan({ userId: actor.userId, organizationId: orgId, project });
    return made.ok ? { ok: true, id: made.id } : made;
  });
}

export async function saveProjectAction(projectId: string, fields: ProjectFields): Promise<Answer<{ slug: string }>> {
  return change(async (actor) => {
    const before = await actorProject(actor, projectId);
    const answer = await saveProject(actor, projectId, fields);
    const old = before?.project.coverUrl;
    if (answer.ok && old && fields.coverUrl !== undefined && fields.coverUrl !== old && isOwnCover(old, before.project.organizationId)) {
      await deleteArticleImage(old).catch((error: unknown) => console.error("[impact] a replaced cover was not removed", error));
    }
    return answer;
  });
}

export const publishProjectAction = async (projectId: string, open: boolean) => change((actor) => publishProject(actor, projectId, open === true));

export async function deleteProjectAction(projectId: string): Promise<Answer> {
  return change(async (actor) => {
    const before = await actorProject(actor, projectId);
    const answer = await deleteProject(actor, projectId);
    if (answer.ok && before) {
      await dropEvidence(before.project.id);
      const cover = before.project.coverUrl;
      if (cover && isOwnCover(cover, before.project.organizationId)) await deleteArticleImage(cover).catch((error: unknown) => console.error("[impact] a deleted project's cover was not removed", error));
    }
    return answer;
  });
}

export const saveCommitmentsAction = async (projectId: string, agreed: Partial<Record<ImpactChannel, unknown>>) => change((actor) => saveCommitments(actor, projectId, agreed));
export const saveResultsAction = async (projectId: string, results: Parameters<typeof saveResults>[2]) => change((actor) => saveResults(actor, projectId, results));

export const decidePostsAction = async (projectId: string, posts: string[] | "pending", approval: "approved" | "hidden") => change((actor) => decidePosts(actor, projectId, posts, approval));

/** Adds links, then asks YouTube and the connected accounts about the posts among them. Links stay added when they do not answer. */
export async function addLinksAction(
  projectId: string,
  input: NewLinks,
): Promise<Answer<{ ids: string[]; skipped: number; secret: boolean; youtube: VideoRefresh["state"]; connected: ConnectedNews[] }>> {
  return change(async (actor) => {
    const answer = await addLinks(actor, projectId, input);
    if (!answer.ok) return answer;
    const { connected: channels, ...added } = answer;
    const connected: ConnectedNews[] = [];
    for (const channel of channels) connected.push(await askConnected(projectId, channel));
    return { ...added, youtube: answer.youtube ? await askYouTube(projectId) : "none", connected: connected.filter((news) => news.news !== "none") };
  });
}

/** What the person is told after links of a connected platform: numbers came, they come soon (an import runs), a link can never match, or nothing to say. */
export type ConnectedNews = { channel: ConnectedChannel; news: "none" | "updated" | "importing" | "refused" | "unreadable"; count: number };

async function askConnected(projectId: string, channel: ConnectedChannel): Promise<ConnectedNews> {
  try {
    const result = await refreshProjectConnected({ projectId, channel, which: "new" });
    if (result.state === "refused") return { channel, news: "refused", count: 0 };
    if (result.unreadable) return { channel, news: "unreadable", count: result.unreadable };
    if (result.state !== "done") return { channel, news: "none", count: 0 };
    return { channel, news: result.importing ? "importing" : result.updated ? "updated" : "none", count: result.updated };
  } catch (error) {
    console.error(`[impact] new ${channel} posts were not read`, error);
    return { channel, news: "refused", count: 0 };
  }
}

async function askYouTube(projectId: string): Promise<VideoRefresh["state"]> {
  try {
    return (await refreshProjectVideos({ projectId, which: "new" })).state;
  } catch (error) {
    console.error("[impact] new videos were not read", error);
    return "refused";
  }
}

export async function saveRowAction(
  projectId: string,
  ref: RowRef | null,
  fields: RowFields,
): Promise<Answer<{ id: string; review: boolean; secret: boolean; youtube: VideoRefresh["state"]; connected: ConnectedNews[] }>> {
  return change(async (actor) => {
    const answer = await saveRow(actor, projectId, ref, fields);
    if (!answer.ok) return answer;
    const connected = isConnectedChannel(fields.channel) ? [await askConnected(projectId, fields.channel)].filter((news) => news.news !== "none") : [];
    return { ...answer, youtube: fields.channel === "youtube" ? await askYouTube(projectId) : "none", connected };
  });
}

export const setInReportAction = async (projectId: string, ref: RowRef, on: boolean) => change((actor) => setInReport(actor, projectId, ref, on === true));
export const clearReportAction = async (projectId: string) => change((actor) => clearReport(actor, projectId));
export const removeRowAction = async (projectId: string, ref: RowRef) => change((actor) => removeRow(actor, projectId, ref));
export const featureRowAction = async (projectId: string, recordId: string, on: boolean) => change((actor) => featureRow(actor, projectId, recordId, on === true));

/** "Refresh": YouTube's numbers now, at most once in REFRESH_MINUTES per project. */
export async function refreshVideosAction(projectId: string): Promise<Answer<{ videos: VideoRefresh }>> {
  return change<{ videos: VideoRefresh }>(async (actor) => {
    if (!(await actorProject(actor, projectId))) return { ok: false, error: "not_found" };
    return { ok: true, videos: await refreshProjectVideos({ projectId, which: "all" }) };
  });
}

/** "Refresh": a connected platform's numbers now, at most once in 15 minutes per project and platform. */
export async function refreshConnectedAction(projectId: string, channel: ConnectedChannel): Promise<Answer<{ posts: ConnectedRefresh }>> {
  return change<{ posts: ConnectedRefresh }>(async (actor) => {
    if (!isConnectedChannel(channel) || !(await actorProject(actor, projectId))) return { ok: false, error: "not_found" };
    return { ok: true, posts: await refreshProjectConnected({ projectId, channel, which: "all" }) };
  });
}

/** "Look for older posts": one deeper import of the connected account's posts (connected.ts importOlderPosts), at most once a day per platform. */
export async function importOlderAction(projectId: string, channel: ConnectedChannel): Promise<Answer<{ older: OlderImport }>> {
  return change<{ older: OlderImport }>(async (actor) => {
    if (!isConnectedChannel(channel) || !(await actorProject(actor, projectId))) return { ok: false, error: "not_found" };
    return { ok: true, older: await importOlderPosts({ projectId, channel }) };
  });
}

/** "What {platform} sent": administrators only, reads only (connected.ts connectedSent). */
export async function connectedSentAction(projectId: string, channel: ConnectedChannel): Promise<Answer<{ sent: ConnectedSent }>> {
  const actor = await currentActor();
  if (!actor?.admin || !isConnectedChannel(channel)) return { ok: false, error: "not_found" };
  if (!takeTurn(`change:${actor.userId}`, CHANGES_PER_MINUTE)) return { ok: false, error: "busy" };
  try {
    if (!(await actorProject(actor, projectId))) return { ok: false, error: "not_found" };
    return { ok: true, sent: await connectedSent({ projectId, channel }) };
  } catch (error) {
    console.error("[impact] imported posts were not read", error);
    return { ok: false, error: "generic" };
  }
}

export const trackArticleAction = async (projectId: string, input: TrackedArticle) => change((actor) => trackArticle(actor, projectId, input));
export const saveBriefAction = async (projectId: string, briefId: string | null, fields: BriefFields) => change((actor) => saveBrief(actor, projectId, briefId, fields));
export const readyBriefAction = async (projectId: string, briefId: string) => change((actor) => readyBrief(actor, projectId, briefId));
export const deleteBriefAction = async (projectId: string, briefId: string) => change((actor) => deleteBrief(actor, projectId, briefId));
export const recordBriefAction = async (projectId: string, briefId: string, url: string) => change((actor) => recordBrief(actor, projectId, briefId, url));
