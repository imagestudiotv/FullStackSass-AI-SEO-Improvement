import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { isBotAgent } from "@/lib/club/stats";
import { isMissingImpactSchema } from "@/lib/impact/schema-missing";
import { recordPostShare } from "@/lib/impact/shares";
import { visitorKey } from "@/lib/visitor-key";

/**
 * A Network post was shared (lib/impact/share-beacon.ts). Body: { p: post
 * id }. Counted once per person, post and day; the person is the signed-in
 * account, else the visitor's address, and only as a one-way hash made anew
 * for every post and day (lib/impact/shares.ts). Always answers 204: a
 * beacon has no one to show an error to.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (isBotAgent(request.headers.get("user-agent"))) return done;
  // Another website's page cannot count shares with its visitors' browsers.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;
  const body = (await request.json().catch(() => null)) as { p?: unknown } | null;
  const postId = typeof body?.p === "string" ? body.p.toLowerCase() : "";
  if (!UUID.test(postId)) return done;
  try {
    const userId = (await getSession())?.user?.id;
    await recordPostShare({ postId, who: userId ? `account:${userId}` : `visitor:${visitorKey(request.headers)}` });
  } catch (error) {
    if (!isMissingImpactSchema(error)) console.error("[impact] a share was not counted", error);
  }
  return done;
}
