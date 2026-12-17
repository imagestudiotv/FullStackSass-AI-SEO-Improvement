import "server-only";

import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, like, or, sql, type SQL } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import { blogPosts, blogProfiles, clubFollows, clubPosts, clubProfileContacts, clubProfiles, clubProfileUpvotes, clubRpEvents, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { ABOUT_MAX, DESCRIPTION_MAX, NAME_MAX, PINNED_HANDLES } from "./config";
import { syncDofollow } from "./dofollow";
import { notify } from "./notifications";
import { allocateHandle, displayHost, domainLabel, handleFromName, isListableWebsite, isValidHandle, profileWebsiteUrl } from "./handles";
import type { DofollowSource } from "./links";
import { listedProfileSql } from "./listing";
import { cleanOpenTo } from "./post-kinds";
import { businessProfileSql } from "./pro";
import type { ListingType } from "./profile-look";
import { cleanProfileLinks, cleanSocials, parseOtherLinks, readSocials, type ProfileLink, type Socials } from "./socials";

/**
 * Network profiles (docs/network.md): created for every listable website
 * and for RepGet's own blog profiles, read by the directory and the profile
 * page, edited in the dashboard.
 *
 * IDEMPOTENT CREATION. Every create path asks first and lets the unique
 * indexes (website, blog profile, handle) decide a race: the loser finds the
 * winner's row, or takes the next free handle.
 */

export type CreatedVia = "backfill" | "onboarding" | "team" | "sync";

/** True for Postgres's unique violation, however the driver wraps it. */
function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return (e?.code ?? e?.cause?.code) === "23505";
}

/** True for "relation does not exist" (before migration 0110). */
export function isMissingClubSchema(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === "42P01" || code === "42703";
}

/** A host without www, for matching a website to a team profile or a customer story. */
function hostOf(url: string | null | undefined): string {
  return displayHost(profileWebsiteUrl(url)).toLowerCase();
}

/** The first sentence (or the first DESCRIPTION_MAX characters) of a description. */
export function shortDescription(text: string | null | undefined): string | null {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  const sentence = clean.match(/^.{20,}?[.!?](\s|$)/)?.[0]?.trim() ?? clean;
  return sentence.length <= DESCRIPTION_MAX ? sentence : `${sentence.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`;
}

/** Handles already taken that start like `base` (base, base-2...). */
async function takenLike(base: string, executor: Executor): Promise<Set<string>> {
  const rows = await executor
    .select({ handle: clubProfiles.handle })
    .from(clubProfiles)
    .where(or(eq(clubProfiles.handle, base), like(clubProfiles.handle, `${base}-%`)));
  return new Set(rows.map((row) => row.handle));
}

/** Customer Stories profiles' addresses by website host, so /discover/<slug> -> /@<slug> keeps landing on the business. */
async function storySlugsByHost(executor: Executor): Promise<Map<string, string>> {
  const rows = await executor
    .selectDistinct({ slug: blogPosts.businessSlug, url: blogPosts.businessWebsiteUrl })
    .from(blogPosts)
    .where(and(isNotNull(blogPosts.businessSlug), isNotNull(blogPosts.businessWebsiteUrl)));
  const map = new Map<string, string>();
  for (const row of rows) {
    const host = hostOf(row.url);
    if (host && row.slug && isValidHandle(row.slug) && !map.has(host)) map.set(host, row.slug);
  }
  return map;
}

/** Blog profile slugs, which belong to RepGet's own profiles. */
async function teamSlugs(executor: Executor): Promise<Set<string>> {
  const rows = await executor.select({ slug: blogProfiles.slug }).from(blogProfiles);
  return new Set(rows.map((row) => row.slug));
}

type InsertProfile = typeof clubProfiles.$inferInsert;

