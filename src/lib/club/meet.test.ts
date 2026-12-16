import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubMemberships, clubProfiles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Meet Businesses and the directory's type filter (16 Dec 2026 ticket) on the migrations' own database. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { businessesToMeet } from "./meet";
import { ensureClubProfileForWebsite, listDirectory } from "./profiles";
import type { ClubViewer } from "./viewer";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-16T10:00:00Z");
const VISITOR: ClubViewer = { signedIn: false, userId: null, profiles: [], acting: null, unread: 0 };

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(clubMemberships);
  await test.db.delete(clubProfiles);
});

async function business(options: { pro?: boolean; hidden?: boolean } = {}) {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const { id } = (await ensureClubProfileForWebsite(site.id, "sync"))!;
  if (options.pro) await test.db.insert(clubMemberships).values({ profileId: id, product: "pro", interval: "month", provider: "stripe", status: "active", currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) });
  if (options.hidden) await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, id));
  return { id, userId, orgId, siteId: site.id };
}
const ids = (result: { businesses: { id: string }[] }) => result.businesses.map((item) => item.id);

describe("businessesToMeet", () => {
  it("offers visible businesses only, never the member's own", async () => {
    const [mine, other] = [await business(), await business()];
    await business({ hidden: true });
    expect((await businessesToMeet(VISITOR, { locale: "en", type: "all", now: NOW })).total).toBe(2);
    const own = { id: mine.id, handle: "mine", businessName: "Mine", logoUrl: null, visibility: "visible" as const, websiteId: mine.siteId, organizationId: mine.orgId };
    const member_ = await businessesToMeet({ signedIn: true, userId: mine.userId, profiles: [own], acting: own, unread: 0 }, { locale: "en", type: "all", now: NOW });
    expect(member_.total).toBe(1);
    expect(ids(member_)).toEqual([other.id]);
    expect(member_.businesses[0]).toMatchObject({ business: false, rp: 0, followers: 0, views: 0, following: false, saved: false, rel: "nofollow ugc noopener" });
  });

  it("separates Business profiles from website listings, as the directory does", async () => {
    const [pro, web] = [await business({ pro: true }), await business()];
    expect(ids(await businessesToMeet(VISITOR, { locale: "en", type: "business", now: NOW }))).toEqual([pro.id]);
    expect(ids(await businessesToMeet(VISITOR, { locale: "en", type: "web", now: NOW }))).toEqual([web.id]);
    const directory = async (type: "all" | "business" | "web") => (await listDirectory({ type, limit: 9 })).entries.map((item) => item.id);
    expect(await directory("business")).toEqual([pro.id]);
    expect(await directory("web")).toEqual([web.id]);
    expect(await directory("all")).toEqual([pro.id, web.id]);
  });

  it("keeps its order for the whole UTC day, so the next ones repeat nobody", async () => {
    for (let n = 0; n < 4; n++) await business();
    const first = ids(await businessesToMeet(VISITOR, { locale: "en", type: "all", now: NOW }));
    expect(new Set(first).size).toBe(4);
    const later = await businessesToMeet(VISITOR, { locale: "en", type: "all", offset: 2, now: new Date("2026-12-16T23:00:00Z") });
    expect(ids(later)).toEqual(first.slice(2));
    expect(later.total).toBe(4);
  });
});
