import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPollVotes, clubRpEvents, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

import { createPollPost, votePoll } from "./polls";
import { ensureClubProfileForWebsite } from "./profiles";
import { awardRp } from "./reputation";

/**
 * The engagement wave under real concurrency, on separate PostgreSQL
 * connections (TEST_POSTGRES_URL; skipped without it):
 * - a profile firing 12 votes at once at one poll (different options, 4
 *   connections) records exactly one: the unique (post, profile) index;
 * - 12 upvote awards at once for one author on one UTC day award exactly 5:
 *   the per-profile advisory lock makes the daily cap hold.
 */

const tag = () => randomUUID().slice(0, 8);

async function profile(db: Executor) {
  const ownerId = `u_${tag()}`;
  await db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, status: "ready" }).returning({ id: websites.id });
  const created = await ensureClubProfileForWebsite(site.id, "sync", db);
  return { ownerId, profileId: created!.id };
}

describe.skipIf(!testPostgresUrl())("the Network's engagement on independent PostgreSQL connections", () => {
  let database: Awaited<ReturnType<typeof createPostgresTestDb>>;
  beforeAll(async () => {
    database = await createPostgresTestDb(4, { prefix: "club_engage_test" });
  }, 600_000);
  afterAll(async () => {
    await database?.dispose();
  });

  it("records one poll vote per profile, however many arrive at once", async () => {
    const [one] = database.dbs;
    const author = await profile(one);
    const voter = await profile(one);
    const poll = await createPollPost({ userId: author.ownerId, profileId: author.profileId, question: "Which channel works best?", options: ["SEO", "Ads", "Social"] }, one);
    if (!poll.ok) throw new Error(poll.error);
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, n) =>
        votePoll({ userId: voter.ownerId, profileId: voter.profileId, postId: poll.id, option: n % 3 }, database.dbs[n % database.dbs.length]),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.error === "already")).toHaveLength(11);
    const [{ n }] = await one.select({ n: sql<number>`count(*)::int` }).from(clubPollVotes).where(eq(clubPollVotes.postId, poll.id));
    expect(Number(n)).toBe(1);
  });

  it("keeps the daily cap on upvote reputation when awards race", async () => {
    const [one] = database.dbs;
    const author = await profile(one);
    const now = new Date("2026-12-04T12:00:00Z");
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, n) =>
        awardRp({ profileId: author.profileId, reason: "post_upvote", eventKey: `vote:race:${n}`, now }, database.dbs[n % database.dbs.length]),
      ),
    );
    expect(results.filter((result) => result.awarded)).toHaveLength(5);
    const rows = await one.select().from(clubRpEvents).where(eq(clubRpEvents.profileId, author.profileId));
    expect(rows).toHaveLength(5);
    // The same key from two connections at once still counts once.
    const twice = await Promise.all([1, 2].map((n) => awardRp({ profileId: author.profileId, reason: "first_post", eventKey: "first_post", now }, database.dbs[n])));
    expect(twice.filter((result) => result.awarded)).toHaveLength(1);
  });
});
