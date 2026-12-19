import "server-only";

import { and, asc, eq, ilike, inArray, isNotNull, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";

import { listedProfileSql } from "@/lib/club/listing";
import { db, isDatabaseConfigured } from "@/lib/db";
import { clubProfiles, creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { TRUSTED_LOGOS_MAX, type TrustedLogo } from "./trusted-rules";

/**
 * "Already trusted by ... businesses registered on RepGet Network", under the
 * homepage's hero (client, 2026-12-19): a real number and the logos an
 * administrator picked (Admin -> Trusted logos, lib/admin/trusted-logos.ts).
 *
 * THE NUMBER counts the businesses the Network's Explore page lists
 * (lib/club/profiles.ts listDirectory: visible, its workspace still has a
 * member, not a social-network page), without RepGet's own team profiles.
 * A test keeps the two the same.
 *
 * THE PICKS are rows of credit_settings, the store of admin switches with a
 * number: key "home_trusted:<profile id>", value = its place, from 1. A
 * profile that is hidden, removed, no longer listed or without a logo is
 * simply not read here, so it leaves the homepage by itself, and comes back
 * if it is shown again.
 *
 * The homepage is rebuilt at most hourly (revalidate), and at once when an
 * administrator saves the logos.
 */
export const TRUSTED_LOGO_PREFIX = "home_trusted:";

/** A profile id: anything else would make Postgres refuse the whole query. */
export const isProfileId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export const trustedLogoKey = (profileId: string) => `${TRUSTED_LOGO_PREFIX}${profileId}`;

/** A profile the Network lists. */
const listed: SQL[] = [eq(clubProfiles.visibility, "visible"), listedProfileSql];

/** What the number counts: listed, and not one of RepGet's own. */
const listedBusiness: SQL[] = [...listed, isNull(clubProfiles.blogProfileId)];

/** What may be picked: listed, with a logo. RepGet's own profiles too (client, 2026-12-19: Image Studio and Dumitru Culiuc come first). */
const withLogo: SQL[] = [...listed, isNotNull(clubProfiles.logoUrl), ne(clubProfiles.logoUrl, "")];

const logoColumns = { id: clubProfiles.id, handle: clubProfiles.handle, name: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl };

const toLogo = (row: { id: string; handle: string; name: string; logoUrl: string | null }): TrustedLogo => ({ ...row, logoUrl: row.logoUrl ?? "" });

export async function countNetworkBusinesses(executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubProfiles)
    .where(and(...listedBusiness));
  return Number(row?.n ?? 0);
}

/** The picked profile ids in their order, whatever their state now. */
export async function readPickedIds(executor: Executor = db): Promise<string[]> {
  const rows = await executor
    .select({ key: creditSettings.key })
    .from(creditSettings)
    .where(like(creditSettings.key, `${TRUSTED_LOGO_PREFIX.replace("_", "\\_")}%`))
    .orderBy(asc(creditSettings.value), asc(creditSettings.key));
  return rows.map((row) => row.key.slice(TRUSTED_LOGO_PREFIX.length)).filter(isProfileId);
}

/** Those of these profiles that may be shown now, in the order given. */
export async function showableLogos(ids: string[], executor: Executor = db): Promise<TrustedLogo[]> {
  if (ids.length === 0) return [];
  const rows = await executor
    .select(logoColumns)
    .from(clubProfiles)
    .where(and(inArray(clubProfiles.id, ids), ...withLogo));
  const byId = new Map(rows.map((row) => [row.id, toLogo(row)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Businesses an administrator may pick, by name, @handle or website. */
export async function searchShowableLogos(query: string, limit: number, executor: Executor = db): Promise<TrustedLogo[]> {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const matches = words.map((word) => {
    const pattern = `%${word.replace(/^@/, "").replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
    return or(ilike(clubProfiles.businessName, pattern), ilike(clubProfiles.handle, pattern), ilike(clubProfiles.websiteUrl, pattern));
  });
  const rows = await executor
    .select(logoColumns)
    .from(clubProfiles)
    .where(and(...withLogo, ...matches))
    .orderBy(sql`lower(${clubProfiles.businessName}) asc`, asc(clubProfiles.id))
    .limit(limit);
  return rows.map(toLogo);
}

export type TrustedBusinesses = {
  /** Businesses listed on the Network; null when it could not be read (or there is none): no number is shown. */
  count: number | null;
  logos: TrustedLogo[];
};

/** What the homepage shows. Never fails the page: what cannot be read is left out. */
export async function trustedBusinesses(): Promise<TrustedBusinesses> {
  if (!isDatabaseConfigured()) return { count: null, logos: [] };
  const [count, logos] = await Promise.all([
    countNetworkBusinesses().catch((error: unknown) => {
      console.warn("[trusted-businesses] could not count the Network's businesses; leaving the number out", error);
      return null;
    }),
    readPickedIds()
      .then((ids) => showableLogos(ids.slice(0, TRUSTED_LOGOS_MAX)))
      .catch((error: unknown) => {
        console.warn("[trusted-businesses] could not read the picked logos; leaving them out", error);
        return [];
      }),
  ]);
  return { count: count || null, logos };
}
