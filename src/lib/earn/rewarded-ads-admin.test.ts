import { randomUUID } from "node:crypto";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { organization, user } from "@/lib/db/auth-tables";
import { rewardedAdViews } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Admin -> Earn Credits' count of video ad tries by how they ended (client, 19 Dec 2026). */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));

import { AdTriesSection } from "@/app/(site)/admin/earn-credits/ad-tries";
import { NotAdminError } from "@/lib/admin/guard";

import { loadAdTries } from "./rewarded-ads-admin";
import { rewardedAdsConfig } from "./rewarded-ads-config";

const NOW = new Date("2026-12-19T12:00:00Z");
const DAY = 86_400_000;
const CONFIG = rewardedAdsConfig({ REWARDED_ADS_ENABLED: "1", REWARDED_AD_UNIT_PATH: "/1234567/repget_rewarded", REWARDED_ADS_CREDITS: "2", REWARDED_ADS_DAILY_LIMIT: "3" });
let test: TestDb;
const orgId = `org_${randomUUID().slice(0, 8)}`;
const userId = `u_${randomUUID().slice(0, 8)}`;

async function tries(status: string, reason: string | null, ages: number[]) {
  await test.db.insert(rewardedAdViews).values(
    ages.map((days) => {
      const startedAt = new Date(NOW.getTime() - days * DAY);
      return { organizationId: orgId, userId, status, reason, rewardCredits: 2, day: startedAt.toISOString().slice(0, 10), startedAt, endedAt: startedAt };
    }),
  );
}

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", "admin@ads.test");
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(user).values({ id: userId, name: "M", email: `${userId}@example.com`, createdAt: NOW, updatedAt: NOW });
  await test.db.insert(organization).values({ id: orgId, name: "Workspace", slug: orgId, createdAt: NOW });
}, 120_000);

beforeEach(async () => {
  state.session = { user: { id: "admin", email: "admin@ads.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
  await test.db.delete(rewardedAdViews);
});

const html = async () => renderToStaticMarkup(createElement(AdTriesSection, { tries: await loadAdTries(NOW, CONFIG) }));

describe("the video ads' numbers", () => {
  it("are for administrators only", async () => {
    state.session = { user: { id: "u", email: "someone@example.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
    await expect(loadAdTries(NOW, CONFIG)).rejects.toBeInstanceOf(NotAdminError);
  });

  it("count each result over 7 days, 30 days and ever, and say when Google never sent an ad", async () => {
    await tries("cancelled", "no_fill", [0, 6, 7, 29, 40]);
    await tries("cancelled", "blocked", [1]);
    await tries("cancelled", "superseded", [35]);
    const found = await loadAdTries(NOW, CONFIG);
    expect(found).toMatchObject({ problem: null, neverFilled: true, totals: { week: 3, month: 5, all: 7 } });
    expect(found.results).toEqual([
      { result: "no_fill", week: 2, month: 4, all: 5 },
      { result: "blocked", week: 1, month: 1, all: 1 },
      { result: "superseded", week: 0, month: 0, all: 1 },
    ]);
    expect(found.lastTryAt?.toISOString()).toBe(NOW.toISOString());
    const page = await html();
    expect(page).toContain("Google has not sent a single ad yet");
    expect(page).toContain("Watched to the end");
    expect(page).toContain("/1234567/repget_rewarded");
  });

  it("stop saying so once an ad was watched, and show the empty and the switched-off state", async () => {
    expect(await html()).toContain("Nobody has tried yet");
    await tries("cancelled", "no_fill", [2]);
    await tries("granted", null, [1]);
    expect((await loadAdTries(NOW, CONFIG)).results[0]).toEqual({ result: "granted", week: 1, month: 1, all: 1 });
    expect(await html()).not.toContain("not sent a single ad");
    expect(renderToStaticMarkup(createElement(AdTriesSection, { tries: await loadAdTries(NOW, rewardedAdsConfig({})) }))).toContain("switched off");
    expect(renderToStaticMarkup(createElement(AdTriesSection, { tries: null }))).toContain("could not be read");
  });
});
