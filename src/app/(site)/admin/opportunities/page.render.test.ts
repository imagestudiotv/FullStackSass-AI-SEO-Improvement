import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { settingsFromRows } from "@/lib/opportunities/settings";

/** Admin -> Website opportunities (Daniel, 12 Dec ticket): switches, prices, funnel, the list and its actions. */

const state = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/opportunities/admin-actions", () => ({
  getOpportunitiesAdmin: state.load,
  markOpportunityFixed: vi.fn(),
  regenerateOpportunity: vi.fn(),
  runTodaysScans: vi.fn(),
  saveOpportunitySetting: vi.fn(),
  scanWebsiteNow: vi.fn(),
  setOpportunitySuppressed: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/opportunities",
  useSearchParams: () => new URLSearchParams(),
}));

import OpportunitiesAdminPage from "./page";

const FUNNEL = { detected: 40, notified: 30, viewed: 15, requested: 6, quoted: 3, paid: 2, costCents: 480, runs: 44 };
const TODAY = {
  today: { reason: null, eligible: 31, missingKeys: [], dailyLimit: 20, minAgeDays: 2, usedToday: 3, toQueue: 17, alreadyQueued: 0, why: null },
  lastScan: null,
  notWebsites: { findings: 0, domains: [] },
};

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    websiteId: "22222222-2222-4222-8222-222222222222",
    organizationId: "33333333-3333-4333-8333-333333333333",
    kind: "no_faq",
    pageUrl: "https://www.example.test/",
    signature: "x",
    evidence: {},
    locale: "en",
    headline: "Answer your visitors' questions before they call",
    problem: "Visitors cannot find answers.",
    solution: "We add a FAQ section.",
    benefits: [],
    cta: null,
    previewSpec: null,
    beforeDesktopPath: "w/o/before.jpg",
    beforeMobilePath: null,
    afterPath: "w/o/after.jpg",
    status: "notified",
    snoozedUntil: null,
    projectId: null,
    aiCostCents: 11,
    suppressed: false,
    detectedAt: new Date("2026-12-12T06:25:00Z"),
    domain: "example.test",
    projectStatus: null,
    plan: "paid",
    ...overrides,
  };
}

afterEach(() => vi.clearAllMocks());

const render = async (params: Record<string, string> = {}) => renderToStaticMarkup(await OpportunitiesAdminPage({ searchParams: Promise.resolve(params) } as never));

