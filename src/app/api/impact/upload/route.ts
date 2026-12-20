import { NextResponse, type NextRequest } from "next/server";

import { currentActor } from "@/lib/impact/actor";
import { takeTurn } from "@/lib/impact/brake";
import { actorProject } from "@/lib/impact/manage";
import { PICTURE_MAX_BYTES, storeCover, storeEvidence } from "@/lib/impact/pictures";
import { requireOrg } from "@/lib/tenant";

/**
 * A picture for RepGet Impact: a project's cover, or a screenshot as
 * evidence. A route rather than a server action: an action's body is limited
 * to 1 MB here. Form fields: kind ("cover" | "evidence"), file, project (its
 * id; a cover for a project that does not exist yet goes without). Nothing
 * is saved on the project here: the form that asked for the picture does
 * that, with its own checks. Answers { url } or { error }.
 */

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  // Another website's page cannot send files with its visitors' sessions.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("not_found", 404);
  const actor = await currentActor();
  if (!actor) return fail("not_found", 404);
  if (!takeTurn(`upload:${actor.userId}`, 20)) return fail("busy", 429);
  if (Number(request.headers.get("content-length") ?? 0) > PICTURE_MAX_BYTES + 64 * 1024) return fail("file_size", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("file_type", 400);
  const projectId = String(form.get("project") ?? "");
  const held = projectId ? await actorProject(actor, projectId) : null;
  if (projectId && !held) return fail("not_found", 404);
  try {
    let stored: Awaited<ReturnType<typeof storeCover>>;
    if (form.get("kind") === "evidence") {
      if (!held) return fail("not_found", 404);
      stored = await storeEvidence(held.project.id, form.get("file"));
    } else {
      stored = await storeCover(held ? held.project.organizationId : (await requireOrg()).orgId, form.get("file"));
    }
    return stored.ok ? NextResponse.json({ url: stored.url }) : fail(stored.error, stored.error === "storage" ? 503 : 400);
  } catch (error) {
    console.error("[impact] a picture was not stored", error);
    return fail("generic", 500);
  }
}
