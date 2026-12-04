import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { organization } from "@/lib/db/auth-tables";
import {
  backlinkRequests,
  creditLedger,
  creditSettings,
  freePlanAccounts,
  member,
  networkSites,
  placements,
  user,
  websites,
} from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { connectWebsite, seedWebsite } from "@/test/fixtures";

/**
 * The Backlink Exchange ON by default for every website, the Free plan
 * included, giving and receiving (client, 2026-12-04: "To enable options for
 * backlink exchange for free register plan websites. Also it's on by default.
 * We want to test heavily this function.").
 *
 *  - no stored choice is ON; a stored OFF is kept;
 *  - matching (findHost, the daily matchWaitingRequests) takes Free websites
 *    as hosts and matches their requests, never a host switched off;
 *  - a Free host takes at most FREE_EXCHANGE_MONTHLY_CAP automatic links a month;
 *  - matching moves no money; the link seen live charges and rewards once;
 *  - every daily step is safe to run again;
 *  - the daily enrolment takes in Free websites that have no network row.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));

import { enrolDueWebsites } from "@/lib/backlinks/enrol";
import { backlinkExchangeOn, backlinkExchangeOnSql, EXCHANGE_DEFAULT_ON, writeBacklinkExchange } from "@/lib/backlinks/exchange-switch";
import { exchangeCap, findHost } from "@/lib/backlinks/matching";
import { DEFAULT_MONTHLY_CAP, FREE_EXCHANGE_MONTHLY_CAP } from "@/lib/backlinks/network-defaults";
import { applyCheck } from "@/lib/backlinks/placements";
import { matchWaitingRequests, releaseStalledRequests, returnLinksFromHostsSwitchedOff } from "@/lib/backlinks/stalled";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  await test.client.exec(`
    delete from notifications;
    delete from link_checks;
    delete from credit_ledger;
    delete from placements;
    delete from backlink_requests;
    delete from credit_settings;
    delete from network_sites;
    delete from free_plan_accounts;
    delete from integration_keys;
    delete from subscriptions;
    delete from plans;
    delete from websites;
    delete from "member";
    delete from "user";
    delete from organization;
  `);
});

const NOW = new Date();
const DAY = 24 * 60 * 60 * 1000;

async function workspace() {
  const id = `org_${randomUUID().slice(0, 8)}`;
  await test.db.insert(organization).values({ id, name: id, slug: id, createdAt: NOW });
  const userId = `user_${id}`;
  await test.db.insert(user).values({ id: userId, name: id, email: `${id}@example.com`, locale: "en", createdAt: NOW, updatedAt: NOW });
  await test.db.insert(member).values({ id: `m_${id}`, organizationId: id, userId, role: "owner", createdAt: NOW });
  return id;
}

type SiteOptions = {
  /** On the Free plan (free_plan_accounts, no subscription). */
  free?: boolean;
  /** A network_sites row, accepting links (the default for every website added since migration 0043). */
  network?: boolean;
  cap?: number;
  /** A stored switch; undefined = the owner never chose. */
  exchange?: boolean;
  /** The website's industry and its network niche (null: unclassified). */
  niche?: string;
};

async function site(orgId: string, options: SiteOptions = {}) {
  const domain = `site-${randomUUID().slice(0, 8)}.test`;
  const [row] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready", industry: options.niche ?? null })
    .returning();
  if (options.free) await test.db.insert(freePlanAccounts).values({ organizationId: orgId, websiteId: row.id, domain, userId: null });
  if (options.network ?? true) await test.db.insert(networkSites).values({ websiteId: row.id, acceptingLinks: true, monthlyCap: options.cap ?? 10, niche: options.niche ?? null });
  if (options.exchange !== undefined) await writeBacklinkExchange(row.id, options.exchange, null);
  return row;
}

async function request(websiteId: string, options: { status?: string; credits?: number; waitedDays?: number } = {}) {
  const at = new Date(NOW.getTime() - (options.waitedDays ?? 1) * DAY);
  const [row] = await test.db
    .insert(backlinkRequests)
    .values({
      websiteId,
      targetUrl: `https://example.test/${randomUUID().slice(0, 6)}`,
      status: options.status ?? "pending",
      creditsReserved: options.credits ?? 10,
      createdAt: at,
      updatedAt: at,
    })
    .returning();
  return row;
}

const lookFor = (requester: { id: string; organizationId: string }) =>
  findHost({ requesterWebsiteId: requester.id, requesterOrgId: requester.organizationId, niche: null, language: null, country: null });

