import { NextResponse, type NextRequest } from "next/server";

import { checkDevToken, isProjectFilePath, readDevFile, usesDevStorage, writeDevFile } from "@/lib/website-projects/files";
import { MAX_PROJECT_FILE_BYTES } from "@/lib/website-projects/workspace-shared";

/**
 * The stand-in for the private bucket on a developer's machine without
 * Supabase (lib/website-projects/files.ts): PUT stores and GET serves one
 * file, each only with the token the server made for that path and purpose.
 * In production, or with Supabase configured, it does not exist (404).
 */

export const dynamic = "force-dynamic";

function allowed(request: NextRequest, purpose: "put" | "get"): string | null {
  if (!usesDevStorage()) return null;
  const path = request.nextUrl.searchParams.get("path") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  return isProjectFilePath(path) && checkDevToken(path, purpose, token) ? path : null;
}

export async function PUT(request: NextRequest) {
  const path = allowed(request, "put");
  if (!path) return new NextResponse("Not found", { status: 404 });
  const data = new Uint8Array(await request.arrayBuffer());
  if (data.byteLength === 0 || data.byteLength > MAX_PROJECT_FILE_BYTES) return new NextResponse("Too large", { status: 413 });
  await writeDevFile(path, data);
  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const path = allowed(request, "get");
  if (!path) return new NextResponse("Not found", { status: 404 });
  const data = await readDevFile(path);
  if (!data) return new NextResponse("Not found", { status: 404 });
  const name = request.nextUrl.searchParams.get("name");
  const extension = path.split(".").pop() ?? "";
  const types: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip: "application/zip" };
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": types[extension] ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      ...(name ? { "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}),
    },
  });
}
