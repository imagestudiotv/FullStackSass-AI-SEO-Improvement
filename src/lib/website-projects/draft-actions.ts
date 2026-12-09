"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { getSession } from "@/lib/auth-guard";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { format } from "@/lib/i18n/format";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { requireOrg } from "@/lib/tenant";
import { hasOnlySharedWork } from "@/lib/websites/accessible";

import { decodeDraft, DRAFT_COOKIE, DRAFT_MAX_AGE_SECONDS, draftToProject, encodeDraft, parseDraft } from "./draft";
import { startProject } from "./service";
import { WEBSITE_PROJECTS_PATH } from "./shared";

/**
 * The funnel's draft across the sign-up (draft.ts): saved before the visitor
 * signs in, claimed by the workspace once they have. No account is needed to
 * save one; claiming needs a session, and the project is always opened in the
 * caller's own workspace (requireOrg), never one named by the browser.
 */

/** Keeps what the visitor typed until they are signed in. Refuses a draft the server would refuse. */
export async function saveWebsiteDraft(input: unknown): Promise<{ ok: boolean }> {
  const draft = parseDraft(input);
  if (!draft) return { ok: false };
  const jar = await cookies();
  jar.set(DRAFT_COOKIE, encodeDraft(draft), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DRAFT_MAX_AGE_SECONDS,
  });
  return { ok: true };
}

export type ClaimResult = { ok: true; id: string; created: boolean } | { ok: false; code: "none" | "signedOut" | "guest" | "refused"; error?: string };

/**
 * Turns the saved draft into a project for the signed-in person, then forgets
 * it. Idempotent: the draft's requestKey makes a second claim return the same
 * project. A draft the server refuses is forgotten too, so it cannot fail on
 * every visit; "too many open requests" keeps it for later.
 */
export async function claimWebsiteDraft(): Promise<ClaimResult> {
  const jar = await cookies();
  const raw = jar.get(DRAFT_COOKIE)?.value;
  if (!raw) return { ok: false, code: "none" };
  const draft = decodeDraft(raw);
  if (!draft) {
    jar.delete(DRAFT_COOKIE);
    return { ok: false, code: "none" };
  }
  const session = await getSession();
  if (!session) return { ok: false, code: "signedOut" };
  const { orgId, userId } = await requireOrg();
  const { locale } = await getAppMessages(userId);
  // Someone here only for another workspace's website keeps the draft: it is not theirs to spend here.
  if (await hasOnlySharedWork()) return { ok: false, code: "guest" };

  const defaultName = WEBSITE_CREATION_COPY[draft.locale].register.defaultName;
  const input = draftToProject(draft, { name: session.user.name, email: session.user.email }, (name) => format(defaultName, { name }));
  const result = await startProject({ side: "client", organizationId: orgId, userId, locale }, input);
  if (!result.ok) {
    if (result.code !== "tooManyOpen") jar.delete(DRAFT_COOKIE);
    return { ok: false, code: "refused", error: result.error };
  }
  jar.delete(DRAFT_COOKIE);
  revalidatePath(WEBSITE_PROJECTS_PATH, "layout");
  return { ok: true, id: result.id, created: result.created };
}

/** Whether a draft is waiting (the workspace asks before claiming). */
export async function hasWebsiteDraft(): Promise<boolean> {
  const jar = await cookies();
  return Boolean(decodeDraft(jar.get(DRAFT_COOKIE)?.value));
}
