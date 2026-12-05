import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfileContacts, clubProfiles, clubShowcaseItems } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { SHOWCASE_ICONS, SHOWCASE_ITEMS, SHOWCASE_TEXT_MAX, SHOWCASE_TITLE_MAX, type ShowcaseIcon } from "./pay-config";
import { showcaseUnlocked } from "./purchases";

/**
 * Two profile extras (docs/network.md): the three-item showcase (bought
 * once for EUR 4.99 by any plan - the design does not gate it on Pro;
 * purchases.ts showcaseUnlocked) and the public contact details (every
 * plan: the design's Contact card). Business information only. Links out
 * are marked "sponsored" on the page, as the design says of the showcase.
 */

export type ShowcaseItem = { position: number; title: string; description: string | null; url: string | null; imageUrl: string | null; icon: ShowcaseIcon };

export function showcaseIcon(value: string | null | undefined): ShowcaseIcon {
  return (SHOWCASE_ICONS as readonly string[]).includes(String(value)) ? (value as ShowcaseIcon) : "box";
}

/** The showcase is on: bought, or one of RepGet's own profiles (they have every extra and nothing to bill). */
export async function showcaseActive(profileId: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor.select({ blogProfileId: clubProfiles.blogProfileId }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  if (!row) return false;
  return row.blogProfileId !== null || (await showcaseUnlocked(profileId, executor));
}

export async function listShowcase(profileId: string, executor: Executor = db): Promise<ShowcaseItem[]> {
  const rows = await executor
    .select({ position: clubShowcaseItems.position, title: clubShowcaseItems.title, description: clubShowcaseItems.description, url: clubShowcaseItems.url, imageUrl: clubShowcaseItems.imageUrl, icon: clubShowcaseItems.icon })
    .from(clubShowcaseItems)
    .where(eq(clubShowcaseItems.profileId, profileId))
    .orderBy(asc(clubShowcaseItems.position));
  return rows.map((row) => ({ ...row, icon: showcaseIcon(row.icon) }));
}

/** An http(s) address, or null; `httpsOnly` for images (the page loads them). */
export function cleanUrl(raw: string | null | undefined, httpsOnly = false): string | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && (httpsOnly || url.protocol !== "http:")) return "invalid";
    if (!url.hostname.includes(".") || url.username || url.password) return "invalid";
    return url.href.slice(0, 500);
  } catch {
    return "invalid";
  }
}

export type ShowcaseError = "position" | "title" | "description" | "url" | "image";

export async function saveShowcaseItem(
  profileId: string,
  input: { position: number; title: string; description?: string | null; url?: string | null; imageUrl?: string | null; icon?: string | null },
  executor: Executor = db,
): Promise<{ ok: true } | { ok: false; error: ShowcaseError }> {
  const position = Number(input.position);
  if (!Number.isInteger(position) || position < 1 || position > SHOWCASE_ITEMS) return { ok: false, error: "position" };
  const title = String(input.title ?? "").trim();
  if (!title || title.length > SHOWCASE_TITLE_MAX) return { ok: false, error: "title" };
  const description = String(input.description ?? "").trim();
  if (description.length > SHOWCASE_TEXT_MAX) return { ok: false, error: "description" };
  const url = cleanUrl(input.url);
  if (url === "invalid") return { ok: false, error: "url" };
  const imageUrl = cleanUrl(input.imageUrl, true);
  if (imageUrl === "invalid") return { ok: false, error: "image" };
  const values = { title, description: description || null, url, imageUrl, icon: showcaseIcon(input.icon), updatedAt: new Date() };
  await executor
    .insert(clubShowcaseItems)
    .values({ profileId, position, ...values })
    .onConflictDoUpdate({ target: [clubShowcaseItems.profileId, clubShowcaseItems.position], set: values });
  return { ok: true };
}

export async function removeShowcaseItem(profileId: string, position: number, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .delete(clubShowcaseItems)
    .where(and(eq(clubShowcaseItems.profileId, profileId), eq(clubShowcaseItems.position, Number(position))))
    .returning({ id: clubShowcaseItems.id });
  return rows.length > 0;
}

export type Contacts = { email: string | null; phone: string | null; contactUrl: string | null; bookingUrl: string | null };

export async function getContacts(profileId: string, executor: Executor = db): Promise<Contacts | null> {
  const [row] = await executor
    .select({ email: clubProfileContacts.email, phone: clubProfileContacts.phone, contactUrl: clubProfileContacts.contactUrl, bookingUrl: clubProfileContacts.bookingUrl })
    .from(clubProfileContacts)
    .where(eq(clubProfileContacts.profileId, profileId))
    .limit(1);
  return row ?? null;
}

export type ContactsError = "email" | "phone" | "contact_url" | "booking_url";

export async function saveContacts(profileId: string, input: Partial<Contacts>, executor: Executor = db): Promise<{ ok: true } | { ok: false; error: ContactsError }> {
  const email = String(input.email ?? "").trim().toLowerCase();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254)) return { ok: false, error: "email" };
  const phone = String(input.phone ?? "").trim();
  // The design's rule (editContactDetails).
  if (phone && !/^[+0-9() .-]{5,30}$/.test(phone)) return { ok: false, error: "phone" };
  const contactUrl = cleanUrl(input.contactUrl);
  if (contactUrl === "invalid") return { ok: false, error: "contact_url" };
  const bookingUrl = cleanUrl(input.bookingUrl);
  if (bookingUrl === "invalid") return { ok: false, error: "booking_url" };
  const values = { email: email || null, phone: phone || null, contactUrl, bookingUrl, updatedAt: new Date() };
  await executor.insert(clubProfileContacts).values({ profileId, ...values }).onConflictDoUpdate({ target: clubProfileContacts.profileId, set: values });
  return { ok: true };
}