/** Inserts with the first free handle from `preferred`, retrying a handle race; the row's id, and whether this call inserted it. */
async function insertWithHandle(values: Omit<InsertProfile, "handle">, preferred: string, reserved: Set<string>, executor: Executor): Promise<{ id: string; inserted: boolean } | null> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const taken = await takenLike(preferred, executor);
    for (const word of reserved) taken.add(word);
    const handle = allocateHandle(preferred, taken);
    try {
      const [row] = await executor
        .insert(clubProfiles)
        .values({ ...values, handle })
        .onConflictDoNothing()
        .returning({ id: clubProfiles.id });
      if (row) return { id: row.id, inserted: true };
      // A conflict on the website or blog profile: someone else created it - theirs stands.
      if (values.websiteId) {
        const [existing] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.websiteId, values.websiteId)).limit(1);
        if (existing) return { id: existing.id, inserted: false };
      }
      if (values.blogProfileId) {
        const [existing] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.blogProfileId, values.blogProfileId)).limit(1);
        if (existing) return { id: existing.id, inserted: false };
      }
      // Otherwise the handle was taken meanwhile: try the next one.
      reserved.add(handle);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      reserved.add(handle);
    }
  }
  return null;
}

/**
 * RepGet's own profiles (blog_profiles: RepGet, Dumitru Culiuc, Image
 * Studio) as Network profiles, with their blog slugs as handles, so their
 * blog comments open /@<slug>. A website already in the Network with the
 * team profile's link is that profile (it is linked, not duplicated).
 * Returns the ids created.
 */
export async function ensureTeamClubProfiles(executor: Executor = db): Promise<string[]> {
  const team = await executor
    .select({ id: blogProfiles.id, name: blogProfiles.name, slug: blogProfiles.slug, pictureUrl: blogProfiles.pictureUrl, linkUrl: blogProfiles.linkUrl })
    .from(blogProfiles)
    .where(eq(blogProfiles.active, true))
    .orderBy(asc(blogProfiles.sortOrder), asc(blogProfiles.name));
  const created: string[] = [];
  for (const profile of team) {
    const [linked] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.blogProfileId, profile.id)).limit(1);
    if (linked) continue;
    const host = hostOf(profile.linkUrl);
    // The same business already listed through its website: link it to the team profile.
    if (host) {
      const sameSite = await executor
        .select({ id: clubProfiles.id, handle: clubProfiles.handle, websiteUrl: clubProfiles.websiteUrl })
        .from(clubProfiles)
        .where(isNull(clubProfiles.blogProfileId));
      const match = sameSite.find((row) => hostOf(row.websiteUrl) === host);
      if (match) {
        const slugFree = isValidHandle(profile.slug) && (await takenLike(profile.slug, executor)).has(profile.slug) === false;
        await executor
          .update(clubProfiles)
          .set({ blogProfileId: profile.id, ...(slugFree ? { handle: profile.slug } : {}) })
          .where(eq(clubProfiles.id, match.id));
        continue;
      }
    }
    const id = await insertWithHandle(
      {
        blogProfileId: profile.id,
        businessName: profile.name.trim().slice(0, NAME_MAX) || "RepGet",
        logoUrl: profile.pictureUrl,
        websiteUrl: profileWebsiteUrl(profile.linkUrl),
        createdVia: "team",
      },
      isValidHandle(profile.slug) ? profile.slug : handleFromName(profile.name) ?? "repget",
      new Set(),
      executor,
    );
    if (id?.inserted) created.push(id.id);
  }
  return created;
}

/**
 * The website's profile: created when it has none and the website is
 * listable (lib/club/handles.ts isListableWebsite); null for an unknown or
 * unlistable website. `created` says whether this call made it.
 */
