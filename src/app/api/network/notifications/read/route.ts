import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { markNotificationsRead } from "@/lib/club/notifications";
import { ownedProfiles } from "@/lib/club/ownership";

/**
 * Marks one notification read as its row is opened (Daniel, 12 Dec 2026:
 * "the notifications don't open"). Each row is now a real link
 * (components/network/engage-buttons.tsx NotificationLink) and the browser
 * follows it at once - middle-click and "open in new tab" too - while this
 * is sent alongside with navigator.sendBeacon, which survives the page
 * leaving. Before, the row awaited a server action that also refreshed the
 * page, and the navigation after it could be lost.
 *
 * Body: { id } (a notification of one of the member's profiles). Answers
 * 204 whatever happens: the link has already opened.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const userId = (await getSession())?.user?.id;
    if (!userId) return new NextResponse(null, { status: 204 });
    const body = (await request.json().catch(() => ({}))) as { id?: unknown };
    const id = String(body?.id ?? "");
    if (!UUID.test(id)) return new NextResponse(null, { status: 204 });
    const owned = await ownedProfiles(userId);
    await markNotificationsRead(
      owned.map((profile) => profile.id),
      id,
    );
  } catch (error) {
    console.error("[club] a notification was not marked read", error);
  }
  return new NextResponse(null, { status: 204 });
}
