import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

import { getSession } from "@/lib/auth-guard";
import { actingProfile } from "@/lib/club/ownership";
import { POST_IMAGE_MAX_BYTES, POST_IMAGE_MAX_WIDTH } from "@/lib/club/post-rules";
import { isImageStorageConfigured, storeArticleImage } from "@/lib/images/storage";

/**
 * A Network post's photo (the composer's Photo tool, design
 * selectComposerMedia: images only, at most 2 MB). A route rather than a
 * server action: a server action's body is limited to 1 MB here. The
 * picture is turned upright, made at most 1600 px wide and stored as WebP in
 * the image bucket under network/posts/<profile id>/ - the folder
 * lib/club/feed-actions.ts accepts for that profile's posts.
 *
 * Answers { url } or { error }: "signin", "no_profile", "photo" (not an
 * image or over 2 MB), "not_configured" (no storage on this machine).
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  const userId = session?.user?.id;
  if (!userId) return fail("signin", 401);
  if (!isImageStorageConfigured()) return fail("not_configured", 503);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("photo", 400);
  }
  const file = form.get("file");
  const wanted = String(form.get("as") ?? "");
  if (!(file instanceof File) || file.size === 0 || file.size > POST_IMAGE_MAX_BYTES || !/^image\//.test(file.type)) return fail("photo", 400);
  const acting = await actingProfile(userId, UUID.test(wanted) ? wanted : null);
  if (!acting) return fail("no_profile", 403);
  let webp: Buffer;
  try {
    webp = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: POST_IMAGE_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    return fail("photo", 400);
  }
  try {
    const url = await storeArticleImage("network", `posts/${acting.id}`, webp, "image/webp");
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[club] post photo not stored", error);
    return fail("generic", 500);
  }
}