const placementsOf = (requestId: string) => test.db.select().from(placements).where(eq(placements.requestId, requestId));
const allPlacements = () => test.db.select().from(placements);
const requestRow = async (id: string) => (await test.db.select().from(backlinkRequests).where(eq(backlinkRequests.id, id)))[0];
const storedRows = () => test.db.select().from(creditSettings);
async function balance(orgId: string) {
  const [row] = await test.db
    .select({ n: sql<number>`coalesce(sum(${creditLedger.amount}), 0)::int` })
    .from(creditLedger)
    .where(eq(creditLedger.organizationId, orgId));
  return row?.n ?? 0;
}

describe("the switch: no stored choice is ON, a stored OFF is kept", () => {
  it("is ON by default", () => {
    expect(EXCHANGE_DEFAULT_ON).toBe(true);
  });

  it("reads ON for a website with no row, OFF for a stored 0, ON for a stored 1 - and the SQL test says the same", async () => {
    const never = await site(await workspace());
    const off = await site(await workspace(), { exchange: false });
    const on = await site(await workspace(), { exchange: true });
    const freeNever = await site(await workspace(), { free: true });
    const freeOff = await site(await workspace(), { free: true, exchange: false });

    const expected = { [never.id]: true, [off.id]: false, [on.id]: true, [freeNever.id]: true, [freeOff.id]: false };
    for (const [id, value] of Object.entries(expected)) expect(await backlinkExchangeOn(id), id).toBe(value);

    const rows = await test.db.select({ id: websites.id, on: backlinkExchangeOnSql(websites.id) }).from(websites);
    expect(Object.fromEntries(rows.map((row) => [row.id, row.on]))).toEqual(expected);
    // Reading never writes: no row appeared for the websites that never chose.
    expect((await storedRows()).map((row) => row.key).sort()).toEqual([`backlink_exchange:${off.id}`, `backlink_exchange:${freeOff.id}`, `backlink_exchange:${on.id}`].sort());
  });

  it("is OFF for a missing website id (a deleted host): nothing would ever write its link", async () => {
    const [row] = await test.db.execute(sql`select ${backlinkExchangeOnSql(sql`null::uuid`)} as on`).then((result) => ("rows" in result ? result.rows : result) as { on: boolean }[]);
    expect(row.on).toBe(false);
  });

  it("an OFF written twice, or ON then OFF, ends OFF; one row per website", async () => {
    const s = await site(await workspace());
    await writeBacklinkExchange(s.id, true, "user:a");
    await writeBacklinkExchange(s.id, false, "user:a");
    await writeBacklinkExchange(s.id, false, "user:a");
    expect(await backlinkExchangeOn(s.id)).toBe(false);
    expect(await storedRows()).toHaveLength(1);
  });
});

