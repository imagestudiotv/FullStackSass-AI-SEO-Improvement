"use server";

import { eq } from "drizzle-orm";

import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";

import { defaultActing } from "./acting";
import { syncProfileMilestones } from "./engage-hooks";
import { addFeedback, deleteFeedback, reportFeedback, toggleFeedbackVote, type FeedbackError } from "./feedback";
import { messageQuota, type Quota } from "./messages";
import { actingProfile, canActAs, ownedProfiles } from "./ownership";
import { SHOWCASE_ITEMS } from "./pay-config";
import { planLabel, type PlanLabel } from "./plan-label";
import { proState } from "./pro";
import { listConnections, type Connection, type ConnectionKind } from "./profile-data";
import type { CropRect } from "./profile-crop";
import { dropProfileImage, reframeProfileImage, storeProfileImage, type ImageError } from "./profile-images";
import { getProfileByHandle, updateClubProfile, type EditError, type ProfileEdit } from "./profiles";
import { getContacts, listShowcase, saveContacts, saveShowcaseItem, showcaseActive, type ContactsError, type ShowcaseError } from "./showcase";
import { cleanSocials, type SocialKey } from "./socials";

/**
 * The profile page's calls from the browser (the design's profile modals:
 * edit profile, contact details, socials, logo and cover, feedback,
 * connections, the message modal, the showcase cards). Every one checks
 * the session and, where it changes a profile, that the member may act as
 * it (lib/club/ownership.ts). Errors are codes the page words in the
 * reader's language (lib/i18n/network-profile.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Fail<E extends string> = { ok: false; error: E | "signin" | "generic" };

async function userId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

/** The signed-in member when they may act as `profileId`. */
async function ownerOf(profileId: string): Promise<{ userId: string } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId)) || !(await canActAs(id, profileId))) return { ok: false, error: "not_found" };
  return { userId: id };
}

async function milestones(profileId: string): Promise<void> {
  try {
    await syncProfileMilestones(profileId);
  } catch (error) {
    console.error("[club] profile milestones not synced", error);
  }
}

/** The edit form (the design's "Edit your profile"): Pro decides how many links. */
export async function saveProfileEditAction(profileId: string, input: ProfileEdit): Promise<{ ok: true; handle: string } | (Fail<EditError> & { limit?: number; index?: number; key?: string })> {
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  const pro = (await proState(profileId)).pro;
  const result = await updateClubProfile(profileId, input, db, { pro });
  if (result.ok) await milestones(profileId);
  return result;
}

/** "Edit contact details": public email, phone and contact page (every plan); the Pro page's booking link is kept. */
export async function saveContactDetailsAction(input: { profileId: string; email: string; phone: string; contactUrl: string }): Promise<{ ok: true } | Fail<ContactsError | "not_found">> {
  const owner = await ownerOf(input.profileId);
  if ("ok" in owner) return owner;
  const current = await getContacts(input.profileId);
  return saveContacts(input.profileId, { email: input.email, phone: input.phone, contactUrl: input.contactUrl, bookingUrl: current?.bookingUrl ?? null });
}

/** "Edit social profiles": each field must be its platform's address. */
export async function saveSocialsAction(profileId: string, values: Record<string, string>): Promise<{ ok: true } | Fail<"not_found" | "invalid"> & { key?: SocialKey }> {
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  const result = cleanSocials(values ?? {});
  if (!result.ok) return { ok: false, error: "invalid", key: result.key };
  await db.update(clubProfiles).set({ socials: result.socials, updatedAt: new Date() }).where(eq(clubProfiles.id, profileId));
  return { ok: true };
}

