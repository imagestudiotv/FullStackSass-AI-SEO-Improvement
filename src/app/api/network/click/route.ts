import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { isMissingClubSchema } from "@/lib/club/profiles";
import { isBotAgent, recordProfileClick } from "@/lib/club/stats";
import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";

/**
 * The website-link click beacon (components/network/pay/click-beacon.tsx;
 * docs/network.md "Analytics"): one count for a visible profile's day.
 * Nothing about the visitor is stored. Always answers 204 - a beacon has no
 * one to show an error to.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (isBotAgent(request.headers.get("user-agent"))) return done;
  let profileId = "";
  try {
    const body = (await request.json()) as { p?: unknown };
    profileId = typeof body?.p === "string" ? body.p : "";
  } catch {
    return done;
  }
  if (!UUID.test(profileId)) return done;
  try {
    const [profile] = await db
      .select({ id: clubProfiles.id })
      .from(clubProfiles)
      .where(and(eq(clubProfiles.id, profileId), eq(clubProfiles.visibility, "visible")))
      .limit(1);
    if (profile) await recordProfileClick(profile.id);
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club-stats] click not counted", error);
  }
  return done;
}