describe("matching: Free websites give and receive, a switched-off website is left out", () => {
  it("takes an existing website that never chose as an automatic host - paid or Free", async () => {
    const requester = await site(await workspace());
    const paidHost = await site(await workspace());
    expect((await lookFor(requester))?.websiteId).toBe(paidHost.id);

    await test.db.delete(networkSites).where(eq(networkSites.websiteId, paidHost.id));
    const freeHost = await site(await workspace(), { free: true });
    expect((await lookFor(requester))?.websiteId).toBe(freeHost.id);
  });

  it("never takes a host switched off - Free or paid - nor one out of the network", async () => {
    const requester = await site(await workspace());
    await site(await workspace(), { free: true, exchange: false });
    await site(await workspace(), { exchange: false });
    const left = await site(await workspace());
    await test.db.update(networkSites).set({ acceptingLinks: false }).where(eq(networkSites.websiteId, left.id));
    expect(await lookFor(requester)).toBeNull();

    // The same Free host switched back on is taken again.
    const comeback = await site(await workspace(), { free: true, exchange: false });
    await writeBacklinkExchange(comeback.id, true, null);
    expect((await lookFor(requester))?.websiteId).toBe(comeback.id);
  });

  it("matches a Free website's waiting request, keeps its hold on the placement, and moves no money", async () => {
    const freeOrg = await workspace();
    const requester = await site(freeOrg, { free: true });
    const host = await site(await workspace(), { free: true });
    const waiting = await request(requester.id, { credits: 10 });

    expect(await matchWaitingRequests(NOW)).toBe(1);
    expect(await requestRow(waiting.id)).toMatchObject({ status: "matched", creditsReserved: 10 });
    const [link] = await placementsOf(waiting.id);
    expect(link).toMatchObject({ hostWebsiteId: host.id, status: "pending", managed: false, credits: 10 });
    // Matching only holds credits: nothing in the ledger.
    expect(await test.db.select().from(creditLedger)).toHaveLength(0);
  });

  it("runs without any stored switch at all: every website that never chose is a host (the old shortcut said nothing could match)", async () => {
    const requester = await site(await workspace());
    const host = await site(await workspace());
    const waiting = await request(requester.id);
    expect(await storedRows()).toHaveLength(0);
    expect(await matchWaitingRequests(NOW)).toBe(1);
    expect((await placementsOf(waiting.id))[0].hostWebsiteId).toBe(host.id);
  });

  it("matches nothing while every website in the network has switched it off", async () => {
    const requester = await site(await workspace());
    await site(await workspace(), { exchange: false });
    await site(await workspace(), { free: true, exchange: false });
    const waiting = await request(requester.id);
    expect(await matchWaitingRequests(NOW)).toBe(0);
    expect(await requestRow(waiting.id)).toMatchObject({ status: "pending" });
  });

  it("a Free host takes at most FREE_EXCHANGE_MONTHLY_CAP automatic links a month, whatever its stored cap; a paid host its stored cap", async () => {
    expect(FREE_EXCHANGE_MONTHLY_CAP).toBe(3);
    expect(FREE_EXCHANGE_MONTHLY_CAP).toBeLessThanOrEqual(DEFAULT_MONTHLY_CAP);
    expect(exchangeCap(10, true)).toBe(3);
    expect(exchangeCap(2, true)).toBe(2);
    expect(exchangeCap(10, false)).toBe(10);

    /*
      The same field on both sides: a real topical match scores high enough
      to fill a host to its cap (an unclassified pair stops at about half, as
      matching prefers hosts with room - lib/backlinks/matching.ts SCORE).
    */
    const niche = "dental clinic";
    const requester = await site(await workspace(), { niche });
    const freeHost = await site(await workspace(), { free: true, cap: 10, niche });
    const waiting = [];
    for (let i = 0; i < 5; i++) waiting.push(await request(requester.id, { waitedDays: 5 - i }));

    expect(await matchWaitingRequests(NOW)).toBe(3);
    expect((await allPlacements()).filter((p) => p.hostWebsiteId === freeHost.id)).toHaveLength(3);
    expect(await findHost({ requesterWebsiteId: requester.id, requesterOrgId: requester.organizationId, niche, language: null, country: null })).toBeNull();

    // A paid host with room takes the two left over on the next run.
    const paidHost = await site(await workspace(), { cap: 10, niche });
    expect(await matchWaitingRequests(NOW)).toBe(2);
    const hosts = (await allPlacements()).map((p) => p.hostWebsiteId);
    expect(hosts.filter((id) => id === freeHost.id)).toHaveLength(3);
    expect(hosts.filter((id) => id === paidHost.id)).toHaveLength(2);
    for (const r of waiting) expect((await requestRow(r.id)).status).toBe("matched");
  });

  it("keeps the other safety rules for Free: never itself, never its own workspace, never a host it has linked to", async () => {
    const org = await workspace();
    const requester = await site(org, { free: true });
    // Same workspace (its second website, not on Free - Free is one website a workspace): not an independent link.
    await site(org);
    expect(await lookFor(requester)).toBeNull();

    // A host the requester once linked to is never asked to link back.
    const other = await site(await workspace(), { free: true });
    const theirs = await request(other.id, { status: "live" });
    await test.db.insert(placements).values({ requestId: theirs.id, hostWebsiteId: requester.id, status: "live", credits: 10 });
    expect(await lookFor(requester)).toBeNull();
  });
});

describe("credits for an automatic link between Free websites", () => {
  it("are charged to the requester and paid to the host once, when the link is seen live", async () => {
    const benOrg = await workspace();
    const hostOrg = await workspace();
    const requester = await site(benOrg, { free: true });
    const host = await site(hostOrg, { free: true });
    await test.db.insert(creditLedger).values({ organizationId: benOrg, type: "purchase", amount: 10, note: "test" });
    const waiting = await request(requester.id, { credits: 10 });
    expect(await matchWaitingRequests(NOW)).toBe(1);
    const [link] = await placementsOf(waiting.id);
    expect(link.hostWebsiteId).toBe(host.id);

    // Written and published (generate-article, then delivery): only then can a check settle it.
    await test.db.update(placements).set({ status: "published", liveUrl: `https://${host.domain}/post/` }).where(eq(placements.id, link.id));
    await Promise.all([applyCheck(link.id, "alive", 200), applyCheck(link.id, "alive", 200)]);
    await applyCheck(link.id, "alive", 200);

    expect(await balance(benOrg)).toBe(0);
    expect(await balance(hostOrg)).toBe(10);
    expect(await requestRow(waiting.id)).toMatchObject({ status: "live" });
  });
});

