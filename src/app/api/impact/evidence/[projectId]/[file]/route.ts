import { NextResponse, type NextRequest } from "next/server";

import { currentActor } from "@/lib/impact/actor";
import { EVIDENCE_PATH } from "@/lib/impact/links";
import { actorProject } from "@/lib/impact/manage";
import { openEvidence } from "@/lib/impact/pictures";
import { isSharedEvidence } from "@/lib/impact/report";

/**
 * A screenshot given as evidence for a publication's numbers. Readers get it
 * only while its owner shares it: the project is public, the publication is
 * in the report and "Share evidence" is on. The project's own people and
 * administrators always do. Everybody else gets a 404.
 */

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ projectId: string; file: string }> }) {
  const { projectId, file } = await params;
  const missing = () => new NextResponse(null, { status: 404 });
  const path = `/api/impact/evidence/${projectId}/${file}`;
  if (!EVIDENCE_PATH.test(path)) return missing();
  const actor = await currentActor();
  const mine = actor ? await actorProject(actor, projectId) : null;
  if (!mine && !(await isSharedEvidence(projectId, path))) return missing();
  const found = await openEvidence(projectId, file);
  if (!found) return missing();
  const headers = { "cache-control": "private, no-store", "x-robots-tag": "noindex" };
  if ("link" in found) return NextResponse.redirect(found.link, { status: 302, headers });
  return new NextResponse(new Uint8Array(found.data), { headers: { ...headers, "content-type": "image/webp" } });
}
