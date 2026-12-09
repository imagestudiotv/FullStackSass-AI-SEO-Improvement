import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfileContacts, clubProfiles, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { DESCRIPTION_MAX, NAME_MAX } from "./config";
import { isValidHandle, profileWebsiteUrl } from "./handles";
import { cleanLogoUrl } from "./profiles";

/**
 * The Network funnel's server side (client, 2026-12-08,
 * repget-funnel-business-pro-preview.html): the plans it offers, the
 * pictures a new profile takes from its website, and "Approve & publish".
 *
 * Profiles are NOT held back for approval (client): one is created and
 * listed the same day the website is analysed, as before
 * (inngest/functions/analyze-website.ts). The review lets the owner correct
 * what was filled in and publish it at once.
 */

/** Set once a profile was approved on the review: the dashboard stops offering it (components/dashboard/network-profile-card.tsx). */
export const REVIEWED_COOKIE = "rg_network_reviewed";

/** The paid plans the funnel offers: no Launch (retired), no Grow + Visibility (client). */
export const NETWORK_FUNNEL_TIERS = ["grow", "scale"] as const;

/** A picture address a profile may keep: https only (cleanLogoUrl), else nothing. */
function picture(url: string | null | undefined): string | null {
  if (!url) return null;
  const clean = cleanLogoUrl(String(url).slice(0, 500));
  return clean || null;
}

/**
 * The website's favicon as the profile's picture and its og:image as the
 * cover, where the profile has none yet. Never replaces one the owner chose.
 */
export async function fillProfileImagesFromSite(
  profileId: string,
  site: { faviconUrl?: string | null; coverUrl?: string | null },
  executor: Executor = db,
): Promise<{ logo: boolean; cover: boolean }> {
  const logo = picture(site.faviconUrl);
  const cover = picture(site.coverUrl);
  let logoSet = false;
  let coverSet = false;
  if (logo) {
    const rows = await executor
      .update(clubProfiles)
      .set({ logoUrl: logo })
      .where(and(eq(clubProfiles.id, profileId), isNull(clubProfiles.logoUrl)))
      .returning({ id: clubProfiles.id });
    logoSet = rows.length > 0;
  }
  if (cover) {
    const rows = await executor
      .update(clubProfiles)
      .set({ coverUrl: cover })
      .where(and(eq(clubProfiles.id, profileId), isNull(clubProfiles.coverUrl)))
      .returning({ id: clubProfiles.id });
    coverSet = rows.length > 0;
  }
  return { logo: logoSet, cover: coverSet };
}

export type ReviewInput = {
  businessName: string;
  handle: string;
  websiteUrl: string;
  category: string;
  description: string;
  /** The public contact email: Business profiles only; left out, unchanged. */
  email?: string;
  /** The picture shown on the review (the website's favicon); "" for none; left out, unchanged. */
  logoUrl?: string;
  /** The website's og:image, kept as the cover when the profile has none; left out, unchanged. */
  coverUrl?: string;
};

export type ReviewError = "name" | "handle" | "handle_taken" | "website" | "website_changed" | "email" | "logo" | "not_found";

function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** The host of a website address, without www., lowercased; "" when there is none. */
export function hostOf(value: string | null | undefined): string {
  const url = profileWebsiteUrl(value ?? "");
  if (!url) return "";
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * "Approve & publish": saves what the owner checked and makes the profile
 * visible (it already is, unless they hid it). The website stays the one the
 * funnel read - changing it means going back to the website step, as the
 * design says. `business`: the profile is a Business one (a paid plan), the
 * only kind that shows a public email.
 */
export async function publishReviewedProfile(
  profileId: string,
  input: ReviewInput,
  context: { siteDomain: string; business: boolean },
  executor: Executor = db,
): Promise<{ ok: true; handle: string } | { ok: false; error: ReviewError }> {
  const name = clip(input.businessName, NAME_MAX);
  if (name.length < 2) return { ok: false, error: "name" };
  const handle = clip(input.handle, 60).toLowerCase().replace(/^@/, "");
  if (!isValidHandle(handle)) return { ok: false, error: "handle" };
  const websiteUrl = profileWebsiteUrl(clip(input.websiteUrl, 300));
  if (!websiteUrl) return { ok: false, error: "website" };
  if (context.siteDomain && hostOf(websiteUrl) !== hostOf(context.siteDomain)) return { ok: false, error: "website_changed" };
  const logo = input.logoUrl === undefined ? undefined : cleanLogoUrl(clip(input.logoUrl, 500));
  if (logo === null) return { ok: false, error: "logo" };
  const cover = input.coverUrl === undefined ? undefined : cleanLogoUrl(clip(input.coverUrl, 500));
  const email = context.business && input.email !== undefined ? String(input.email).trim().toLowerCase() : undefined;
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254)) return { ok: false, error: "email" };

  const [current] = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, coverUrl: clubProfiles.coverUrl })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!current) return { ok: false, error: "not_found" };
  if (handle !== current.handle) {
    const [taken] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.handle, handle)).limit(1);
    if (taken) return { ok: false, error: "handle_taken" };
  }

  try {
    await executor
      .update(clubProfiles)
      .set({
        businessName: name,
        handle,
        websiteUrl,
        category: clip(input.category, 60) || null,
        description: clip(input.description, DESCRIPTION_MAX) || null,
        ...(logo === undefined ? {} : { logoUrl: logo || null }),
        // The site's og:image only fills an empty cover: an uploaded one stays.
        ...(cover && !current.coverUrl ? { coverUrl: cover } : {}),
        visibility: "visible",
        hiddenAt: null,
      })
      .where(eq(clubProfiles.id, profileId));
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } } | null;
    if ((e?.code ?? e?.cause?.code) === "23505") return { ok: false, error: "handle_taken" };
    throw error;
  }

  if (email !== undefined) {
    await executor
      .insert(clubProfileContacts)
      .values({ profileId, email: email || null })
      .onConflictDoUpdate({ target: clubProfileContacts.profileId, set: { email: email || null, updatedAt: new Date() } });
  }
  return { ok: true, handle };
}

/** How long after a website is added the dashboard still offers its profile review. */
export const REVIEW_OFFER_DAYS = 14;

/**
 * Whether the dashboard shows "Your Network profile" for this website: it
 * has a profile, the website is new (REVIEW_OFFER_DAYS), and the owner has
 * not approved it on the review yet (`reviewed`: REVIEWED_COOKIE's value).
 */
export function offersReview(row: { profileId: string | null; websiteCreatedAt: Date } | null, reviewed: string | null, now: Date = new Date()): boolean {
  if (!row?.profileId) return false;
  if (reviewed && reviewed === row.profileId) return false;
  return now.getTime() - row.websiteCreatedAt.getTime() <= REVIEW_OFFER_DAYS * 86_400_000;
}

/** The website's profile for the dashboard's review card, or null when there is none. */
export async function reviewCardFacts(websiteId: string, executor: Executor = db): Promise<{ profileId: string | null; websiteCreatedAt: Date } | null> {
  const [row] = await executor
    .select({ profileId: clubProfiles.id, websiteCreatedAt: websites.createdAt })
    .from(websites)
    .leftJoin(clubProfiles, eq(clubProfiles.websiteId, websites.id))
    .where(eq(websites.id, websiteId))
    .limit(1);
  return row ?? null;
}
