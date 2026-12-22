import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { suggestMentions, type MentionSuggestion } from "@/lib/club/mentions";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { takeSearch } from "@/lib/club/search-limit";
import { visitorKey } from "@/lib/visitor-key";

/**
 * GET /api/network/mention?q=... - the businesses offered while a member types "@name" in a post or a comment
 * (components/network/mention-box.tsx; lib/club/mentions.ts suggestMentions): visible, listed profiles only,
 * at most 8, with their id (the mention keeps it). Signed-in members only: only they can write. Never cached;
 * the search limit per visitor applies (lib/club/search-limit.ts).
 */

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 40).trim();
  const none: { profiles: MentionSuggestion[] } = { profiles: [] };
  if (!q) return NextResponse.json(none, { headers });
  const session = await getSession().catch(() => null);
  if (!session?.user?.id) return NextResponse.json(none, { status: 401, headers });
  if (!takeSearch(visitorKey(request.headers))) return NextResponse.json(none, { status: 429, headers: { ...headers, "Retry-After": "60" } });
  try {
    return NextResponse.json({ profiles: await suggestMentions(q) }, { headers });
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] mention search failed", error);
    return NextResponse.json(none, { headers });
  }
}
