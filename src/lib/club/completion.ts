import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfileContacts, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { profileCompletion, type Completion } from "./completion-rules";

/**
 * Profile completion (the design's profileCompletion / profileCompletionPanel):
 * the ten checks over the profile row and its public contact details. The
 * shell's "Profile strength" reads `percent`.
 */
export { COMPLETION_KEYS, profileCompletion, type Completion, type CompletionInput, type CompletionKey } from "./completion-rules";

/** The profile's completion now; null for an unknown profile. */
export async function loadCompletion(profileId: string, executor: Executor = db): Promise<Completion | null> {
  const [row] = await executor
    .select({
      businessName: clubProfiles.businessName,
      handle: clubProfiles.handle,
      category: clubProfiles.category,
      country: clubProfiles.country,
      description: clubProfiles.description,
      about: clubProfiles.about,
      logoUrl: clubProfiles.logoUrl,
      coverUrl: clubProfiles.coverUrl,
      socials: clubProfiles.socials,
      websiteUrl: clubProfiles.websiteUrl,
      email: clubProfileContacts.email,
      contactUrl: clubProfileContacts.contactUrl,
    })
    .from(clubProfiles)
    .leftJoin(clubProfileContacts, eq(clubProfileContacts.profileId, clubProfiles.id))
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  return row ? profileCompletion(row) : null;
}
