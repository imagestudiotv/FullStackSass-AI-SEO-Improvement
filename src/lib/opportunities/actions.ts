"use server";

import { revalidatePath } from "next/cache";

import { requireSession } from "@/lib/auth-guard";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { requireOrg } from "@/lib/tenant";
import { projectWorkspaceHref } from "@/lib/website-projects/shared";

import { dismiss, markViewed, requestCustom, requestOpportunity, snooze } from "./service";

/**
 * The customer's answers to a website improvement (the dashboard card and
 * the in-app Website improvements page). The workspace always comes from the
 * session (requireOrg), never from the browser, and every write in
 * service.ts names it: an id from another workspace finds nothing. Errors
 * come back in the caller's language.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function caller() {
  const session = await requireSession();
  const { orgId, userId } = await requireOrg();
  const { locale } = await getAppMessages(userId);
  return {
    actor: {
      side: "client" as const,
      organizationId: orgId,
      userId,
      locale,
      contactName: session.user.name?.trim() || session.user.email,
      contactEmail: session.user.email,
    },
    copy: improvementsCopy(locale),
  };
}

function refresh() {
  revalidatePath("/dashboard");
  revalidatePath("/websites/[websiteId]/improvements", "page");
}

export async function markOpportunityViewed(id: string): Promise<void> {
  const { actor } = await caller();
  await markViewed(actor.organizationId, id);
}

export async function remindOpportunityLater(id: string): Promise<Result> {
  const { actor, copy } = await caller();
  const done = await snooze(actor.organizationId, id);
  if (!done) return { ok: false, error: copy.page.errors.notFound };
  refresh();
  return { ok: true };
}

export async function dismissOpportunity(id: string, options: { all?: boolean } = {}): Promise<Result> {
  const { actor, copy } = await caller();
  const session = await requireSession();
  const done = await dismiss(actor.organizationId, id, { all: Boolean(options.all), userEmail: session.user.email });
  if (!done) return { ok: false, error: copy.page.errors.notFound };
  refresh();
  return { ok: true };
}

/** "I want this on my website": the project's conversation, in the app. */
export async function wantOpportunity(id: string): Promise<Result<{ href: string }>> {
  const { actor } = await caller();
  const result = await requestOpportunity(actor, id, { kind: "want" });
  if (!result.ok) return { ok: false, error: result.error };
  refresh();
  return { ok: true, href: projectWorkspaceHref(result.projectId) };
}

export async function askAboutOpportunity(id: string, question: string): Promise<Result<{ href: string }>> {
  const { actor, copy } = await caller();
  const text = typeof question === "string" ? question.trim() : "";
  if (text.length < 2) return { ok: false, error: copy.page.errors.generic };
  const result = await requestOpportunity(actor, id, { kind: "ask", question: text.slice(0, 4000) });
  if (!result.ok) return { ok: false, error: result.error };
  refresh();
  return { ok: true, href: projectWorkspaceHref(result.projectId) };
}

export async function requestCustomImprovement(websiteId: string, input: { requestKey: string; brief: string }): Promise<Result<{ href: string }>> {
  const { actor, copy } = await caller();
  if (typeof websiteId !== "string" || typeof input?.brief !== "string" || typeof input.requestKey !== "string") return { ok: false, error: copy.page.errors.generic };
  const result = await requestCustom(actor, websiteId, { requestKey: input.requestKey, brief: input.brief.slice(0, 4000) });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, href: projectWorkspaceHref(result.projectId) };
}
