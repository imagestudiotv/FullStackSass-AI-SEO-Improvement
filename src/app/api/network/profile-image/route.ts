import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { syncProfileMilestones } from "@/lib/club/engage-hooks";
import { canActAs } from "@/lib/club/ownership";
import { dropProfileImage, PROFILE_SOURCE_UPLOAD_MAX_BYTES, storeFramedProfileImage } from "@/lib/club/profile-images";
import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";

/**
 * A new logo or cover with its frame (Daniel, 12 Dec 2026: reframe the
 * cover, upload from Edit my profile). A route rather than a server action:
 * a server action's body is limited to 1 MB here, and the kept original
 * (shrunk by the browser to 2880 px wide) can be more. Form fields:
 * profileId, kind ("logo" | "cover"), file, crop (JSON { x, y, width,
 * height } in the original's pixels, lib/club/profile-crop.ts). The member
 * must be able to act as the profile. The original and the cut picture are
 * stored (lib/club/profile-images.ts storeFramedProfileImage), the profile
 * points at them, and the replaced files are removed.
 *
 * Answers { url, sourceUrl, crop } or { error }: "signin", "not_found",
 * "storage", "type", "size", "read".
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const userId = (await getSession())?.user?.id;
  if (!userId) return fail("signin", 401);
  if (Number(request.headers.get("content-length") ?? 0) > PROFILE_SOURCE_UPLOAD_MAX_BYTES + 64 * 1024) return fail("size", 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("read", 400);
  }
  const profileId = String(form.get("profileId") ?? "");
  const kind = form.get("kind") === "cover" ? "cover" : "logo";
  if (!UUID.test(profileId) || !(await canActAs(userId, profileId))) return fail("not_found", 404);
  const [current] = await db
    .select({ logoUrl: clubProfiles.logoUrl, coverUrl: clubProfiles.coverUrl, logoSourceUrl: clubProfiles.logoSourceUrl, coverSourceUrl: clubProfiles.coverSourceUrl })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!current) return fail("not_found", 404);
  let crop: unknown = null;
  try {
    crop = JSON.parse(String(form.get("crop") ?? "null"));
  } catch {
    crop = null;
  }
  let stored: Awaited<ReturnType<typeof storeFramedProfileImage>>;
  try {
    stored = await storeFramedProfileImage(profileId, kind, form.get("file"), crop);
  } catch (error) {
    console.error("[club] a profile picture was not stored", error);
    return fail("generic", 500);
  }
  if (!stored.ok) return fail(stored.error, stored.error === "storage" ? 503 : 400);
  const { url, sourceUrl } = stored.image;
  const now = new Date();
  await db
    .update(clubProfiles)
    .set(
      kind === "cover"
        ? { coverUrl: url, coverSourceUrl: sourceUrl, coverCrop: stored.image.crop, updatedAt: now }
        : { logoUrl: url, logoSourceUrl: sourceUrl, logoCrop: stored.image.crop, updatedAt: now },
    )
    .where(eq(clubProfiles.id, profileId));
  const old = kind === "cover" ? [current.coverUrl, current.coverSourceUrl] : [current.logoUrl, current.logoSourceUrl];
  for (const file of old) if (file && file !== url && file !== sourceUrl) await dropProfileImage(profileId, file);
  try {
    await syncProfileMilestones(profileId);
  } catch (error) {
    console.error("[club] profile milestones not synced", error);
  }
  return NextResponse.json({ url, sourceUrl, crop: stored.image.crop });
}
