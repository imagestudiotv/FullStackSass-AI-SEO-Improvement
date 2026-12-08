"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { clubProfiles, websites } from "@/lib/db/schema";

import { syncProfileMilestones } from "./engage-hooks";
import { publishReviewedProfile, REVIEWED_COOKIE, type ReviewError, type ReviewInput } from "./funnel";
import { canActAs } from "./ownership";
import { proState } from "./pro";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "Approve & publish" on the Network funnel's profile review. The member must
 * be able to act as the profile (lib/club/ownership.ts); the website the
 * funnel read is the profile's website, and the public email is kept only
 * for a Business profile (Network Pro, from a paid plan) - as the profile
 * page already does. Then to the Network, which says the profile is
 * published.
 */
export async function publishReviewedProfileAction(
  profileId: string,
  input: ReviewInput,
): Promise<{ ok: true; next: string } | { ok: false; error: ReviewError | "signin" }> {
  const session = await getSession();
  if (!session?.user?.id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId)) || !(await canActAs(session.user.id, profileId))) return { ok: false, error: "not_found" };

  const [row] = await db
    .select({ domain: websites.domain })
    .from(clubProfiles)
    .leftJoin(websites, eq(websites.id, clubProfiles.websiteId))
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  const business = (await proState(profileId)).pro;
  const result = await publishReviewedProfile(profileId, input, { siteDomain: row?.domain ?? "", business });
  if (!result.ok) return result;

  try {
    await syncProfileMilestones(profileId);
  } catch (error) {
    console.error("[club] profile milestones not synced", error);
  }
  (await cookies()).set(REVIEWED_COOKIE, profileId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/dashboard");
  return { ok: true, next: "/network?published=1" };
}
