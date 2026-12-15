import { NextResponse, type NextRequest } from "next/server";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { renderLifecycleEmail } from "@/lib/email/lifecycle-copy";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { opportunityEmail } from "@/lib/opportunities/series";
import { opportunityWithDomain } from "@/lib/opportunities/service";
import { siteUrl } from "@/lib/site-url";

/**
 * Admin -> Website opportunities, "Email": the customer's email about one
 * problem, exactly as it is sent, for an administrator to read. Sends
 * nothing. Anyone else gets a 404.
 */

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: RouteContext<"/admin/opportunities/[id]/email">) {
  const session = await getSession();
  if (!session?.user || !adminFromSession(session)) return new NextResponse("Not found", { status: 404 });
  const found = await opportunityWithDomain((await params).id);
  if (!found) return new NextResponse("Not found", { status: 404 });
  const { html } = renderLifecycleEmail(opportunityEmail(found.row, found.domain), {
    locale: isLocale(found.row.locale) ? found.row.locale : DEFAULT_LOCALE,
    name: null,
    appUrl: siteUrl(),
    unsubscribeUrl: `${siteUrl()}/unsubscribe/preview`,
  });
  return new NextResponse(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "content-security-policy": "default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'",
    },
  });
}
