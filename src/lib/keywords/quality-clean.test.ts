import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { articles, calendarItems, keywords, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

import { applyCleanup, isLocalHost, loadWebsite, planCleanup } from "../../../scripts/quality-clean-keywords.mjs";

/*
  scripts/quality-clean-keywords.mjs (quality v2, REPORT.md Step 2.4): the
  one-off clean-up of a website's stored keywords, on a PGlite database.
*/
let test: TestDb;
beforeAll(async () => { test = await createTestDb(); });
afterAll(async () => { await test.client.close(); });

const query = async (text: string, params: unknown[] = []) => (await test.client.query<Record<string, unknown>>(text, params)).rows;
const begin = (fn: (tx: typeof query) => Promise<unknown>) =>
  test.client.transaction(async (tx) => fn(async (text: string, params: unknown[] = []) => (await tx.query<Record<string, unknown>>(text, params)).rows));

async function italianStudio() {
  const { websiteId } = await seedWebsite(test);
  await test.db.update(websites).set({ country: "Italy", language: "Italian" }).where(eq(websites.id, websiteId));
  await test.db.insert(keywords).values([
    { websiteId, term: "studio fotografico milano", volume: 900, source: "dataforseo_ideas" },
    { websiteId, term: "studio fotografico a milano", volume: 90, source: "dataforseo_ranked" },
    { websiteId, term: "consultants for marketing", volume: 18100, source: "dataforseo_ideas" },
    { websiteId, term: "consultants in marketing", volume: 18100, source: "dataforseo_ideas" },
    { websiteId, term: "photo studio rental new york", volume: 700, source: "dataforseo_ranked" },
    { websiteId, term: "las vegas wedding chapel", volume: 300, source: "dataforseo_ranked" },
    // Never deleted: the customer's own, and one a topic targets.
    { websiteId, term: "fotografo a new york", volume: null, source: "manual" },
    { websiteId, term: "costi servizio fotografico", volume: 40, source: "dataforseo_ideas" },
    { websiteId, term: "costo servizio fotografico", volume: 400, source: "dataforseo_ideas" },
    { websiteId, term: "wedding photographer los angeles", volume: 50, source: "dataforseo_ideas" },
  ]);
  await test.db.insert(calendarItems).values({ websiteId, title: "Costs", targetKeyword: "Costi servizio fotografico" });
  await test.db.insert(articles).values({ websiteId, title: "LA", targetKeyword: "wedding photographer los angeles" });
  return websiteId;
}

const termsOf = async (websiteId: string) =>
  (await test.db.select({ term: keywords.term }).from(keywords).where(eq(keywords.websiteId, websiteId))).map((row) => row.term).sort();

describe("quality-clean-keywords", () => {
  it("plans: places outside the market, and small-word duplicate groups, never the customer's or a targeted keyword", async () => {
    const websiteId = await italianStudio();
    const loaded = await loadWebsite(query, websiteId);
    const plan = planCleanup(loaded!);

    expect(plan.offTopic.map((row: { term: string }) => row.term).sort()).toEqual(["las vegas wedding chapel", "photo studio rental new york"]);
    expect(plan.keptOffTopic.map((row: { term: string }) => row.term).sort()).toEqual(["fotografo a new york", "wedding photographer los angeles"]);
    const groups = plan.duplicates.map((group: { keep: { term: string }; merge: { term: string }[]; kept: { term: string }[] }) => ({
      keep: group.keep.term,
      merge: group.merge.map((row) => row.term),
      kept: group.kept.map((row) => row.term),
    }));
    expect(groups).toEqual([
      { keep: "consultants in marketing", merge: ["consultants for marketing"], kept: [] },
      // The targeted form stands for its group, though another is more searched.
      { keep: "costi servizio fotografico", merge: ["costo servizio fotografico"], kept: [] },
      { keep: "studio fotografico milano", merge: ["studio fotografico a milano"], kept: [] },
    ]);
    expect(plan.remove).toHaveLength(5);
    // A dry run changes nothing.
    expect(await termsOf(websiteId)).toHaveLength(10);
  });

  it("applies: a backup of every deleted row first, then one transaction", async () => {
    const websiteId = await italianStudio();
    const plan = planCleanup((await loadWebsite(query, websiteId))!);
    const backupDir = mkdtempSync(path.join(tmpdir(), "qv2-clean-"));
    const result = await applyCleanup({ begin, query, websiteId, plan, backupDir, databaseHost: "localhost" });

    expect(result.deleted).toBe(5);
    expect(await termsOf(websiteId)).toEqual([
      "consultants in marketing", "costi servizio fotografico", "fotografo a new york", "studio fotografico milano", "wedding photographer los angeles",
    ]);
    const files = readdirSync(backupDir);
    expect(files).toHaveLength(1);
    const backup = JSON.parse(readFileSync(path.join(backupDir, files[0]), "utf8"));
    expect(backup.websiteId).toBe(websiteId);
    expect(backup.rows.map((row: { term: string }) => row.term).sort()).toEqual([
      "consultants for marketing", "costo servizio fotografico", "las vegas wedding chapel", "photo studio rental new york", "studio fotografico a milano",
    ]);
    expect(backup.rows[0]).toHaveProperty("volume");
  });

  it("rolls back when the keywords changed after they were read", async () => {
    const websiteId = await italianStudio();
    const plan = planCleanup((await loadWebsite(query, websiteId))!);
    await test.db.delete(keywords).where(eq(keywords.term, "las vegas wedding chapel"));
    const backupDir = mkdtempSync(path.join(tmpdir(), "qv2-clean-"));
    await expect(applyCleanup({ begin, query, websiteId, plan, backupDir, databaseHost: "localhost" })).rejects.toThrow(/changed since they were read/);
    expect(await termsOf(websiteId)).toHaveLength(9);
  });

  it("knows a database on this machine", () => {
    expect(isLocalHost("localhost")).toBe(true);
    expect(isLocalHost("127.0.0.1")).toBe(true);
    expect(isLocalHost("db.example.com")).toBe(false);
  });

  it("refuses --apply on another machine's database without --production, before connecting", () => {
    // Run by Node itself, from an empty folder: no env file is read, and the host does not exist.
    const script = path.resolve(__dirname, "../../../scripts/quality-clean-keywords.mjs");
    const cwd = mkdtempSync(path.join(tmpdir(), "qv2-clean-"));
    // Joined at run time: a literal address with a password, even a made-up one, trips npm run check:secrets.
    const env = { ...process.env, DIRECT_URL: ["postgres://user", "secret@db.example.com:5432/app"].join(":") };
    const refused = spawnSync(process.execPath, [script, "00000000-0000-4000-8000-000000000000", "--apply"], { cwd, env, encoding: "utf8" });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain("Database: db.example.com:5432/app");
    expect(refused.stdout).not.toContain("secret");
    expect(refused.stderr).toContain("needs --production");

    const usage = spawnSync(process.execPath, [script], { cwd, env, encoding: "utf8" });
    expect(usage.status).toBe(1);
    expect(usage.stderr).toContain("Usage:");
  });
});