export async function ensureClubProfileForWebsite(
  websiteId: string,
  via: CreatedVia,
  executor: Executor = db,
  context?: { stories?: Map<string, string>; team?: Set<string> },
): Promise<{ id: string; created: boolean } | null> {
  const [existing] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.websiteId, websiteId)).limit(1);
  if (existing) return { id: existing.id, created: false };
  const [site] = await executor
    .select({
      id: websites.id,
      organizationId: websites.organizationId,
      url: websites.url,
      domain: websites.domain,
      brandName: websites.brandName,
      description: websites.description,
      industry: websites.industry,
      country: websites.country,
      status: websites.status,
    })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site || !isListableWebsite(site)) return null;
  const websiteUrl = profileWebsiteUrl(site.url) ?? profileWebsiteUrl(site.domain);
  const host = hostOf(websiteUrl);

  // A team profile for the same business (Image Studio's website): the website joins it.
  const teamRows = await executor
    .select({ id: clubProfiles.id, websiteUrl: clubProfiles.websiteUrl })
    .from(clubProfiles)
    .where(and(isNotNull(clubProfiles.blogProfileId), isNull(clubProfiles.websiteId)));
  const team = teamRows.find((row) => host && hostOf(row.websiteUrl) === host);
  if (team) {
    const [claimed] = await executor
      .update(clubProfiles)
      .set({ websiteId: site.id, organizationId: site.organizationId })
      .where(and(eq(clubProfiles.id, team.id), isNull(clubProfiles.websiteId)))
      .returning({ id: clubProfiles.id });
    if (claimed) {
      await syncDofollow([claimed.id], executor);
      return { id: claimed.id, created: false };
    }
  }

  const stories = context?.stories ?? (await storySlugsByHost(executor));
  const reserved = new Set(context?.team ?? (await teamSlugs(executor)));
  const storySlug = host ? stories.get(host) : undefined;
  const name = (site.brandName ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || displayHost(websiteUrl) || site.domain;
  const preferred = storySlug && !reserved.has(storySlug) ? storySlug : (handleFromName(site.brandName, site.domain) ?? (domainLabel(site.domain) || "business"));
  const about = String(site.description ?? "").trim().slice(0, ABOUT_MAX) || null;
  const id = await insertWithHandle(
    {
      websiteId: site.id,
      organizationId: site.organizationId,
      businessName: name,
      description: shortDescription(site.description),
      about,
      websiteUrl,
      category: site.industry?.trim().slice(0, 60) || null,
      country: site.country?.trim().slice(0, 60) || null,
      createdVia: via,
    },
    preferred,
    reserved,
    executor,
  );
  if (!id) return null;
  if (id.inserted) {
    await syncDofollow([id.id], executor);
    // "Welcome to RepGet Network" (design notification seed), once per profile.
    await notify({ profileId: id.id, kind: "welcome", dedupeKey: "welcome" }, executor);
  }
  return { id: id.id, created: id.inserted };
}

/**
 * Every existing listable website's profile, and the team profiles first
 * (they keep their blog slugs). Idempotent: run it twice and the second run
 * creates nothing. Returns what it did and the workspaces that got a new
 * profile (for the one-per-owner "your profile is live" email).
 */
export async function backfillClubProfiles(executor: Executor = db): Promise<{ created: number; existing: number; skipped: number; organizations: string[] }> {
  await ensureTeamClubProfiles(executor);
  const [stories, team] = await Promise.all([storySlugsByHost(executor), teamSlugs(executor)]);
  const sites = await executor.select({ id: websites.id, organizationId: websites.organizationId }).from(websites).orderBy(asc(websites.createdAt), asc(websites.id));
  let created = 0;
  let existing = 0;
  let skipped = 0;
  const organizations = new Set<string>();
  for (const site of sites) {
    const result = await ensureClubProfileForWebsite(site.id, "backfill", executor, { stories, team });
    if (!result) skipped += 1;
    else if (result.created) {
      created += 1;
      organizations.add(site.organizationId);
    } else existing += 1;
  }
  return { created, existing, skipped, organizations: [...organizations] };
}

/* ------------------------------------------------------------------------- */
/* Reads                                                                      */
/* ------------------------------------------------------------------------- */

