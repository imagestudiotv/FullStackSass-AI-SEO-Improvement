import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubMessageDays, clubMessages, clubProfiles, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

import { sendMessage } from "./messages";
import { backfillClubProfiles, ensureClubProfileForWebsite } from "./profiles";

/**
 * The Network's limits and its backfill under real concurrency, on separate
 * PostgreSQL connections (TEST_POSTGRES_URL; skipped without it):
 * - a Free profile firing 25 messages at once from 4 connections sends
 *   exactly 10 - the counter's conditional upsert is the limit;
 * - two backfills at once, and a third after, make one profile per website.
 */

const tag = () => randomUUID().slice(0, 8);

async function workspace(db: Executor) {
  const ownerId = `u_${tag()}`;
  await db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, status: "ready" })
    .returning({ id: websites.id });
  return { ownerId, orgId, websiteId: site.id };
}

describe.skipIf(!testPostgresUrl())("the Network on independent PostgreSQL connections", () => {
  let database: Awaited<ReturnType<typeof createPostgresTestDb>>;
  beforeAll(async () => {
    database = await createPostgresTestDb(4, { prefix: "club_test" });
  }, 600_000);
  afterAll(async () => {
    await database?.dispose();
  });

  it("never lets a Free profile send more than 10 messages a day, however many at once", async () => {
    const [one] = database.dbs;
    const sender = await workspace(one);
    const recipient = await workspace(one);
    const from = (await ensureClubProfileForWebsite(sender.websiteId, "sync", one))!.id;
    const to = (await ensureClubProfileForWebsite(recipient.websiteId, "sync", one))!.id;
    const now = new Date("2026-12-04T09:00:00Z");
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, n) =>
        sendMessage({ userId: sender.ownerId, fromProfileId: from, toProfileId: to, body: `Message ${n}`, now }, database.dbs[n % database.dbs.length]),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(10);
    expect(results.filter((result) => !result.ok && result.error === "limit")).toHaveLength(15);
    const [counter] = await one.select().from(clubMessageDays).where(eq(clubMessageDays.profileId, from));
    expect(counter.sent).toBe(10);
    const [{ n }] = await one.select({ n: sql<number>`count(*)::int` }).from(clubMessages).where(eq(clubMessages.senderProfileId, from));
    expect(Number(n)).toBe(10);
  });

  it("makes one profile per website when two backfills run at once, and nothing on a third", async () => {
    const [one, two, three] = database.dbs;
    const sites = [];
    for (let n = 0; n < 6; n += 1) sites.push(await workspace(one));
    await Promise.all([backfillClubProfiles(one), backfillClubProfiles(two)]);
    for (const site of sites) {
      const rows = await one.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.websiteId, site.websiteId));
      expect(rows).toHaveLength(1);
    }
    const [{ before }] = await one.select({ before: sql<number>`count(*)::int` }).from(clubProfiles);
    const third = await backfillClubProfiles(three);
    const [{ after }] = await one.select({ after: sql<number>`count(*)::int` }).from(clubProfiles);
    expect(third.created).toBe(0);
    expect(Number(after)).toBe(Number(before));
  });
});
