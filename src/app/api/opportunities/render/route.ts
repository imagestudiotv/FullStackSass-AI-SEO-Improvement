import { NextResponse, type NextRequest } from "next/server";

import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { renderStandalone } from "@/lib/opportunities/run";
import { opportunityById } from "@/lib/opportunities/service";
import { checkRenderToken } from "@/lib/opportunities/tokens";

/**
 * The "after" section on a page of its own, for the screenshot provider to
 * capture when it could not be placed into the live homepage (the fallback,
 * lib/opportunities/run.ts). Served only with a signed link that expires in
 * minutes (lib/opportunities/tokens.ts); never indexed, never cached.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get("id") ?? "";
  const expires = Number(params.get("exp"));
  const signature = params.get("sig") ?? "";
  if (!checkRenderToken(id, expires, signature)) return new NextResponse("Not found", { status: 404 });
  const row = await opportunityById(id);
  if (!row) return new NextResponse("Not found", { status: 404 });
  const html = renderStandalone(row.previewSpec, isLocale(row.locale) ? row.locale : DEFAULT_LOCALE);
  if (!html) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      // The page is ours, but its words came from a model: no scripts run in it.
      "content-security-policy": "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https: data:",
    },
  });
}
