import { NextResponse, type NextRequest } from "next/server";

import { adminFromSession } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { signedProjectDownload } from "@/lib/website-projects/files";
import { fileForUser } from "@/lib/website-projects/service";

/**
 * A website project's file (lib/website-projects/files.ts): checks the reader
 * may have it - an administrator, or a member of the project's workspace for
 * a file that is not an internal one - then sends them to a signed link that
 * works for a few minutes. ?inline=1 shows a picture in place instead of
 * downloading it. Anyone else gets a 404, as if there were no such file.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const session = await getSession();
  if (!session?.user) return new NextResponse("Not found", { status: 404 });
  const file = await fileForUser({ userId: session.user.id, isAdmin: adminFromSession(session) !== null }, fileId);
  if (!file) return new NextResponse("Not found", { status: 404 });
  const inline = request.nextUrl.searchParams.get("inline") === "1" && file.contentType.startsWith("image/");
  const url = await signedProjectDownload(file.path, { fileName: file.fileName, inline });
  if (!url) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.redirect(url, 302);
  // The signed link is short-lived and personal: never cached on the way.
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
