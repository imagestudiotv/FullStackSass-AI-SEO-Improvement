import { NextResponse, type NextRequest } from "next/server";

import { asksInCountry, COUNTRY_HEADER } from "@/lib/consent-region";

/**
 * Whether this visitor is asked the cookie question (lib/consent-region.ts),
 * for the cookie notice when NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu. Answers
 * only yes or no - never the country - from Vercel's geolocation header
 * (x-vercel-ip-country, absent outside Vercel: then yes). Stores nothing.
 */
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return NextResponse.json(
    { ask: asksInCountry(request.headers.get(COUNTRY_HEADER)) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
