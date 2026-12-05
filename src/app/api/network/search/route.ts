import { NextResponse, type NextRequest } from "next/server";

import { isMissingClubSchema } from "@/lib/club/profiles";
import { searchNetwork, type SearchResults } from "@/lib/club/search";
import { SEARCH_QUERY_MAX } from "@/lib/club/shell-rules";

/**
 * GET /api/network/search?q=... - the "Search Network" modal's results
 * (components/network/shell-modals.tsx; lib/club/search.ts). Public, like
 * the feed and the directory it searches: visible profiles and live posts
 * only. Never cached.
 */

export const dynamic = "force-dynamic";

const EMPTY: SearchResults = { profiles: [], posts: [] };

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, SEARCH_QUERY_MAX);
  const headers = { "Cache-Control": "no-store" };
  if (!q.trim()) return NextResponse.json(EMPTY, { headers });
  try {
    return NextResponse.json(await searchNetwork(q), { headers });
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] search failed", error);
    return NextResponse.json(EMPTY, { headers });
  }
}
