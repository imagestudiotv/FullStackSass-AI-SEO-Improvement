import "server-only";

import { randomBytes } from "node:crypto";
import { promises as dns } from "node:dns";

import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, clubVerifications } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { safeFetch } from "@/lib/net/safe-fetch";

import { fetchHomepage } from "./badge";
import { badgeLinksToRepget } from "./badge-rules";
import { syncDofollow } from "./dofollow";
import { VERIFY_COOLDOWN_SECONDS, VERIFY_FILE_PATH, VERIFY_TOKEN_PREFIX } from "./engage-config";
import { fileHasToken, metaHasToken, txtHasToken, verificationDomain } from "./engage-rules";
import { notify } from "./notifications";
import { canActAs } from "./ownership";
import { awardRp } from "./reputation";

/**
 * Verification & badge (/network/verify; design verifyPage): domain
 * ownership proven by a DNS TXT record, a meta tag on the homepage or a file
 * at the site's root, each holding the profile's token, checked on the
 * server (DNS through the system resolver; the page and the file through
 * the safe fetch, public internet only). Verified shows a chip on the
 * profile and earns +100 reputation once. It confirms ownership - never a
 * followed backlink (that is the badge or a plan).
 */

export type VerifyMethod = "dns" | "meta" | "file";
export const VERIFY_METHODS: readonly VerifyMethod[] = ["dns", "meta", "file"];

export type OwnershipDeps = {
  resolveTxt: (domain: string) => Promise<string[][]>;
  fetchText: (url: string) => Promise<string | null>;
};

