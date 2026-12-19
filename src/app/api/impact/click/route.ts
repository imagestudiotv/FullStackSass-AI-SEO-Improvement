import { NextResponse, type NextRequest } from "next/server";

import { isBotAgent } from "@/lib/club/stats";
import { currentActor } from "@/lib/impact/actor";
import { takeTurn } from "@/lib/impact/brake";
import { countArticleClick } from "@/lib/impact/manage";
import { isMissingImpactSchema } from "@/lib/impact/schema-missing";
import { visitorKey } from "@/lib/visitor-key";

/**
 * An article was opened (lib/impact/click-beacon.ts). Body: { p: the
 * publication's id, s: "report" | "workspace" }. Link activations, not
 * readers: nothing about the person is kept. Always answers 204.
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (isBotAgent(request.headers.get("user-agent"))) return done;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;
  const body = (await request.json().catch(() => null)) as { p?: unknown; s?: unknown } | null;
  if (typeof body?.p !== "string") return done;
  const from = body.s === "workspace" ? "workspace" : "report";
  try {
    // One visitor opening one article over and over is not interest in it.
    if (!takeTurn(`click:${visitorKey(request.headers)}:${body.p.slice(0, 36)}`, 3)) return done;
    await countArticleClick({ recordId: body.p, from, actor: from === "workspace" ? await currentActor() : null });
  } catch (error) {
    if (!isMissingImpactSchema(error)) console.error("[impact] a click was not counted", error);
  }
  return done;
}