describe("the daily run is safe to repeat", () => {
  it("matching twice places each request once; taking back and releasing twice change nothing more", async () => {
    const requester = await site(await workspace(), { free: true });
    await site(await workspace(), { free: true });
    await site(await workspace());
    const a = await request(requester.id, { waitedDays: 3 });
    const b = await request(requester.id, { waitedDays: 2 });

    expect(await matchWaitingRequests(NOW)).toBe(2);
    expect(await matchWaitingRequests(NOW)).toBe(0);
    expect(await allPlacements()).toHaveLength(2);
    expect(await placementsOf(a.id)).toHaveLength(1);
    expect(await placementsOf(b.id)).toHaveLength(1);

    // Every host is ON by default: nothing to take back, twice.
    expect(await returnLinksFromHostsSwitchedOff(NOW)).toBe(0);
    expect(await returnLinksFromHostsSwitchedOff(NOW)).toBe(0);
    expect(await releaseStalledRequests(NOW)).toEqual({ requests: 0, credits: 0, workspaces: 0 });
    expect(await allPlacements()).toHaveLength(2);
  });

  it("a host switched off after matching gives the link back once, and the request finds another host", async () => {
    const requester = await site(await workspace());
    const first = await site(await workspace());
    const waiting = await request(requester.id);
    expect(await matchWaitingRequests(NOW)).toBe(1);
    expect((await placementsOf(waiting.id))[0].hostWebsiteId).toBe(first.id);

    await writeBacklinkExchange(first.id, false, "user:owner");
    expect(await returnLinksFromHostsSwitchedOff(NOW)).toBe(1);
    expect(await returnLinksFromHostsSwitchedOff(NOW)).toBe(0);
    expect(await requestRow(waiting.id)).toMatchObject({ status: "pending" });

    const second = await site(await workspace(), { free: true });
    expect(await matchWaitingRequests(NOW)).toBe(1);
    expect((await placementsOf(waiting.id)).map((p) => p.hostWebsiteId)).toEqual([second.id]);
  });

  it("a pending link on a host website that was deleted goes back to waiting", async () => {
    const requester = await site(await workspace());
    const host = await site(await workspace());
    const waiting = await request(requester.id);
    expect(await matchWaitingRequests(NOW)).toBe(1);
    await test.db.delete(websites).where(eq(websites.id, host.id));
    expect((await placementsOf(waiting.id))[0].hostWebsiteId).toBeNull();
    expect(await returnLinksFromHostsSwitchedOff(NOW)).toBe(1);
    expect(await requestRow(waiting.id)).toMatchObject({ status: "pending" });
  });
});

describe("the daily enrolment (lib/backlinks/enrol.ts)", () => {
  async function aged(websiteId: string, days: number) {
    await test.db.update(freePlanAccounts).set({ startedAt: new Date(NOW.getTime() - days * DAY) }).where(eq(freePlanAccounts.websiteId, websiteId));
  }

  it("enrols a connected Free website with no network row after three days, once, without writing the switch", async () => {
    const free = await site(await workspace(), { free: true, network: false });
    await connectWebsite(test.db, free.id);
    await aged(free.id, 1);
    expect(await enrolDueWebsites(NOW)).toEqual([]);

    await aged(free.id, 4);
    expect(await enrolDueWebsites(NOW)).toEqual([free.id]);
    expect(await enrolDueWebsites(NOW)).toEqual([]);
    const [row] = await test.db.select().from(networkSites).where(eq(networkSites.websiteId, free.id));
    expect(row).toMatchObject({ acceptingLinks: true, monthlyCap: DEFAULT_MONTHLY_CAP });
    // In the exchange by default: no stored switch needed.
    expect(await storedRows()).toHaveLength(0);
    expect(await backlinkExchangeOn(free.id)).toBe(true);
  });

  it("leaves out a Free website that is not connected, and one that left the network", async () => {
    const loose = await site(await workspace(), { free: true, network: false });
    await aged(loose.id, 10);
    const left = await site(await workspace(), { free: true });
    await connectWebsite(test.db, left.id);
    await aged(left.id, 10);
    await test.db.update(networkSites).set({ acceptingLinks: false }).where(eq(networkSites.websiteId, left.id));
    expect(await enrolDueWebsites(NOW)).toEqual([]);
    const [row] = await test.db.select().from(networkSites).where(eq(networkSites.websiteId, left.id));
    expect(row.acceptingLinks).toBe(false);
  });

  it("still enrols a paying website three days after it subscribed", async () => {
    const paid = await seedWebsite(test, { status: "active" });
    await connectWebsite(test.db, paid.websiteId);
    expect(await enrolDueWebsites(new Date(NOW.getTime() + 4 * DAY))).toEqual([paid.websiteId]);
  });
});