/** The logo / cover modal's "Save image": form fields profileId, kind ("logo" | "cover"), file. */
export async function uploadProfileImageAction(form: FormData): Promise<{ ok: true; url: string } | Fail<ImageError | "not_found">> {
  const profileId = String(form.get("profileId") ?? "");
  const kind = form.get("kind") === "cover" ? "cover" : "logo";
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  const [current] = await db.select({ logoUrl: clubProfiles.logoUrl, coverUrl: clubProfiles.coverUrl }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  if (!current) return { ok: false, error: "not_found" };
  const stored = await storeProfileImage(profileId, kind, form.get("file"));
  if (!stored.ok) return stored;
  // A picture cut in the browser has no kept original: "Reposition" then works on it as it is.
  await db
    .update(clubProfiles)
    .set(kind === "cover" ? { coverUrl: stored.url, coverSourceUrl: null, coverCrop: null, updatedAt: new Date() } : { logoUrl: stored.url, logoSourceUrl: null, logoCrop: null, updatedAt: new Date() })
    .where(eq(clubProfiles.id, profileId));
  await dropProfileImage(profileId, kind === "cover" ? current.coverUrl : current.logoUrl);
  return { ok: true, url: stored.url };
}

/**
 * "Reposition" (12 Dec 2026): the logo or cover cut again from its kept
 * original with a new crop (lib/club/profile-crop.ts), no new upload; a
 * picture from before originals were kept is reframed within itself.
 */
export async function repositionProfileImageAction(profileId: string, kind: "logo" | "cover", crop: CropRect): Promise<{ ok: true; url: string } | Fail<ImageError | "not_found">> {
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  const which = kind === "cover" ? "cover" : "logo";
  const [current] = await db
    .select({ logoUrl: clubProfiles.logoUrl, coverUrl: clubProfiles.coverUrl, logoSourceUrl: clubProfiles.logoSourceUrl, coverSourceUrl: clubProfiles.coverSourceUrl })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!current) return { ok: false, error: "not_found" };
  const shown = which === "cover" ? current.coverUrl : current.logoUrl;
  const source = (which === "cover" ? current.coverSourceUrl : current.logoSourceUrl) ?? shown;
  if (!source) return { ok: false, error: "not_found" };
  try {
    const result = await reframeProfileImage(profileId, which, source, crop);
    if (!result.ok) return result;
    // Without a kept original the old picture becomes the original (it is cut from).
    const keep = which === "cover" ? current.coverSourceUrl : current.logoSourceUrl;
    await db
      .update(clubProfiles)
      .set(
        which === "cover"
          ? { coverUrl: result.url, coverSourceUrl: keep ?? shown, coverCrop: result.crop, updatedAt: new Date() }
          : { logoUrl: result.url, logoSourceUrl: keep ?? shown, logoCrop: result.crop, updatedAt: new Date() },
      )
      .where(eq(clubProfiles.id, profileId));
    if (keep && shown && shown !== keep) await dropProfileImage(profileId, shown);
    return { ok: true, url: result.url };
  } catch (error) {
    console.error("[club] a profile picture was not reframed", error);
    return { ok: false, error: "generic" };
  }
}

/** "Reset to default": no uploaded logo (initials) or cover (the profile's colour). */
export async function resetProfileImageAction(profileId: string, kind: "logo" | "cover"): Promise<{ ok: true } | Fail<"not_found">> {
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  const [current] = await db
    .select({ logoUrl: clubProfiles.logoUrl, coverUrl: clubProfiles.coverUrl, logoSourceUrl: clubProfiles.logoSourceUrl, coverSourceUrl: clubProfiles.coverSourceUrl })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!current) return { ok: false, error: "not_found" };
  await db
    .update(clubProfiles)
    .set(kind === "cover" ? { coverUrl: null, coverSourceUrl: null, coverCrop: null, updatedAt: new Date() } : { logoUrl: null, logoSourceUrl: null, logoCrop: null, updatedAt: new Date() })
    .where(eq(clubProfiles.id, profileId));
  await dropProfileImage(profileId, kind === "cover" ? current.coverUrl : current.logoUrl);
  await dropProfileImage(profileId, kind === "cover" ? current.coverSourceUrl : current.logoSourceUrl);
  return { ok: true };
}

/* ------------------------------------------------------------------------- */
/* Feedback                                                                   */
/* ------------------------------------------------------------------------- */

export async function postFeedbackAction(input: { profileId: string; parentId?: string | null; body: string; asProfileId?: string | null }): Promise<{ ok: true; id: string } | Fail<FeedbackError>> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(input.profileId)) || (input.parentId && !UUID.test(String(input.parentId)))) return { ok: false, error: "not_found" };
  const acting = await actingProfile(id, input.asProfileId ?? null);
  if (!acting) return { ok: false, error: "no_profile" };
  // Replying on one's own profile: as that profile.
  const author = input.parentId && (await canActAs(id, input.profileId)) ? input.profileId : acting.id;
  return addFeedback({ userId: id, authorProfileId: author, profileId: input.profileId, parentId: input.parentId ?? null, body: String(input.body ?? "") });
}

export async function deleteFeedbackAction(feedbackId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(feedbackId))) return { ok: false, error: "not_found" };
  return (await deleteFeedback(id, feedbackId)) ? { ok: true } : { ok: false, error: "not_found" };
}

