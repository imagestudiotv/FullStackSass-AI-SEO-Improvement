import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { actingProfile } from "@/lib/club/ownership";
import { encodePostImage, IMMUTABLE_CACHE_SECONDS } from "@/lib/club/post-images";
import { POST_IMAGE_MIDDLE_EDGE, POST_IMAGE_UPLOAD_MAX_BYTES } from "@/lib/club/post-rules";
import { isImageStorageConfigured, storeArticleImage, storePictureWithSmall } from "@/lib/images/storage";

/**
 * One photo of a Network post (the composer's Photo tool; up to 10 per post
 * since 12 Dec 2026, one request each). A route rather than a server action:
 * a server action's body is limited to 1 MB here. The browser has already
 * shrunk the photo (WebP, longest side 2048 px - components/network/
 * photo-compress.ts), so it arrives far under Vercel's 4.5 MB request limit;
 * more than 4 MB is refused. The photo is turned upright, its metadata
 * dropped, stored as a 1600 px WebP, its 1080 px copy (found from the name,
 * lib/images/small-copy.ts) and a 640 px thumbnail (lib/club/
 * post-images.ts) in the image bucket under network/posts/<profile id>/ -
 * the folder lib/club/feed-actions.ts accepts for that profile's posts -
 * cached for a year (every upload is a new file).
 *
 * A video's cover comes the same way ("use" = "cover") and gets no thumbnail.
 *
 * Answers { url, thumbUrl, width, height } or { error }: "signin",
 * "no_profile", "photo" (not an image, unreadable or too big),
 * "not_configured" (no storage on this machine).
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
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > POST_IMAGE_UPLOAD_MAX_BYTES + 64 * 1024) return fail("photo", 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("photo", 400);
  }
  const file = form.get("file");
  const wanted = String(form.get("as") ?? "");
  if (!(file instanceof File) || file.size === 0 || file.size > POST_IMAGE_UPLOAD_MAX_BYTES || !/^image\//.test(file.type)) return fail("photo", 400);
  const acting = await actingProfile(userId, UUID.test(wanted) ? wanted : null);
  if (!acting) return fail("no_profile", 403);
  let encoded: Awaited<ReturnType<typeof encodePostImage>>;
  try {
    encoded = await encodePostImage(Buffer.from(await file.arrayBuffer()));
  } catch {
    return fail("photo", 400);
  }
  try {
    const folder = `posts/${acting.id}`;
    const options = { cacheControl: IMMUTABLE_CACHE_SECONDS };
    const url = await storePictureWithSmall(`network/${folder}`, null, encoded.photo, encoded.middle ? { data: encoded.middle, edge: POST_IMAGE_MIDDLE_EDGE } : null);
    // A video's cover (19 Dec 2026) is shown alone, never as a tile: no thumbnail that nothing would delete.
    const thumbUrl = form.get("use") === "cover" ? null : await storeArticleImage("network", folder, encoded.thumb, "image/webp", null, options);
    return NextResponse.json({ url, thumbUrl, width: encoded.width, height: encoded.height });
  } catch (error) {
    console.error("[club] post photo not stored", error);
    return fail("generic", 500);
  }
}
