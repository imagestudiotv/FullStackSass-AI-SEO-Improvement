import "server-only";

import { and, eq } from "drizzle-orm";

import { graphicLogoUrl } from "@/lib/articles/blocks/context";
import { db } from "@/lib/db";
import { websiteLooks } from "@/lib/db/schema";

import { lookReaders, siteLookOf } from "./read-site-look";
import { lookFound, readSiteLook, type SiteLook } from "./site-look";

/**
 * When a website's look is read (read-site-look.ts) and where it is kept
 * (website_looks, migration 0127): when its next article is made, and at most
 * once per period, whatever happens; or when the customer presses "Read
 * colours from my website" in Article settings. No bulk job.
 *
 * A read that fails keeps the look found before. Nothing here ever fails the
 * article: without the table, or with the site down, there is simply no look.
 */

const DAY = 24 * 60 * 60 * 1000;
/** How long a look is used before the site is read again, by how the last read ended. */
export const READ_AGAIN_AFTER = { found: 30 * DAY, nothing: 30 * DAY, failed: 3 * DAY, reading: DAY } as const;
/** The customer's own button, at most this often. */
export const BUTTON_PAUSE_MS = 60 * 1000;
/** One deadline for every request of one read. */
const DEADLINE_MS = 60_000;

export type LookSite = { id: string; url: string; domain: string; brandName?: string | null };
export type LookDeps = { read?: (site: { url: string; logoUrl: string | null }) => Promise<SiteLook | null>; now?: Date };

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

const readNow = (site: { url: string; logoUrl: string | null }) => siteLookOf(site, lookReaders(AbortSignal.timeout(DEADLINE_MS)));

type Row = { look: SiteLook | null; status: string; readAt: Date };

async function rowFor(websiteId: string): Promise<Row | null> {
  const [row] = await db.select({ look: websiteLooks.look, status: websiteLooks.status, readAt: websiteLooks.readAt }).from(websiteLooks).where(eq(websiteLooks.websiteId, websiteId)).limit(1);
  return row ? { ...row, look: readSiteLook(row.look) } : null;
}

/** The look kept for a website, of the address it has now; null when there is none. Reads nothing from the site. */
export async function storedSiteLook(site: Pick<LookSite, "id" | "url">): Promise<SiteLook | null> {
  const look = (await rowFor(site.id).catch(() => null))?.look ?? null;
  return look && look.host === hostOf(site.url) ? look : null;
}

/** Claims the read for this run; false when another one has it. */
async function claim(websiteId: string, before: Row | null, now: Date): Promise<boolean> {
  const claimed = before
    ? await db.update(websiteLooks).set({ status: "reading", readAt: now, updatedAt: now }).where(and(eq(websiteLooks.websiteId, websiteId), eq(websiteLooks.readAt, before.readAt))).returning({ id: websiteLooks.websiteId })
    : await db.insert(websiteLooks).values({ websiteId, status: "reading", readAt: now, updatedAt: now }).onConflictDoNothing().returning({ id: websiteLooks.websiteId });
  return claimed.length > 0;
}

async function readAndKeep(site: LookSite, before: Row | null, now: Date, deps: LookDeps): Promise<{ look: SiteLook | null; status: "found" | "nothing" | "failed" }> {
  const logoUrl = await graphicLogoUrl(site.id, site).catch(() => null);
  const read = await (deps.read ?? readNow)({ url: site.url, logoUrl }).catch(() => null);
  const status = read ? (lookFound(read) ? "found" : "nothing") : "failed";
  // Not readable this time: what was found before, for this same address, is still the business's look.
  const look = read ?? (before?.look?.host === hostOf(site.url) ? before.look : null);
  await db.update(websiteLooks).set({ look, status, updatedAt: new Date() }).where(and(eq(websiteLooks.websiteId, site.id), eq(websiteLooks.readAt, now)));
  return { look, status };
}

/** The look for a new article: the kept one while it is fresh, else read now. */
export async function siteLookFor(site: LookSite, deps: LookDeps = {}): Promise<SiteLook | null> {
  try {
    const now = deps.now ?? new Date();
    const before = await rowFor(site.id);
    const sameAddress = before?.look ? before.look.host === hostOf(site.url) : true;
    const period = READ_AGAIN_AFTER[(before?.status ?? "failed") as keyof typeof READ_AGAIN_AFTER] ?? READ_AGAIN_AFTER.failed;
    if (before && sameAddress && now.getTime() - before.readAt.getTime() < period) return before.look;
    if (!(await claim(site.id, before, now))) return sameAddress ? (before?.look ?? null) : null;
    return (await readAndKeep(site, before, now, deps)).look;
  } catch {
    return null;
  }
}

/** The customer's button: read now, whatever is kept. "wait" when it was just read. */
export async function readSiteLookNow(site: LookSite, deps: LookDeps = {}): Promise<{ look: SiteLook | null; status: "found" | "nothing" | "failed" | "wait" }> {
  const now = deps.now ?? new Date();
  const before = await rowFor(site.id);
  if (before && now.getTime() - before.readAt.getTime() < BUTTON_PAUSE_MS) return { look: before.look, status: "wait" };
  if (!(await claim(site.id, before, now))) return { look: before?.look ?? null, status: "wait" };
  return readAndKeep(site, before, now, deps);
}
