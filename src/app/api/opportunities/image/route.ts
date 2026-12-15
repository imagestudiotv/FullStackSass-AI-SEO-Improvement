import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { member } from "@/lib/db/schema";
import { opportunityById } from "@/lib/opportunities/service";
import { afterMobilePathOf, IMAGE_ROLES, proofPictureOf, type ImageRole } from "@/lib/opportunities/shared";
import { checkImageToken } from "@/lib/opportunities/tokens";
import { signedSiteIntelUrl } from "@/lib/site-intel/storage";

/**
 * A website improvement's picture (lib/opportunities): the marked-up "before"
 * (desktop), the phone "before", the "after", or a desktop finding's phone
 * "after" (its path in the row's evidence), and since 15 Dec the proof: the
 * customer's own page as the scan saw it (also in evidence). From the private
 * "site-intel" bucket through a signed link that lives five minutes, for:
 *  - a member of the website's workspace, or an administrator (signed in);
 *  - the email's picture, with its token (lib/opportunities/tokens.ts),
 *    while the opportunity is not hidden.
 * Anyone else gets a 404, as if there were no such picture.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get("id") ?? "";
  const role = params.get("role") as ImageRole | null;
  if (!role || !IMAGE_ROLES.includes(role)) return new NextResponse("Not found", { status: 404 });
  const row = await opportunityById(id);
  if (!row) return new NextResponse("Not found", { status: 404 });

  const token = params.get("token");
  // The email's token stops working once an administrator hides the opportunity.
  let allowed = Boolean(token && !row.suppressed && checkImageToken(row.id, role, token));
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
        allowed = Boolean(membership) && !row.suppressed;
      }
    }
  }
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const path = role === "proof" ? (proofPictureOf(row)?.path ?? null) : role === "after" ? row.afterPath : role === "after_mobile" ? afterMobilePathOf(row) : role === "before" ? row.beforeDesktopPath : row.beforeMobilePath;
  const url = path ? await signedSiteIntelUrl(path, 300) : null;
  if (!url) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
