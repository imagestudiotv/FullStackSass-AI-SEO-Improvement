"use server";

import { revalidatePath } from "next/cache";

import { getAppMessages } from "@/lib/i18n/app-locale";
import { requireOrg } from "@/lib/tenant";
import { hasOnlySharedWork } from "@/lib/websites/accessible";

import {
  finishUpload,
  getClientProject,
  listClientProjects,
  markRead,
  postMessage,
  prepareUpload,
  respondToApproval,
  startProject,
  updateBrief,
  type ClientActor,
  type StartProjectInput,
} from "./service";
import { WEBSITE_PROJECTS_PATH } from "./shared";
import type { ProjectDetail, ProjectSummary } from "./workspace-shared";

/**
 * The customer's side of the website project workspace: the server API the
 * public funnel and the customer's workspace screens call (stream G2;
 * docs/website-projects.md "Workspace API").
 *
 * THE WORKSPACE IS ALWAYS THE CALLER'S: requireOrg resolves it from the
 * session and its membership row, and every call below names it, so a
 * project id from another workspace finds nothing. Someone here only for
 * another workspace's website (hasOnlySharedWork) has no projects of their own.
 * Errors come back in the caller's language.
 *
 * Paying a quote is payWebsiteProject (./actions.ts), and buying the credits
 * it lacks is the quote top-up (lib/credits/quote-topup-actions.ts).
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; code?: string };

async function client(): Promise<ClientActor | { ok: false; error: string; code: string }> {
  const { orgId, userId } = await requireOrg();
  const { t, locale } = await getAppMessages(userId);
  if (await hasOnlySharedWork()) return { ok: false, error: t.app.credits.guestOnly, code: "guest" };
  return { side: "client", organizationId: orgId, userId, locale };
}

function refresh() {
  revalidatePath(WEBSITE_PROJECTS_PATH, "layout");
}

/** Opens a project (the funnel's last step, after sign-in). Free; the team replies in its conversation. */
export async function startWebsiteProject(input: StartProjectInput): Promise<Result<{ id: string; created: boolean }>> {
  const actor = await client();
  if ("ok" in actor) return actor;
  const result = await startProject(actor, input);
  if (result.ok) refresh();
  return result;
}

/** The workspace's projects, newest activity first, each with what is unread. */
export async function listMyWebsiteProjects(): Promise<ProjectSummary[]> {
  const actor = await client();
  if ("ok" in actor) return [];
  return listClientProjects(actor.organizationId);
}

/** One project with its conversation and files (no internal notes). Null when it is not this workspace's. */
export async function getMyWebsiteProject(projectId: string): Promise<ProjectDetail | null> {
  const actor = await client();
  if ("ok" in actor) return null;
  return getClientProject(actor.organizationId, projectId);
}

export async function sendProjectMessage(projectId: string, body: string): Promise<Result<{ id: string }>> {
  const actor = await client();
  if ("ok" in actor) return actor;
  const result = await postMessage(actor, projectId, { body });
  if (result.ok) refresh();
  return result;
}

/**
 * Sharing a file, step 1: returns where the browser PUTs it
 * (fetch(uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: file })).
 */
export async function prepareProjectUpload(
  projectId: string,
  file: { name: string; type: string; size: number },
): Promise<Result<{ fileId: string; uploadUrl: string; contentType: string }>> {
  const actor = await client();
  if ("ok" in actor) return actor;
  return prepareUpload(actor, projectId, { ...file, internal: false });
}

/** Sharing a file, step 2, once the PUT succeeded: it appears in the conversation, with an optional line of text. */
export async function finishProjectUpload(fileId: string, body?: string | null): Promise<Result<{ messageId: string }>> {
  const actor = await client();
  if ("ok" in actor) return actor;
  const result = await finishUpload(actor, fileId, { body });
  if (result.ok) refresh();
  return result;
}

/** Approves a review the team asked for, or asks for changes (feedback required). */
export async function answerProjectApproval(messageId: string, input: { approve: boolean; feedback?: string | null }): Promise<Result> {
  const actor = await client();
  if ("ok" in actor) return actor;
  const result = await respondToApproval(actor, messageId, input);
  if (result.ok) refresh();
  return result;
}

/** Edits the brief (name, idea, domain) until the project is closed. */
export async function updateProjectBrief(projectId: string, input: { name: string; brief: string; domain?: string | null }): Promise<Result> {
  const actor = await client();
  if ("ok" in actor) return actor;
  const result = await updateBrief(actor, projectId, input);
  if (result.ok) refresh();
  return result;
}

/** The customer opened the conversation: the team's messages are no longer unread. */
export async function markProjectRead(projectId: string): Promise<Result> {
  const actor = await client();
  if ("ok" in actor) return actor;
  return markRead(actor, projectId);
}
