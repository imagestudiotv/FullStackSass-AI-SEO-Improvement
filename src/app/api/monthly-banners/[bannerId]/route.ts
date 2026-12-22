import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { member } from "@/lib/db/schema";
import { renderMonthlyBannerPng } from "@/lib/monthly-banner/image";
import { isBannerSize } from "@/lib/monthly-banner/rules";
import { bannerById, lookOf } from "@/lib/monthly-banner/store";
import { checkBannerImageToken } from "@/lib/monthly-banner/token";

/**
 * A monthly banner's picture (lib/monthly-banner), drawn from its row each time: ?size=wide (1200 x 675) or square
 * (1080 x 1080), ?download=1 to save it as a file. For:
 *  - a member of the website's workspace (its owner side; a person invited to the one website is not), or an
 *    administrator, signed in;
 *  - the email's picture, with its token (lib/monthly-banner/token.ts): the wide one, shown, never downloaded.
 * Anyone else gets a 404, as if there were no such banner.
 */

export const dynamic = "force-dynamic";

const fileName = (brand: string, month: string, size: string) =>
  `${brand
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "banner"}-${month}-${size}.png`;

export async function GET(request: NextRequest, { params }: { params: Promise<{ bannerId: string }> }) {
  const { bannerId } = await params;
  const query = request.nextUrl.searchParams;
  const size = query.get("size") ?? "wide";
  if (!isBannerSize(size)) return new NextResponse("Not found", { status: 404 });
  const row = await bannerById(bannerId);
  if (!row) return new NextResponse("Not found", { status: 404 });

  const download = query.get("download") === "1";
  let allowed = !download && size === "wide" && checkBannerImageToken(row.id, query.get("token"));
  if (!allowed) {
    const session = await getSession();
    if (session?.user) {
      if (adminFromSession(session)) allowed = true;
      else {
        const [membership] = await db
          .select({ id: member.id })
          .from(member)
          .where(and(eq(member.userId, session.user.id), eq(member.organizationId, row.organizationId)))
          .limit(1);
        allowed = Boolean(membership);
      }
    }
  }
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const png = await renderMonthlyBannerPng(lookOf(row), size);
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.length),
      // The same row always draws the same picture: kept by the browser for a day, never by a shared cache.
      "Cache-Control": "private, max-age=86400",
      "Referrer-Policy": "no-referrer",
      ...(download ? { "Content-Disposition": `attachment; filename="${fileName(row.brandName, row.month, size)}"` } : {}),
    },
  });
}
