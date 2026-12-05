// STUB - replaced at integration (the profile stream owns src/lib/club/completion.ts; this keeps the shell's "Profile strength" compiling).
import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";

import { PROFILE_ABOUT_MIN } from "./engage-config";

export type CompletionInput = {
  businessName?: string | null;
  handle?: string | null;
  category?: string | null;
  country?: string | null;
  description?: string | null;
  about?: string | null;
  logoUrl?: string | null;
  websiteUrl?: string | null;
};

/** The design's 10 profile details (profileCompletion); the stub knows the columns that exist today. */
export function profileCompletion(input: CompletionInput): { done: number; total: 10; percent: number; checks: { key: string; done: boolean }[] } {
  const has = (value: string | null | undefined) => Boolean(value && value.trim());
  const checks = [
    { key: "name", done: has(input.businessName) && has(input.handle) },
    { key: "category", done: has(input.category) },
    { key: "country", done: has(input.country) },
    { key: "description", done: has(input.description) },
    { key: "about", done: (input.about ?? "").trim().length >= PROFILE_ABOUT_MIN },
    { key: "logo", done: has(input.logoUrl) },
    { key: "cover", done: false },
    { key: "email", done: false },
    { key: "socials", done: false },
    { key: "website", done: has(input.websiteUrl) },
  ];
  const done = checks.filter((check) => check.done).length;
  return { done, total: 10, percent: Math.round((done / 10) * 100), checks };
}

export async function loadCompletion(profileId: string) {
  const [row] = await db
    .select({
      businessName: clubProfiles.businessName,
      handle: clubProfiles.handle,
      category: clubProfiles.category,
      country: clubProfiles.country,
      description: clubProfiles.description,
      about: clubProfiles.about,
      logoUrl: clubProfiles.logoUrl,
      websiteUrl: clubProfiles.websiteUrl,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  return row ? profileCompletion(row) : null;
}
