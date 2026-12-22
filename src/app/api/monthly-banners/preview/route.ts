import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { renderMonthlyBannerPng } from "@/lib/monthly-banner/image";
import { isBannerSize } from "@/lib/monthly-banner/rules";
import { lookOf, prepareBanner } from "@/lib/monthly-banner/store";
import { checkBannerImageToken } from "@/lib/monthly-banner/token";

/**
 * Admin -> Monthly banners' preview: what a website's banner would be if it were made now (lib/monthly-banner/store.ts
 * prepareBanner), drawn and never saved. For a signed-in administrator, or the picture in the administrator's own
 * test email (a token for that website's preview). Costs nothing: the homepage and logo are read with plain requests.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const websiteId = query.get("site") ?? "";
  const size = query.get("size") ?? "wide";
  if (!UUID.test(websiteId) || !isBannerSize(size)) return new NextResponse("Not found", { status: 404 });
  const allowed = checkBannerImageToken(`preview:${websiteId}`, query.get("token")) || adminFromSession(await getSession()) !== null;
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const site = await db.query.websites.findFirst({ where: eq(websites.id, websiteId) });
  if (!site) return new NextResponse("Not found", { status: 404 });
  const prepared = await prepareBanner(site);
  if (!prepared.ok) return new NextResponse(`No banner: ${prepared.reason}`, { status: 404 });
  const png = await renderMonthlyBannerPng(lookOf(prepared.values), size);
  return new NextResponse(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Content-Length": String(png.length), "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
