"use server";

import { isLocale, DEFAULT_LOCALE } from "@/lib/i18n/config";

import { businessesToMeet } from "./meet";
import { MEET_MAX_OFFSET, type MeetBusiness } from "./meet-rules";
import { readListingType } from "./profile-look";
import { loadViewer } from "./viewer";

/** Meet Businesses' next ones (public profiles, for visitors too; the member's own marks when signed in). */
export async function moreToMeetAction(locale: string, type: string, offset: number): Promise<{ ok: true; total: number; businesses: MeetBusiness[] } | { ok: false }> {
  const from = Math.floor(Number(offset));
  if (!Number.isFinite(from) || from < 0 || from > MEET_MAX_OFFSET) return { ok: false };
  try {
    const viewer = await loadViewer();
    return { ok: true, ...(await businessesToMeet(viewer, { locale: isLocale(locale) ? locale : DEFAULT_LOCALE, type: readListingType(type), offset: from })) };
  } catch (error) {
    console.error("[club] more businesses to meet could not be read", error);
    return { ok: false };
  }
}