const upvoteCount = sql<number>`(select count(*)::int from ${clubProfileUpvotes} u where u.profile_id = "club_profiles"."id")`;
/** The upvotes that order the lists: those from the business's own account are shown but have no weight (18 Dec 2026). */
const upvoteWeight = sql<number>`(select count(*)::int from ${clubProfileUpvotes} u where u.profile_id = "club_profiles"."id" and not u.same_account)`;
const followerCount = sql<number>`(select count(*)::int from ${clubFollows} f where f.followed_profile_id = "club_profiles"."id")`;
const followingCount = sql<number>`(select count(*)::int from ${clubFollows} f where f.follower_profile_id = "club_profiles"."id")`;
/** The reputation total (club_rp_events, the ledger lib/club/reputation.ts sums). */
const rpCount = sql<number>`(select coalesce(sum(r.amount), 0)::int from ${clubRpEvents} r where r.profile_id = "club_profiles"."id")`;
const postCount = sql<number>`(select count(*)::int from ${clubPosts} p where p.profile_id = "club_profiles"."id" and p.removed_at is null and p.deleted_at is null)`;

/** Exported for the sponsored places (lib/club/promotions.ts), which list the same cards. */
export const cardColumns = {
  id: clubProfiles.id,
  handle: clubProfiles.handle,
  businessName: clubProfiles.businessName,
  description: clubProfiles.description,
  logoUrl: clubProfiles.logoUrl,
  websiteUrl: clubProfiles.websiteUrl,
  category: clubProfiles.category,
  country: clubProfiles.country,
  dofollowSource: clubProfiles.dofollowSource,
  dofollowUntil: clubProfiles.dofollowUntil,
  blogProfileId: clubProfiles.blogProfileId,
  createdAt: clubProfiles.createdAt,
  upvotes: upvoteCount,
  followers: followerCount,
  pro: businessProfileSql,
  following: followingCount,
  rp: rpCount,
};

export type ClubCard = {
  id: string;
  handle: string;
  businessName: string;
  description: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  category: string | null;
  country: string | null;
  dofollowSource: DofollowSource;
  dofollowUntil: Date | null;
  /** RepGet's own profile. */
  team: boolean;
  /** A Business now (lib/club/pro.ts businessProfileSql; not the free reward days): labelled "Business" and listed before the free "Website" profiles. */
  pro: boolean;
  createdAt: Date;
  upvotes: number;
  followers: number;
  /** The reputation total (the rank emblem); 0 when not read. */
  rp?: number;
  /** Profiles it follows (the connections modal's toggle). */
  following?: number;
};

export function card(row: {
  id: string;
  handle: string;
  businessName: string;
  description: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  category: string | null;
  country: string | null;
  dofollowSource: string;
  dofollowUntil: Date | null;
  blogProfileId: string | null;
  createdAt: Date;
  upvotes: number;
  followers: number;
  pro?: boolean | null;
  rp?: number;
  following?: number;
}): ClubCard {
  const { blogProfileId, ...rest } = row;
  return {
    ...rest,
    rp: Number(row.rp ?? 0),
    following: Number(row.following ?? 0),
    dofollowSource: (["plan", "purchase", "badge"].includes(row.dofollowSource) ? row.dofollowSource : "none") as DofollowSource,
    team: blogProfileId !== null,
    pro: row.pro === true || blogProfileId !== null,
    upvotes: Number(row.upvotes),
    followers: Number(row.followers),
  };
}

/**
 * The directory's order: pinned handles (Image Studio), then the Business
 * profiles (Network Pro: a team profile, a Grow/Scale plan or a Pro
 * membership), then the free Website profiles (Daniel, 2026-12-08: "put the
 * business first in the list ... by the reputation, and under are going the
 * free websites"); inside each, reputation total, profile upvotes, name.
 */
