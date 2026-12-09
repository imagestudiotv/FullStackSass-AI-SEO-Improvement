"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";

import {
  assignProject,
  completeHandover,
  declineProject,
  finishUpload,
  getAdminProject,
  listInbox,
  markRead,
  postMessage,
  prepareUpload,
  requestApproval,
  setQuote,
  updateBrief,
  updateStage,
  type InboxFilter,
  type InboxProject,
  type TeamActor,
} from "./service";
import { WEBSITE_PROJECTS_PATH } from "./shared";
import type { AdminProjectDetail } from "./workspace-shared";

/**
 * The RepGet team's side of website projects (Dec 8 ticket: the admin inbox
 * and project chat, repget-website-creation-v7.html / -improvements-v3.html).
 * Every action checks requireAdmin() itself - the admin layout's guard is not
 * an authorization boundary - then calls lib/website-projects/service.ts,
 * where the rules are. The audit log records who did what.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function team(): Promise<TeamActor> {
  const admin = await requireAdmin();
  const session = await getSession();
  return { side: "team", userId: admin.userId, email: admin.email, name: session?.user?.name?.trim() || null };
}

function strip<T extends { ok: boolean }>(result: T): T extends { ok: true } ? T : { ok: false; error: string } {
  if (result.ok) return result as never;
  const { error } = result as unknown as { error: string };
  return { ok: false, error } as never;
}

function refresh() {
  revalidatePath("/admin/website-projects");
  revalidatePath(WEBSITE_PROJECTS_PATH);
  revalidatePath("/admin", "layout");
}

export async function adminListInbox(options: { query?: string; filter?: InboxFilter; kind?: "creation" | "improvements" | null } = {}): Promise<{
  projects: InboxProject[];
  newCount: number;
  unreadCount: number;
}> {
  await requireAdmin();
  return listInbox(options);
}

export async function adminGetProject(projectId: string): Promise<AdminProjectDetail | null> {
  await requireAdmin();
  return getAdminProject(projectId);
}

/** A message to the customer, or with `internal` a note only the team sees. */
export async function adminSendMessage(projectId: string, body: string, internal: boolean): Promise<Result> {
  const result = strip(await postMessage(await team(), projectId, { body, internal }));
  if (result.ok) refresh();
  return result.ok ? { ok: true } : result;
}

export async function adminPrepareUpload(projectId: string, file: { name: string; type: string; size: number; internal: boolean }): Promise<Result<{ fileId: string; uploadUrl: string; contentType: string }>> {
  return strip(await prepareUpload(await team(), projectId, file));
}

export async function adminFinishUpload(fileId: string): Promise<Result> {
  const result = strip(await finishUpload(await team(), fileId));
  if (result.ok) refresh();
  return result.ok ? { ok: true } : result;
}

/** Creates the project's proposal, or replaces it while it is unpaid. */
export async function adminSetQuote(projectId: string, input: { title: string; scope: string; credits: number }): Promise<Result> {
  const result = strip(await setQuote(await team(), projectId, input));
  if (result.ok) refresh();
  return result;
}

export async function adminRequestApproval(projectId: string, input: { title: string; details?: string | null }): Promise<Result> {
  const result = strip(await requestApproval(await team(), projectId, input));
  if (result.ok) refresh();
  return result;
}

/** Shares progress, moving the stage when it is a different one. */
export async function adminUpdateStage(projectId: string, input: { stage: number; details?: string | null }): Promise<Result> {
  const result = strip(await updateStage(await team(), projectId, input));
  if (result.ok) refresh();
  return result.ok ? { ok: true } : result;
}

export async function adminCompleteHandover(projectId: string, input: { finalUrl?: string | null; notes: string }): Promise<Result> {
  const result = strip(await completeHandover(await team(), projectId, input));
  if (result.ok) {
    refresh();
    revalidatePath("/billing");
  }
  return result;
}

export async function adminAssign(projectId: string, name: string): Promise<Result> {
  const result = strip(await assignProject(await team(), projectId, name));
  if (result.ok) refresh();
  return result;
}

export async function adminDecline(projectId: string, reason: string): Promise<Result> {
  const result = strip(await declineProject(await team(), projectId, reason));
  if (result.ok) refresh();
  return result;
}

export async function adminUpdateBrief(projectId: string, input: { name: string; brief: string; domain?: string | null }): Promise<Result> {
  const result = strip(await updateBrief(await team(), projectId, input));
  if (result.ok) refresh();
  return result;
}

/** The team opened the conversation: its messages are no longer new (the inbox and the sidebar's count). */
export async function adminMarkRead(projectId: string): Promise<Result> {
  const result = strip(await markRead(await team(), projectId));
  if (result.ok) revalidatePath("/admin", "layout");
  return result;
}

/* --------------------------------------------------- earlier entry points */

/** Sets or changes the price (before Dec 8): now the project's proposal, titled after its scope's first line. */
export async function quoteWebsiteProject(id: string, input: { scope: string; credits: number }): Promise<Result> {
  const title = input.scope.trim().split("\n")[0].slice(0, 80) || "Proposal";
  return adminSetQuote(id, { title, scope: input.scope, credits: input.credits });
}

export async function declineWebsiteProject(id: string, reason: string): Promise<Result> {
  return adminDecline(id, reason);
}

/** Marks a paid project delivered (before Dec 8): now the handover, without a final address. */
export async function fulfilWebsiteProject(id: string, deliveryNote: string): Promise<Result> {
  return adminCompleteHandover(id, { notes: deliveryNote });
}