const FETCH_TIMEOUT_MS = 12_000;

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await safeFetch(url, {
      headers: { "user-agent": "RepGetNetworkVerify/1.0 (+https://www.repget.com/network/verify)", accept: "text/html,text/plain" },
      timeoutMs: FETCH_TIMEOUT_MS,
      maxBytes: 600_000,
      overflow: "truncate",
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

export const REAL_DEPS: OwnershipDeps = {
  resolveTxt: async (domain) => {
    try {
      return await dns.resolveTxt(domain);
    } catch {
      return [];
    }
  },
  fetchText,
};

/** Whether `domain` publishes `token` by `method` (the server-side check). */
export async function checkOwnership(input: { domain: string; token: string; method: VerifyMethod }, deps: OwnershipDeps = REAL_DEPS): Promise<boolean> {
  if (input.method === "dns") {
    const [root, www] = await Promise.all([deps.resolveTxt(input.domain), deps.resolveTxt(`www.${input.domain}`)]);
    return txtHasToken(root, input.token) || txtHasToken(www, input.token);
  }
  if (input.method === "meta") {
    for (const url of [`https://${input.domain}/`, `https://www.${input.domain}/`]) {
      const html = await deps.fetchText(url);
      if (html !== null) return metaHasToken(html, input.token);
    }
    return false;
  }
  for (const url of [`https://${input.domain}${VERIFY_FILE_PATH}`, `https://www.${input.domain}${VERIFY_FILE_PATH}`]) {
    const text = await deps.fetchText(url);
    if (text !== null && fileHasToken(text, input.token)) return true;
  }
  return false;
}

function newToken(): string {
  return `${VERIFY_TOKEN_PREFIX}${randomBytes(12).toString("hex")}`;
}

export type VerificationState = {
  domain: string | null;
  token: string | null;
  verified: boolean;
  method: VerifyMethod | null;
  verifiedAt: Date | null;
  lastCheckedAt: Date | null;
  lastError: string | null;
};

/**
 * The profile's verification for its CURRENT website domain, created with a
 * fresh token when there is none (or the website moved to another domain:
 * a new domain is a new proof).
 */
export async function ensureVerification(profileId: string, executor: Executor = db): Promise<VerificationState> {
  const [profile] = await executor.select({ websiteUrl: clubProfiles.websiteUrl }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  const domain = verificationDomain(profile?.websiteUrl);
  if (!domain) return { domain: null, token: null, verified: false, method: null, verifiedAt: null, lastCheckedAt: null, lastError: null };
  const [row] = await executor.select().from(clubVerifications).where(eq(clubVerifications.profileId, profileId)).limit(1);
  if (row && row.domain === domain) {
    return {
      domain,
      token: row.token,
      verified: row.verifiedAt !== null,
      method: (row.method as VerifyMethod | null) ?? null,
      verifiedAt: row.verifiedAt,
      lastCheckedAt: row.lastCheckedAt,
      lastError: row.lastError,
    };
  }
  const token = newToken();
  await executor
    .insert(clubVerifications)
    .values({ profileId, domain, token })
    .onConflictDoUpdate({
      target: clubVerifications.profileId,
      set: { domain, token, method: null, verifiedAt: null, lastCheckedAt: null, lastError: null },
      // Only replace a row for another domain (two first visits at once keep one token).
      setWhere: sql`${clubVerifications.domain} <> ${domain}`,
    });
  const [fresh] = await executor.select().from(clubVerifications).where(eq(clubVerifications.profileId, profileId)).limit(1);
  return { domain, token: fresh?.token ?? token, verified: false, method: null, verifiedAt: null, lastCheckedAt: null, lastError: null };
}

/** Verified now: a verified row whose domain is still the profile's website domain. */
export async function isProfileVerified(profileId: string, executor: Executor = db): Promise<boolean> {
  return (await verifiedProfiles([profileId], executor)).has(profileId);
}

export async function verifiedProfiles(profileIds: string[], executor: Executor = db): Promise<Set<string>> {
  const ids = [...new Set(profileIds)];
  if (ids.length === 0) return new Set();
  const rows = await executor
    .select({ profileId: clubVerifications.profileId, domain: clubVerifications.domain, websiteUrl: clubProfiles.websiteUrl })
    .from(clubVerifications)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubVerifications.profileId))
    .where(and(inArray(clubVerifications.profileId, ids), isNotNull(clubVerifications.verifiedAt)));
  return new Set(rows.filter((row) => verificationDomain(row.websiteUrl) === row.domain).map((row) => row.profileId));
}

export type VerifyError = "no_profile" | "no_domain" | "cooldown" | "not_found";

/** Runs the ownership check for a profile the member may act as; on success: verified, +100 reputation once, a notification. */
export async function verifyProfileDomain(
  input: { userId: string; profileId: string; method: VerifyMethod; now?: Date; deps?: OwnershipDeps },
  executor: Executor = db,
): Promise<{ ok: true; verified: boolean; state: VerificationState } | { ok: false; error: VerifyError }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const now = input.now ?? new Date();
  const state = await ensureVerification(input.profileId, executor);
  if (!state.domain || !state.token) return { ok: false, error: "no_domain" };
  if (state.lastCheckedAt && now.getTime() - state.lastCheckedAt.getTime() < VERIFY_COOLDOWN_SECONDS * 1000) return { ok: false, error: "cooldown" };
  const passed = await checkOwnership({ domain: state.domain, token: state.token, method: input.method }, input.deps ?? REAL_DEPS);
  await executor
    .update(clubVerifications)
    .set(
      passed
        ? { verifiedAt: sql`coalesce(${clubVerifications.verifiedAt}, ${now.toISOString()}::timestamp)`, method: input.method, lastCheckedAt: now, lastError: null }
        : { lastCheckedAt: now, lastError: input.method },
    )
    .where(and(eq(clubVerifications.profileId, input.profileId), eq(clubVerifications.domain, state.domain)));
  if (passed) {
    await awardRp({ profileId: input.profileId, reason: "domain_verified", eventKey: "domain_verified", now }, executor);
    await notify({ profileId: input.profileId, kind: "verified", data: { domain: state.domain }, dedupeKey: `verified:${state.domain}`, now }, executor);
  }
  // A failed re-check of an already verified domain does not un-verify it (DNS hiccups); a new domain does.
  return { ok: true, verified: passed || state.verified, state: await ensureVerification(input.profileId, executor) };
}

export type BadgeCheckError = "no_profile" | "no_website" | "cooldown";

/** The badge check (a link to RepGet on the homepage) for one profile, on demand, then the link state re-synced. */
export async function checkBadgeNow(
  input: { userId: string; profileId: string; now?: Date; fetchPage?: (url: string) => Promise<string | null> },
  executor: Executor = db,
): Promise<{ ok: true; found: boolean } | { ok: false; error: BadgeCheckError }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const now = input.now ?? new Date();
  const [profile] = await executor
    .select({ websiteUrl: clubProfiles.websiteUrl, badgeCheckedAt: clubProfiles.badgeCheckedAt })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, input.profileId))
    .limit(1);
  if (!profile?.websiteUrl) return { ok: false, error: "no_website" };
  if (profile.badgeCheckedAt && now.getTime() - profile.badgeCheckedAt.getTime() < VERIFY_COOLDOWN_SECONDS * 1000) return { ok: false, error: "cooldown" };
  const html = await (input.fetchPage ?? fetchHomepage)(profile.websiteUrl);
  const found = html !== null && badgeLinksToRepget(html);
  await executor
    .update(clubProfiles)
    .set({ badgeOk: found, badgeCheckedAt: now, badgeOkSince: found ? sql`coalesce(${clubProfiles.badgeOkSince}, ${now.toISOString()}::timestamp)` : null })
    .where(eq(clubProfiles.id, input.profileId));
  await syncDofollow([input.profileId], executor, now);
  return { ok: true, found };
}