function directoryOrder(): SQL[] {
  const pinned = PINNED_HANDLES.length
    ? sql`case when ${clubProfiles.handle} in (${sql.join(
        PINNED_HANDLES.map((handle) => sql`${handle}`),
        sql`, `,
      )}) then 0 else 1 end`
    : sql`1`;
  return [pinned, sql`case when ${businessProfileSql} then 0 else 1 end`, sql`${rpCount} desc`, sql`${upvoteWeight} desc`, sql`lower(${clubProfiles.businessName}) asc`, asc(clubProfiles.id)];
}

export type DirectoryQuery = { q?: string; category?: string; type?: ListingType; limit: number; offset?: number };

/** Visible profiles in the directory's order, filtered by a search and a category; with the total matching. */
export async function listDirectory(query: DirectoryQuery, executor: Executor = db): Promise<{ total: number; entries: ClubCard[] }> {
  const words = String(query.q ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  const conditions: (SQL | undefined)[] = [eq(clubProfiles.visibility, "visible"), listedProfileSql];
  for (const word of words) {
    const pattern = `%${word.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
    conditions.push(
      or(
        ilike(clubProfiles.businessName, pattern),
        ilike(clubProfiles.handle, pattern),
        ilike(clubProfiles.description, pattern),
        ilike(clubProfiles.category, pattern),
        ilike(clubProfiles.country, pattern),
        ilike(clubProfiles.websiteUrl, pattern),
      ),
    );
  }
  if (query.category) conditions.push(eq(clubProfiles.category, query.category));
  if (query.type === "business") conditions.push(businessProfileSql);
  if (query.type === "web") conditions.push(sql`not ${businessProfileSql}`);
  const where = and(...conditions);
  const [countRow] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfiles).where(where);
  const rows = await executor
    .select(cardColumns)
    .from(clubProfiles)
    .where(where)
    .orderBy(...directoryOrder())
    .limit(query.limit)
    .offset(query.offset ?? 0);
  return { total: Number(countRow?.n ?? 0), entries: rows.map(card) };
}

/** The categories the visible profiles use, most common first (the directory's filter). */
export async function directoryCategories(executor: Executor = db): Promise<string[]> {
  const rows = await executor
    .select({ category: clubProfiles.category, n: sql<number>`count(*)::int` })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql, isNotNull(clubProfiles.category)))
    .groupBy(clubProfiles.category)
    .orderBy(sql`count(*) desc`, asc(clubProfiles.category))
    .limit(30);
  return rows.map((row) => row.category).filter((value): value is string => Boolean(value));
}

/** The most upvoted visible profiles (the right rail's "Explore people & businesses"). */
export async function miniRanking(limit = 3, executor: Executor = db): Promise<ClubCard[]> {
  const rows = await executor
    .select(cardColumns)
    .from(clubProfiles)
    .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .orderBy(sql`${upvoteWeight} desc`, desc(clubProfiles.createdAt))
    .limit(limit);
  return rows.map(card);
}

export type ClubProfilePage = ClubCard & {
  about: string | null;
  /** "removed": an administrator took it out (a 404 for everyone). */
  visibility: "visible" | "hidden" | "removed";
  organizationId: string | null;
  websiteId: string | null;
  following: number;
  posts: number;
  /** Badge check facts, for the owner's view. */
  badgeOk: boolean;
  badgeCheckedAt: Date | null;
  /** Listed in the Network (lib/club/listing.ts): false for a workspace left with no members or a social-network page - a 404 but for its owner. */
  listed?: boolean;
};

/** One profile by handle (any visibility: the page decides who may see a hidden one); null when there is none. */
export async function getProfileByHandle(handle: string, executor: Executor = db): Promise<ClubProfilePage | null> {
  const clean = String(handle ?? "").toLowerCase();
  if (!isValidHandle(clean) && !/^[a-z0-9-]{2,40}$/.test(clean)) return null;
  const [row] = await executor
    .select({
      ...cardColumns,
      about: clubProfiles.about,
      visibility: clubProfiles.visibility,
      organizationId: clubProfiles.organizationId,
      websiteId: clubProfiles.websiteId,
      following: followingCount,
      posts: postCount,
      badgeOk: clubProfiles.badgeOk,
      badgeCheckedAt: clubProfiles.badgeCheckedAt,
      listed: listedProfileSql,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.handle, clean))
    .limit(1);
  if (!row) return null;
  const { about, visibility, organizationId, websiteId, following, posts, badgeOk, badgeCheckedAt, listed, ...rest } = row;
  return {
    ...card(rest),
    about,
    visibility: visibility === "hidden" || visibility === "removed" ? visibility : "visible",
    organizationId,
    websiteId,
    following: Number(following),
    posts: Number(posts),
    badgeOk,
    badgeCheckedAt,
    listed: listed !== false,
  };
}

/** Handles of the given blog profiles' Network profiles (visible ones), for blog comments. */
export async function handlesForBlogProfiles(blogProfileIds: string[], executor: Executor = db): Promise<Map<string, string>> {
  if (blogProfileIds.length === 0) return new Map();
  const rows = await executor
    .select({ blogProfileId: clubProfiles.blogProfileId, handle: clubProfiles.handle })
    .from(clubProfiles)
    .where(and(inArray(clubProfiles.blogProfileId, blogProfileIds), eq(clubProfiles.visibility, "visible")));
  return new Map(rows.filter((row) => row.blogProfileId).map((row) => [row.blogProfileId as string, row.handle]));
}

/**
 * Each account's first visible Network profile's handle (its workspace's
 * oldest), for linking a blog commenter's name to /@<handle>.
 */
export async function handlesForUsers(userIds: string[], executor: Executor = db): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = await executor.execute<{ user_id: string; handle: string }>(sql`
    select distinct on (m.user_id) m.user_id, p.handle
    from member m
    join ${clubProfiles} p on p.organization_id = m.organization_id and p.visibility = 'visible'
    where m.user_id in (${sql.join(
      userIds.map((id) => sql`${id}`),
      sql`, `,
    )})
    order by m.user_id, p.created_at asc, p.id asc
  `);
  const list = Array.isArray(rows) ? rows : ((rows as { rows?: { user_id: string; handle: string }[] }).rows ?? []);
  return new Map(list.map((row) => [row.user_id, row.handle]));
}

/* ------------------------------------------------------------------------- */
/* Edits                                                                      */
/* ------------------------------------------------------------------------- */

export type ProfileEdit = {
  businessName: string;
  handle: string;
  description: string;
  about: string;
  websiteUrl: string;
  category: string;
  country: string;
  /** Left out: unchanged (the logo is uploaded from the profile, lib/club/profile-images.ts). */
  logoUrl?: string;
  /** The public contact email (club_profile_contacts); left out: unchanged. */
  email?: string;
  /**
   * "Additional website pages": the rows { label, url } of Edit profile (12 Dec 2026), or the older
   * text, one "Label | https://..." or plain address per line (lib/club/socials.ts); left out: unchanged.
   */
  links?: string | ProfileLink[];
  /** "Social network links" by platform key (lib/club/socials.ts SOCIAL_PLATFORMS); left out: unchanged. */
  socials?: Record<string, string>;
  /** "Open to" (post-kinds.ts OPEN_TO_KEYS; matching, the search's intention filter); left out: unchanged, []: nothing. */
  openTo?: string[];
};

export type EditError = "name" | "handle_format" | "handle_taken" | "website" | "logo" | "not_found" | "required" | "description" | "email" | "links_format" | "links_limit" | "links_url" | "socials";

function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** An https picture address or a site path; "" for none; null when invalid. */
export function cleanLogoUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  if (/^\/images\/[\w./-]+$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Saves the edit form (the design's profileModal): category, country and
 * the short description are required; the handle is checked for format and
 * taken-ness; the public email goes to the contact details; "other website
 * links" are limited by plan (`pro`: 8, else 4, the website counted) and a
 * link on a social network fills that empty Socials field instead.
 */
export async function updateClubProfile(
  profileId: string,
  input: ProfileEdit,
  executor: Executor = db,
  options: { pro?: boolean } = {},
): Promise<{ ok: true; handle: string } | { ok: false; error: EditError; limit?: number; index?: number; key?: string }> {
  const name = clip(input.businessName, NAME_MAX);
  if (name.length < 2) return { ok: false, error: "name" };
  const handle = clip(input.handle, 60).toLowerCase().replace(/^@/, "");
  if (!isValidHandle(handle)) return { ok: false, error: "handle_format" };
  if (!clip(input.category, 60) || !clip(input.country, 60)) return { ok: false, error: "required" };
  if (!clip(input.description, DESCRIPTION_MAX)) return { ok: false, error: "description" };
  const website = clip(input.websiteUrl, 300);
  const websiteUrl = website ? profileWebsiteUrl(website) : null;
  if (website && !websiteUrl) return { ok: false, error: "website" };
  const logo = input.logoUrl === undefined ? undefined : cleanLogoUrl(clip(input.logoUrl, 500));
  if (logo === null) return { ok: false, error: "logo" };
  const email = input.email === undefined ? undefined : String(input.email).trim().toLowerCase();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254)) return { ok: false, error: "email" };
  const [current] = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, socials: clubProfiles.socials })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!current) return { ok: false, error: "not_found" };
  let socials: Socials | undefined;
  if (input.socials !== undefined) {
    const cleaned = cleanSocials(input.socials ?? {});
    if (!cleaned.ok) return { ok: false, error: "socials", key: cleaned.key };
    socials = cleaned.socials;
  }
  let links: { links: ProfileLink[]; socials: Socials } | undefined;
  if (input.links !== undefined) {
    const base = { hasWebsite: Boolean(websiteUrl), pro: options.pro === true, socials: socials ?? readSocials(current.socials) };
    if (Array.isArray(input.links)) {
      const cleaned = cleanProfileLinks(input.links.slice(0, 40), base);
      if (!cleaned.ok) return cleaned.error === "limit" ? { ok: false, error: "links_limit", limit: cleaned.limit } : cleaned.error === "url" ? { ok: false, error: "links_url", index: cleaned.index } : { ok: false, error: "links_format" };
      links = { links: cleaned.links, socials: cleaned.socials };
    } else {
      const parsed = parseOtherLinks(String(input.links), base);
      if (!parsed.ok) return parsed.error === "limit" ? { ok: false, error: "links_limit", limit: parsed.limit } : { ok: false, error: "links_format" };
      links = { links: parsed.links, socials: parsed.socials };
    }
  }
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
        description: clip(input.description, DESCRIPTION_MAX) || null,
        about: String(input.about ?? "").trim().slice(0, ABOUT_MAX) || null,
        websiteUrl,
        category: clip(input.category, 60) || null,
        country: clip(input.country, 60) || null,
        ...(logo === undefined ? {} : { logoUrl: logo || null }),
        ...(Array.isArray(input.openTo) ? { openTo: cleanOpenTo(input.openTo) } : {}),
        ...(links ? { links: links.links, socials: links.socials } : socials ? { socials } : {}),
      })
      .where(eq(clubProfiles.id, profileId));
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "handle_taken" };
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

/**
 * What a published (or edited) introduction says the business is open to,
 * added to what its profile already says: an introduction names one or two
 * things, and the rest stays the owner's choice in Edit profile.
 */
export async function addProfileOpenTo(profileId: string, openTo: unknown, executor: Executor = db): Promise<void> {
  const added = cleanOpenTo(openTo);
  if (added.length === 0) return;
  const [row] = await executor.select({ openTo: clubProfiles.openTo }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  if (!row) return;
  const before = cleanOpenTo(row.openTo);
  const after = cleanOpenTo([...before, ...added]);
  if (after.length > before.length) await executor.update(clubProfiles).set({ openTo: after }).where(eq(clubProfiles.id, profileId));
}

/** Shows or hides one profile (the owner's switch); a profile an administrator removed stays removed. */
export async function setProfileVisibility(profileId: string, visible: boolean, executor: Executor = db): Promise<void> {
  await executor
    .update(clubProfiles)
    .set({ visibility: visible ? "visible" : "hidden", hiddenAt: visible ? null : new Date() })
    .where(and(eq(clubProfiles.id, profileId), sql`${clubProfiles.visibility} <> 'removed'`));
}

/**
 * An administrator takes a spam profile out of the Network (Daniel,
 * 2026-12-08: "cancel any website from the directory with one X"): state
 * "removed", so every list, search, the feed, the sitemap and /@handle
 * (404) leave it out - they all read visibility = 'visible' - and the owner
 * can neither show it again nor act as it (lib/club/ownership.ts). Undone
 * by restoreClubProfile (Admin -> Growth Club). Returns whether it changed.
 */
export async function removeClubProfile(profileId: string, removedBy: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  const rows = await executor
    .update(clubProfiles)
    .set({ visibility: "removed", removedAt: now, removedBy })
    .where(and(eq(clubProfiles.id, profileId), sql`${clubProfiles.visibility} <> 'removed'`))
    .returning({ id: clubProfiles.id });
  return rows.length > 0;
}

/** Puts a removed profile back in the Network, visible. Returns whether it changed. */
export async function restoreClubProfile(profileId: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubProfiles)
    .set({ visibility: "visible", removedAt: null, removedBy: null, hiddenAt: null })
    .where(and(eq(clubProfiles.id, profileId), eq(clubProfiles.visibility, "removed")))
    .returning({ id: clubProfiles.id });
  return rows.length > 0;
}

/** The removed profiles, latest first (Admin -> Growth Club, with Restore). */
export async function listRemovedProfiles(limit = 100, executor: Executor = db) {
  return executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, websiteUrl: clubProfiles.websiteUrl, removedAt: clubProfiles.removedAt, removedBy: clubProfiles.removedBy })
    .from(clubProfiles)
    .where(eq(clubProfiles.visibility, "removed"))
    .orderBy(desc(clubProfiles.removedAt))
    .limit(limit);
}

/** The one-click link in the "your profile is live" email: every profile of the workspace hidden. Returns how many. */
export async function hideOrganizationProfiles(organizationId: string, executor: Executor = db): Promise<number> {
  const rows = await executor
    .update(clubProfiles)
    .set({ visibility: "hidden", hiddenAt: new Date() })
    .where(and(eq(clubProfiles.organizationId, organizationId), eq(clubProfiles.visibility, "visible")))
    .returning({ id: clubProfiles.id });
  return rows.length;
}

/** The workspace's profiles, for the hide page. */
export async function organizationProfiles(organizationId: string, executor: Executor = db) {
  return executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, visibility: clubProfiles.visibility })
    .from(clubProfiles)
    .where(eq(clubProfiles.organizationId, organizationId))
    .orderBy(asc(clubProfiles.createdAt));
}

/** Visible profiles for the sitemap (/@<handle>); empty before migration 0110. */
export async function clubSitemapProfiles(executor: Executor = db): Promise<{ handle: string; updatedAt: Date }[]> {
  if (executor === db && !isDatabaseConfigured()) return [];
  try {
    return await executor
      .select({ handle: clubProfiles.handle, updatedAt: clubProfiles.updatedAt })
      .from(clubProfiles)
      .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql))
      .orderBy(asc(clubProfiles.handle))
      .limit(45_000);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return [];
  }
}