export async function voteFeedbackAction(feedbackId: string): Promise<{ ok: true; on: boolean; count: number } | Fail<"not_found" | "own">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(feedbackId))) return { ok: false, error: "not_found" };
  return toggleFeedbackVote(id, feedbackId);
}

export async function reportFeedbackAction(feedbackId: string): Promise<{ ok: true; state: "reported" | "already" } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(feedbackId))) return { ok: false, error: "not_found" };
  const state = await reportFeedback(id, feedbackId);
  return state === "not_found" ? { ok: false, error: "not_found" } : { ok: true, state };
}

/* ------------------------------------------------------------------------- */
/* Connections and messages                                                   */
/* ------------------------------------------------------------------------- */

/** The followers / following modal's list (public, visible profiles only). */
export async function connectionsAction(profileId: string, kind: ConnectionKind): Promise<{ ok: true; people: Connection[] } | Fail<"not_found">> {
  if (!UUID.test(String(profileId))) return { ok: false, error: "not_found" };
  const id = await userId();
  const owned = id ? await ownedProfiles(id) : [];
  // The acting profile (lib/club/acting-choice.ts, as lib/club/viewer.ts).
  const acting = await defaultActing(owned);
  const people = await listConnections(profileId, kind === "following" ? "following" : "followers", { actingId: acting?.id ?? null, profileIds: owned.map((profile) => profile.id) });
  return { ok: true, people };
}

export type MessageTarget =
  | { state: "signin" }
  | { state: "no_profile" }
  | { state: "own" }
  | { state: "ready"; toProfileId: string; fromProfileId: string; quota: Quota; plan: PlanLabel | null };

/** The message modal's facts: who it goes to, as whom, and today's quota (the design's messageQuotaMarkup). */
export async function messageTargetAction(handle: string): Promise<{ ok: true; target: MessageTarget } | Fail<"not_found">> {
  const profile = await getProfileByHandle(String(handle ?? ""));
  if (!profile || profile.visibility !== "visible") return { ok: false, error: "not_found" };
  const id = await userId();
  if (!id) return { ok: true, target: { state: "signin" } };
  if (await canActAs(id, profile.id)) return { ok: true, target: { state: "own" } };
  const acting = await actingProfile(id, null);
  if (!acting) return { ok: true, target: { state: "no_profile" } };
  return { ok: true, target: { state: "ready", toProfileId: profile.id, fromProfileId: acting.id, quota: await messageQuota(acting.id), plan: await planLabel(acting.id).catch(() => null) } };
}

/* ------------------------------------------------------------------------- */
/* Showcase cards (the design's productModal)                                 */
/* ------------------------------------------------------------------------- */

/**
 * Adds or saves a showcase card: form fields profileId, position (empty to
 * add at the first free place), title, description, url, icon, and an
 * optional image file (or removeImage=yes for the designed artwork).
 */
export async function saveShowcaseCardAction(form: FormData): Promise<{ ok: true } | Fail<ShowcaseError | ImageError | "not_found" | "locked" | "full">> {
  const profileId = String(form.get("profileId") ?? "");
  const owner = await ownerOf(profileId);
  if ("ok" in owner) return owner;
  if (!(await showcaseActive(profileId))) return { ok: false, error: "locked" };
  const items = await listShowcase(profileId);
  let position = Number.parseInt(String(form.get("position") ?? ""), 10);
  if (!Number.isInteger(position)) {
    const taken = new Set(items.map((item) => item.position));
    position = Array.from({ length: SHOWCASE_ITEMS }, (_, index) => index + 1).find((slot) => !taken.has(slot)) ?? 0;
    if (!position) return { ok: false, error: "full" };
  }
  const existing = items.find((item) => item.position === position) ?? null;
  let imageUrl = existing?.imageUrl ?? null;
  const file = form.get("image");
  if (file instanceof File && file.size > 0) {
    const stored = await storeProfileImage(profileId, "showcase", file);
    if (!stored.ok) return stored;
    imageUrl = stored.url;
  } else if (form.get("removeImage") === "yes") imageUrl = null;
  const result = await saveShowcaseItem(profileId, {
    position,
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    url: String(form.get("url") ?? ""),
    imageUrl,
    icon: String(form.get("icon") ?? ""),
  });
  if (result.ok && existing?.imageUrl && existing.imageUrl !== imageUrl) await dropProfileImage(profileId, existing.imageUrl);
  return result;
}
