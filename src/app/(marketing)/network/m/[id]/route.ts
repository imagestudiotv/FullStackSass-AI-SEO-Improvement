import { NextResponse, type NextRequest } from "next/server";

import { profilePath } from "@/lib/club/links";
import { mentionedProfileHandle } from "@/lib/club/mentions";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";

/**
 * /network/m/<profile id>?l=<locale> - where an @mention in a post or a comment leads (lib/club/mention-rules.ts).
 * The text keeps the profile's id, not its address, so a mention still works after the business changes its
 * name or handle: this finds the current /@handle and sends the reader there. A profile that cannot be shown
 * (hidden, removed, gone) sends the reader to the directory instead.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: RouteContext<"/network/m/[id]">) {
  const { id } = await context.params;
  const raw = request.nextUrl.searchParams.get("l") ?? "";
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  let handle: string | null = null;
  try {
    handle = await mentionedProfileHandle(String(id ?? ""));
  } catch (error) {
    console.error("[club] mention link failed", error);
  }
  const target = handle ? profilePath(locale, handle) : `${locale === DEFAULT_LOCALE ? "" : `/${locale}`}/network/explore`;
  const response = NextResponse.redirect(new URL(target, request.url), 307);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