describe("Admin -> Website opportunities", () => {
  it("lists the last scans in words, and marks a test's finding, which can only be tested again", async () => {
    const run = { id: "r1", domain: "example.test", websiteId: "w", trigger: "test", status: "done", outcome: "found", findings: 4, costCents: 12, note: "speed 2.1 s", startedAt: new Date("2026-12-15T18:00:00Z") };
    state.load.mockResolvedValue({ rows: [row({ signature: "test:x", suppressed: true })], total: 1, funnel: FUNNEL, ...TODAY, runs: [run, { ...run, id: "r2", trigger: "cron", outcome: "nothing", note: null }], settings: settingsFromRows([]), keys: { screenshot: true, pagespeed: true, ai: true } });
    const html = await render();
    for (const text of ["Last scans", "Test only", "Found (4)", "speed 2.1 s", "Daily job", "Nothing to offer", "test only", "Test again: "]) expect(html).toContain(text);
    expect(html).not.toContain("Show again");
    expect(html).not.toContain("Mark fixed: ");
  });

  it("counts what was found on addresses that are not websites, and only then", async () => {
    const data = { rows: [row()], total: 1, funnel: FUNNEL, ...TODAY, settings: settingsFromRows([]), keys: { screenshot: true, pagespeed: true, ai: true } };
    state.load.mockResolvedValue(data);
    expect(await render()).not.toContain("not a website");
    const run = { id: "r1", domain: "vm.tiktok.com", websiteId: "w", trigger: "admin", status: "skipped", outcome: "not_a_website", findings: 0, costCents: 0, note: null, startedAt: new Date("2026-12-15T18:00:00Z") };
    state.load.mockResolvedValue({ ...data, runs: [run], notWebsites: { findings: 3, domains: ["vm.tiktok.com"] } });
    const html = await render();
    expect(html).toContain("vm.tiktok.com");
    expect(html).toContain("Not a website - skipped");
  });

  it("shows the switch OFF by default, the missing keys, every kind with its price, and the funnel", async () => {
    state.load.mockResolvedValue({ rows: [], total: 0, funnel: FUNNEL, ...TODAY, settings: settingsFromRows([]), keys: { screenshot: false, pagespeed: false, ai: true } });
    const html = await render();
    expect(state.load).toHaveBeenCalledWith({ status: undefined, kind: undefined, plan: "all", page: 1 });
    expect(html).toContain('aria-label="Website opportunities: off"');
    expect(html).toContain("SCREENSHOTONE_ACCESS_KEY");
    expect(html).toContain("Not set (nothing runs)");
    expect(html).toContain("A questions and answers section");
    expect(html).toContain('placeholder="hidden"');
    expect(html).toContain("Found, last 90 days");
    expect(html).toContain("3 / 2");
    expect(html).toContain("$4.80");
    expect(html).toContain("Switch website opportunities on above");
  });

  it("lists what was found with its pictures, status, cost and actions, and passes the filters", async () => {
    state.load.mockResolvedValue({
      rows: [row(), row({ id: "44444444-4444-4444-8444-444444444444", status: "requested", projectId: "55555555-5555-4555-8555-555555555555", projectStatus: "quote_requested", suppressed: true })],
      total: 2,
      funnel: FUNNEL, ...TODAY,
      settings: settingsFromRows([{ key: "opportunities:enabled", value: 1 }, { key: "opportunities:price:no_faq", value: 190 }]),
      keys: { screenshot: true, pagespeed: true, ai: true },
    });
    const html = await render({ status: "notified", kind: "no_faq", plan: "paid", page: "1" });
    expect(state.load).toHaveBeenCalledWith({ status: "notified", kind: "no_faq", plan: "paid", page: 1 });
    expect(html).toContain('aria-label="Website opportunities: on"');
    expect(html).toContain('value="190"');
    expect(html).toContain("example.test");
    expect(html).toContain("/api/opportunities/image?id=11111111-1111-4111-8111-111111111111&amp;role=after");
    expect(html).toContain("Regenerate");
    expect(html).toContain("Mark fixed");
    expect(html).toContain("Show again");
    expect(html).toContain("/admin/website-projects?project=55555555-5555-4555-8555-555555555555");
    expect(html).toContain("$0.11");
  });

  it("links the phone pictures of a desktop finding, the after from evidence (15 Dec)", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const websiteId = "22222222-2222-4222-8222-222222222222";
    state.load.mockResolvedValue({
      rows: [
        row({ beforeMobilePath: `${websiteId}/${id}/before-mobile.jpg`, evidence: { weight: 55, afterMobilePath: `${websiteId}/${id}/after-mobile.jpg` } }),
        row({ id: "44444444-4444-4444-8444-444444444444", evidence: { afterMobilePath: "elsewhere/after.jpg" } }),
      ],
      total: 2,
      funnel: FUNNEL, ...TODAY,
      settings: settingsFromRows([{ key: "opportunities:enabled", value: 1 }]),
      keys: { screenshot: true, pagespeed: true, ai: true },
    });
    const html = await render();
    expect(html).toContain("Before, phone");
    expect(html).toContain(`/api/opportunities/image?id=${id}&amp;role=after_mobile`);
    expect(html).toContain("After, phone");
    // A path outside the opportunity's own folder is not linked.
    expect(html).not.toContain("id=44444444-4444-4444-8444-444444444444&amp;role=after_mobile");
  });

  it("ignores a filter value it does not know", async () => {
    state.load.mockResolvedValue({ rows: [], total: 0, funnel: FUNNEL, ...TODAY, settings: settingsFromRows([]), keys: { screenshot: true, pagespeed: true, ai: true } });
    await render({ status: "drop table", kind: "nope", plan: "gold" });
    expect(state.load).toHaveBeenCalledWith({ status: undefined, kind: undefined, plan: "all", page: 1 });
  });

  const load = (extra: Record<string, unknown>) =>
    state.load.mockResolvedValue({ rows: [], total: 0, funnel: FUNNEL, settings: settingsFromRows([{ key: "opportunities:enabled", value: 1 }]), keys: { screenshot: true, pagespeed: true, ai: true }, ...TODAY, ...extra });
  const button = (html: string) => /<button[^>]*>Run today&#x27;s scans now<\/button>/.exec(html)?.[0] ?? "";

  it("says how many websites today's scans would take before the button is pressed, and the last automatic scan", async () => {
    load({ lastScan: { at: new Date("2026-12-15T06:21:30Z"), websites: 4, found: 3, failed: 1 } });
    const html = await render();
    expect(html).toContain("Days after sign-up before the first scan");
    expect(html).toContain("17 websites would be scanned now. 31 websites due in all. 3 of 20 looked at today.");
    expect(button(html)).not.toBe("");
    expect(button(html)).not.toContain('disabled=""');
    expect(html).toContain("2026-12-15 06:21 UTC: 4 websites looked at, 3 with a finding, 1 failed");
  });

  it("cannot be pressed when nobody would be scanned, and says why", async () => {
    load({ today: { ...TODAY.today, reason: "missing_keys", toQueue: 0, why: "Missing keys: ANTHROPIC_API_KEY." } });
    const html = await render();
    expect(html).toContain("Missing keys: ANTHROPIC_API_KEY. 31 websites due in all.");
    expect(button(html)).toContain('disabled=""');
    expect(html).toContain("None yet: the daily job");
  });

  it("still opens when today's selection could not be read", async () => {
    load({ today: null });
    const html = await render();
    expect(html).toContain("Could not be read just now");
    expect(button(html)).toContain('disabled=""');
  });
});
