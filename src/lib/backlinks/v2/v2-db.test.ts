import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, backlinkRequests, backlinkSiteProfiles, linkChecks, networkSites, pages, placements } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { connectWebsite, seedWebsite } from "@/test/fixtures";

/**
 * Backlink matching v2 against the real migrations (PGlite, migration 0121
 * included): profiles are computed and stored, the switch defaults OFF, the
 * monthly re-check marks a link missing a week apart removed and queues a
 * replacement (refunding nothing), and the customer timeline follows it to
 * "replaced".
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { linkTimelines } from "./customer-timeline";
import { refreshProfile, readProfiles } from "./profiles";
import { v2PlacementBlocks } from "./guard";
import { recordRecheck } from "./recheck";
import { markReplaced, openReplacement, openReplacements } from "./replacements";
import { DEFAULT_HOST_MONTHLY_CAP, hostMonthlyCap, matchingV2Enabled, writeMatchingV2Settings } from "./settings";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  await test.client.exec(
    "delete from link_checks; delete from placements; delete from backlink_requests; delete from backlink_site_profiles; delete from pages; delete from articles; delete from platform_controls; delete from credit_settings;",
  );
});

async function siteWithPages(count: number) {
  const site = await seedWebsite(test);
  await connectWebsite(test.db, site.websiteId);
  for (let i = 0; i < count; i++) {
    await test.db.insert(pages).values({
      websiteId: site.websiteId,
      url: `https://site.test/page-${i}/`,
      title: i % 2 ? `Teeth whitening option ${i}` : `Dental implants guide ${i}`,
      h1: "Dental care",
      headings: ["Teeth whitening at home", "Implant aftercare"],
      metaDescription: "About our clinic",
      wordCount: 800,
      statusCode: 200,
      embedding: [1, 0, i % 2],
      crawledAt: new Date(),
    });
  }
  return site;
}

describe("profiles", () => {
  it("computes and stores topics, an averaged embedding, quality and eligibility", async () => {
    const site = await siteWithPages(12);
    await test.db.insert(articles).values({ websiteId: site.websiteId, title: "Live", status: "published", firstLiveAt: new Date() });

    const profile = await refreshProfile(site.websiteId);
    expect(profile?.eligible).toBe(true);
    expect(profile?.reasons).toEqual([]);
    expect(profile?.quality).toMatchObject({ pages: 12, liveArticles: 1, connection: "plugin", spamHits: 0, thinShare: 0 });
    expect(profile?.topics.map((t) => t.term)).toEqual(expect.arrayContaining(["teeth whitening", "dental implants"]));
    expect(profile?.embedding?.[0]).toBeCloseTo(1, 5);
    expect(profile?.embedding?.[2]).toBeCloseTo(0.5, 5);

    const stored = await readProfiles([site.websiteId]);
    expect(stored.get(site.websiteId)?.eligible).toBe(true);
    expect(stored.get(site.websiteId)?.embedding?.length).toBe(3);

    // Recomputing updates the same row.
    await refreshProfile(site.websiteId);
    expect(await test.db.select().from(backlinkSiteProfiles)).toHaveLength(1);
  });

  it("gives the reasons a website is not eligible", async () => {
    const site = await seedWebsite(test);
    const profile = await refreshProfile(site.websiteId);
    expect(profile?.eligible).toBe(false);
    expect(profile?.reasons).toEqual(["not_connected", "too_few_pages", "no_live_articles"]);
  });
});

describe("switch and cap", () => {
  it("are OFF and the default cap until an administrator saves them", async () => {
    expect(await matchingV2Enabled()).toBe(false);
    expect(await hostMonthlyCap()).toBe(DEFAULT_HOST_MONTHLY_CAP);
    expect(await linkTimelines(["00000000-0000-0000-0000-000000000000"])).toBeNull();
    await writeMatchingV2Settings({ enabled: true, cap: 6, reason: "test", actor: "admin@test" });
    expect(await matchingV2Enabled()).toBe(true);
    expect(await hostMonthlyCap()).toBe(6);
  });
});

describe("monthly re-check", () => {
  async function liveLink() {
    const host = await siteWithPages(1);
    const beneficiary = await seedWebsite(test);
    await test.db.insert(networkSites).values({ websiteId: beneficiary.websiteId, acceptingLinks: true });
    const [request] = await test.db
      .insert(backlinkRequests)
      .values({ websiteId: beneficiary.websiteId, targetUrl: "https://beneficiary.test/page/", status: "live" })
      .returning();
    const [placement] = await test.db
      .insert(placements)
      .values({
        requestId: request.id,
        hostWebsiteId: host.websiteId,
        liveUrl: "https://host.test/post/",
        anchor: "teeth whitening",
        credits: 10,
        status: "live",
        managed: true,
        createdAt: new Date("2026-12-01T10:00:00Z"),
        publishedAt: new Date("2026-12-02T10:00:00Z"),
        liveAt: new Date("2026-12-03T10:00:00Z"),
      })
      .returning();
    return { placement, beneficiary, request };
  }

  const missing = { alive: false, httpStatus: 200, error: null };
  const dec = new Date("2026-12-01T04:00:00Z");
  const decRetry = new Date("2026-12-01T04:00:05Z");
  const jan = new Date("2027-01-01T04:00:00Z");

  it("marks a link removed only when missing on checks a week or more apart, and queues a replacement; nothing refunded", async () => {
    await writeMatchingV2Settings({ enabled: true, cap: 4, reason: "test", actor: "admin@test" });
    const { placement, beneficiary, request } = await liveLink();
    const row = { id: placement.id, liveUrl: placement.liveUrl!, targetUrl: request.targetUrl, removedDetectedAt: null };

    expect(await recordRecheck(row, missing, dec)).toBe("missing_once");
    expect(await recordRecheck(row, missing, jan)).toBe("marked_removed");
    const [after] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(after.status).toBe("live");
    expect(after.removedDetectedAt).not.toBeNull();
    expect(after.replacementQueuedAt).not.toBeNull();
    expect(await test.db.select().from(linkChecks).where(eq(linkChecks.placementId, placement.id))).toHaveLength(2);

    const timelines = await linkTimelines([placement.id]);
    expect(timelines?.[placement.id]).toMatchObject({ status: "removed", verifiedAt: "2026-12-03T10:00:00.000Z" });

    const queue = await openReplacements();
    expect(queue.map((item) => item.placementId)).toEqual([placement.id]);

    expect(await openReplacement(placement.id)).toMatchObject({ beneficiaryWebsiteId: beneficiary.websiteId, targetUrl: request.targetUrl });

    // The team places a replacement from the queue: that old link (and only for its own website) becomes "replaced".
    const [newRequest] = await test.db.insert(backlinkRequests).values({ websiteId: beneficiary.websiteId, targetUrl: request.targetUrl, status: "matched" }).returning();
    const [replacement] = await test.db.insert(placements).values({ requestId: newRequest.id, status: "drafted", managed: true }).returning();
    const other = await seedWebsite(test);
    expect(await markReplaced({ newPlacementId: replacement.id, replacementPlacementId: placement.id, beneficiaryWebsiteId: other.websiteId })).toBeNull();
    expect(await markReplaced({ newPlacementId: replacement.id, replacementPlacementId: placement.id, beneficiaryWebsiteId: beneficiary.websiteId })).toBe(placement.id);
    expect(await openReplacement(placement.id)).toBeNull();
    expect((await linkTimelines([placement.id]))?.[placement.id]?.status).toBe("replaced");
    expect(await openReplacements()).toEqual([]);
  });

  it("a retried step seconds after a partial failure does not count as a second check", async () => {
    const { placement, request } = await liveLink();
    const row = { id: placement.id, liveUrl: placement.liveUrl!, targetUrl: request.targetUrl, removedDetectedAt: null };
    expect(await recordRecheck(row, missing, dec)).toBe("missing_once");
    expect(await recordRecheck(row, missing, decRetry)).toBe("missing_once");
    const [after] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(after.removedDetectedAt).toBeNull();
    // Found in between: the run of misses starts again.
    expect(await recordRecheck(row, { alive: true, rel: "", httpStatus: 200, error: null }, new Date("2026-12-15T04:00:00Z"))).toBe("kept");
    expect(await recordRecheck(row, missing, new Date("2026-12-20T04:00:00Z"))).toBe("missing_once");
    expect(await recordRecheck(row, missing, jan)).toBe("marked_removed");
  });

  it("un-marks a link that comes back", async () => {
    const { placement, request } = await liveLink();
    const row = { id: placement.id, liveUrl: placement.liveUrl!, targetUrl: request.targetUrl, removedDetectedAt: null };
    await recordRecheck(row, missing, dec);
    await recordRecheck(row, missing, jan);
    const [marked] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(marked.removedDetectedAt).not.toBeNull();
    expect(await recordRecheck({ ...row, removedDetectedAt: marked.removedDetectedAt }, { alive: true, rel: "", httpStatus: 200, error: null })).toBe("came_back");
    const [after] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(after.removedDetectedAt).toBeNull();
    expect(after.replacementQueuedAt).toBeNull();
  });

  it("an unreachable page is no verdict", async () => {
    const { placement, request } = await liveLink();
    const row = { id: placement.id, liveUrl: placement.liveUrl!, targetUrl: request.targetUrl, removedDetectedAt: null };
    await recordRecheck(row, missing);
    expect(await recordRecheck(row, { alive: false, httpStatus: null, error: "timeout" })).toBe("unreachable");
    const [after] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(after.removedDetectedAt).toBeNull();
  });
});

describe("automatic exchange", () => {
  it("v2HostOrder keeps findHost's order while off, and only eligible hosts when on", async () => {
    const { v2HostOrder } = await import("./exchange");
    const requester = await siteWithPages(12);
    const good = await siteWithPages(12);
    await test.db.insert(articles).values({ websiteId: good.websiteId, title: "Live", status: "published", firstLiveAt: new Date() });
    const empty = await seedWebsite(test);
    const hosts = [
      { websiteId: empty.websiteId, domain: "empty.test", niche: null, linksGivenThisMonth: 0 },
      { websiteId: good.websiteId, domain: "good.test", niche: null, linksGivenThisMonth: 0 },
    ];
    const input = { requesterWebsiteId: requester.websiteId, language: "en", niche: null, hosts };
    expect(await v2HostOrder(input)).toBeNull();

    await writeMatchingV2Settings({ enabled: true, cap: 4, reason: "test", actor: "admin@test" });
    for (const id of [requester.websiteId, good.websiteId, empty.websiteId]) await refreshProfile(id);
    expect(await v2HostOrder(input)).toEqual([good.websiteId]);
  });

  it("v2HostOrder computes missing profiles, and keeps unprofiled hosts after the scored ones", async () => {
    const { v2HostOrder } = await import("./exchange");
    await writeMatchingV2Settings({ enabled: true, cap: 4, reason: "test", actor: "admin@test" });
    const requester = await siteWithPages(12);
    const a = await siteWithPages(12);
    const b = await siteWithPages(12);
    for (const site of [a, b]) await test.db.insert(articles).values({ websiteId: site.websiteId, title: "Live", status: "published", firstLiveAt: new Date() });
    const input = {
      requesterWebsiteId: requester.websiteId,
      language: "en",
      niche: null,
      hosts: [
        { websiteId: b.websiteId, domain: "b.test", niche: null, linksGivenThisMonth: 0 },
        { websiteId: a.websiteId, domain: "a.test", niche: null, linksGivenThisMonth: 0 },
      ],
    };
    // No profile computed now: nobody is shut out, findHost's order is kept.
    expect(await v2HostOrder(input, { computeLimit: 0 })).toEqual([b.websiteId, a.websiteId]);
    expect(await test.db.select().from(backlinkSiteProfiles)).toHaveLength(0);
    // Computed on demand (bounded) and stored.
    expect(new Set(await v2HostOrder(input))).toEqual(new Set([a.websiteId, b.websiteId]));
    expect(await test.db.select().from(backlinkSiteProfiles)).toHaveLength(3);
  });
  it("placeAutomaticLinkV2 links the most relevant paragraph, on and only on", async () => {
    const { placeAutomaticLinkV2 } = await import("./exchange");
    const host = await siteWithPages(1);
    const beneficiary = await seedWebsite(test);
    const [request] = await test.db.insert(backlinkRequests).values({ websiteId: beneficiary.websiteId, targetUrl: "https://beneficiary.test/teeth-whitening/" }).returning();
    const [placement] = await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: host.websiteId, status: "pending" }).returning();
    const html = "<p>Weddings take planning.</p><p>Many couples book professional teeth whitening before the day.</p>";
    const input = { html, placementId: placement.id, targetUrl: request.targetUrl, hostWebsiteId: host.websiteId };

    expect(await placeAutomaticLinkV2(input)).toEqual({ html, placed: null });

    await writeMatchingV2Settings({ enabled: true, cap: 4, reason: "test", actor: "admin@test" });
    const result = await placeAutomaticLinkV2(input);
    expect(result.placed?.paragraphIndex).toBe(1);
    expect(result.html).toContain('href="https://beneficiary.test/teeth-whitening/"');
    const [after] = await test.db.select().from(placements).where(eq(placements.id, placement.id));
    expect(after.paragraphIndex).toBe(1);
    expect(after.anchorKind).not.toBeNull();
  });
});

describe("placement guard", () => {
  it("refuses a loop and an over-cap host inside the transaction while on, nothing while off", async () => {
    const [h, x, y] = [await seedWebsite(test), await seedWebsite(test), await seedWebsite(test)];
    const link = async (host: string, target: string) => {
      const [request] = await test.db.insert(backlinkRequests).values({ websiteId: target, targetUrl: "https://t.test/", status: "matched" }).returning();
      await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: host, status: "drafted", managed: true });
    };
    // y -> x -> h already: h -> y closes a loop.
    await link(y.websiteId, x.websiteId);
    await link(x.websiteId, h.websiteId);
    const blocks = (host: string, target: string) => test.db.transaction((tx) => v2PlacementBlocks(tx, { hostWebsiteId: host, beneficiaryWebsiteId: target }));
    expect(await blocks(h.websiteId, y.websiteId)).toEqual([]);

    await writeMatchingV2Settings({ enabled: true, cap: 1, reason: "test", actor: "admin@test" });
    expect(await blocks(h.websiteId, y.websiteId)).toEqual(["loop"]);
    // x already gave its one link this month.
    expect(await blocks(x.websiteId, y.websiteId)).toEqual(["swap", "cap"]);
  });
});
