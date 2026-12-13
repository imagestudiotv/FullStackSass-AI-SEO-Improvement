import { beforeAll, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "@/test/db";

import { buildReport } from "./build";
import { page, ROBOTS_OK } from "./pages.fixture";

/**
 * Share links of the interactive audit (Dec 12 ticket): a report is stored
 * under an unguessable id and found again only by it; the domain's latest
 * report is reused for a day; and the "Interactive audit" switch is off
 * until an administrator turns it on.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));

import { platformControls } from "@/lib/db/schema";

import { isReportId, loadReport, markScanFailed, newReportId, recentReportId, recentScanFailure, saveReport } from "./report-store";
import { interactiveAuditEnabled, INTERACTIVE_AUDIT_CONTROL_KEY } from "./switch";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const report = (id: string, domain = "example.com") =>
  buildReport({ id, domain, pages: [page()], robotsTxt: ROBOTS_OK, llmsTxt: false, speed: { available: false }, now: new Date("2026-12-12T10:00:00Z") });

describe("report ids", () => {
  it("are 128 random bits, URL-safe, and never repeat", () => {
    const ids = new Set(Array.from({ length: 200 }, newReportId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(isReportId(id)).toBe(true);
  });

  it("refuses anything else", () => {
    for (const bad of ["", "abc", "A".repeat(21), "A".repeat(23), `${"A".repeat(21)}/`, "../../etc/passwd", null, 12]) {
      expect(isReportId(bad), String(bad)).toBe(false);
    }
  });
});

describe("the share link", () => {
  it("finds a saved report by its id, and nothing by a wrong one", async () => {
    const id = newReportId();
    await saveReport(report(id), new Date());
    const loaded = await loadReport(id);
    expect(loaded?.id).toBe(id);
    expect(loaded?.domain).toBe("example.com");
    expect(loaded?.findings.length).toBeGreaterThan(0);
    expect(await loadReport(newReportId())).toBeNull();
    expect(await loadReport("not-a-report-id")).toBeNull();
  });

  it("expires after its keeping time", async () => {
    const id = newReportId();
    const long = new Date("2020-01-01T00:00:00Z");
    await saveReport(report(id, "old.example.com"), long);
    expect(await loadReport(id)).toBeNull();
    expect(await loadReport(id, new Date("2020-02-01T00:00:00Z"))).not.toBeNull();
  });

  it("reuses the domain's latest report for a day", async () => {
    const first = newReportId();
    const second = newReportId();
    const now = new Date();
    await saveReport(report(first, "reuse.example.com"), now);
    expect(await recentReportId("reuse.example.com")).toBe(first);
    await saveReport(report(second, "reuse.example.com"), now);
    expect(await recentReportId("REUSE.example.com")).toBe(second);
    // Both links keep working.
    expect((await loadReport(first))?.id).toBe(first);
    expect(await recentReportId("reuse.example.com", new Date(now.getTime() + 25 * 3_600_000))).toBeNull();
  });
});

describe("the Interactive audit switch", () => {
  it("is off without a row, and follows the row", async () => {
    expect(await interactiveAuditEnabled()).toBe(false);
    await test.db.insert(platformControls).values({ key: INTERACTIVE_AUDIT_CONTROL_KEY, enabled: true });
    expect(await interactiveAuditEnabled()).toBe(true);
  });
});

describe("a failed scan's marker", () => {
  it("is seen by requests that began waiting before it, for two minutes", async () => {
    const waitingSince = new Date(Date.now() - 5000);
    await markScanFailed("down.example.com", "unreachable");
    expect(await recentScanFailure("down.example.com", waitingSince)).toBe("unreachable");
    // A request that began waiting after it is waiting on a newer scan.
    expect(await recentScanFailure("down.example.com", new Date(Date.now() + 60_000))).toBeNull();
    expect(await recentScanFailure("down.example.com", waitingSince, new Date(Date.now() + 3 * 60_000))).toBeNull();
    expect(await recentScanFailure("up.example.com", waitingSince)).toBeNull();
  });
});
