import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { parseCrawlerAccess } from "@/lib/audit/ai-crawlers";

import { extraChecks, isLocalBusinessType, isQuestionHeading, samePhone, type ExtraInputs } from "./checks";
import { looksLikeLlmsTxt } from "./llms";
import { extractAuditSignals, isMapsUrl, phoneDigits } from "./page-signals";
import { page, ROBOTS_OK } from "./pages.fixture";

/**
 * The interactive audit's extra checks (Dec 12 ticket): AI search readiness,
 * Local, the technical extras and the speed thresholds - each a fact read
 * from the crawl, robots.txt or llms.txt.
 */

const inputs = (overrides: Partial<ExtraInputs> = {}): ExtraInputs => ({
  pages: [page()],
  robotsTxt: ROBOTS_OK,
  llmsTxt: true,
  crawlers: parseCrawlerAccess(ROBOTS_OK),
  speed: { available: false },
  ...overrides,
});
const types = (list: { type: string }[]) => list.map((issue) => issue.type);

describe("page signals", () => {
  const html = `<!doctype html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
      {"@type":"Plumber","name":"Example Plumbing","telephone":"+1 (555) 010-0199","address":{"@type":"PostalAddress","streetAddress":"1 Main St"},
       "sameAs":["https://www.facebook.com/example","https://maps.app.goo.gl/abc"]},
      {"@type":"WebSite","name":"Example"}]}</script>
    <script type="application/ld+json">{ not json</script>
    </head><body><a href="tel:+15550100199">Call</a><iframe src="https://www.google.com/maps/embed?pb=1"></iframe></body></html>`;

  it("reads structured data, phone, address, map and viewport before scripts are stripped", () => {
    const signals = extractAuditSignals(cheerio.load(html));
    expect(signals.schemaTypes).toEqual(expect.arrayContaining(["Plumber", "PostalAddress", "WebSite"]));
    expect(signals.entityName).toBe("Example Plumbing");
    expect(signals.sameAsCount).toBe(2);
    expect(signals.schemaPhone).toBe("15550100199");
    expect(signals.schemaAddress).toBe(true);
    expect(signals.telLinks).toEqual(["15550100199"]);
    expect(signals.mapsLink).toBe(true);
    expect(signals.viewport).toBe(true);
  });

  it("returns empty signals for a bare page and never throws on bad JSON", () => {
    const signals = extractAuditSignals(cheerio.load("<html><body><script type='application/ld+json'>[</script></body></html>"));
    expect(signals).toMatchObject({ schemaTypes: [], entityName: null, telLinks: [], mapsLink: false, viewport: false });
  });

  it("recognises map links and phone numbers", () => {
    expect(isMapsUrl("https://maps.app.goo.gl/xyz")).toBe(true);
    expect(isMapsUrl("https://www.google.com/maps/place/x")).toBe(true);
    expect(isMapsUrl("https://g.page/example")).toBe(true);
    expect(isMapsUrl("https://example.com/maps")).toBe(false);
    expect(phoneDigits("+44 (0)20 7946 0000")).toBe("4402079460000");
    expect(phoneDigits("12")).toBeNull();
  });
});

describe("AI search readiness", () => {
  it("flags blocked AI crawlers as critical, naming them", () => {
    const robots = "User-agent: GPTBot\nDisallow: /\n";
    const found = extraChecks(inputs({ robotsTxt: robots, crawlers: parseCrawlerAccess(robots) }));
    const blocked = found.find((issue) => issue.type === "ai_crawlers_blocked")!;
    expect(blocked.severity).toBe("critical");
    expect(blocked.params).toMatchObject({ count: 1, names: "ChatGPT" });
  });

  it("flags missing structured data, llms.txt and question headings", () => {
    const found = types(extraChecks(inputs({ llmsTxt: false, pages: [page({ headings: ["Welcome", "Our services"] })] })));
    expect(found).toEqual(expect.arrayContaining(["no_structured_data", "no_llms_txt", "few_answer_headings"]));
  });

  it("asks for sameAs once the business is declared, and an entity when nothing names it", () => {
    expect(types(extraChecks(inputs({ pages: [page({}, { schemaTypes: ["Organization"], entityName: "Example" })] })))).toContain("entity_no_sameas");
    expect(types(extraChecks(inputs({ pages: [page({ ogSiteName: null })] })))).toContain("entity_unclear");
    expect(types(extraChecks(inputs()))).not.toContain("entity_unclear");
  });

  it("recognises question headings in the site's languages", () => {
    for (const heading of ["How much does a plumber cost?", "¿Cuánto cuesta?", "Pourquoi choisir un plombier", "Wie viel kostet das", "Quanto costa un idraulico", "Cât costă un instalator", "Qué incluye el servicio"]) {
      expect(isQuestionHeading(heading), heading).toBe(true);
    }
    for (const heading of ["Our services", "Contact", "Comewithus today", "Whatever you need"]) {
      expect(isQuestionHeading(heading), heading).toBe(false);
    }
  });
});

describe("local presence", () => {
  it("suggests (info) the local details to a site that shows no local signal", () => {
    const found = extraChecks(inputs());
    const local = found.filter((issue) => issue.type.startsWith("local_"));
    expect(types(local)).toEqual(["local_no_business_schema", "local_no_phone", "local_no_address", "local_no_maps_link"]);
    expect(local.every((issue) => issue.severity === "info")).toBe(true);
  });

  it("warns a site that presents itself locally but has no LocalBusiness markup", () => {
    const found = extraChecks(inputs({ pages: [page({}, { telLinks: ["15550100199"] })] }));
    expect(found.find((issue) => issue.type === "local_no_business_schema")!.severity).toBe("warning");
    expect(types(found)).not.toContain("local_no_phone");
  });

  it("catches a phone number that differs between the markup and the page (NAP)", () => {
    const local = { schemaTypes: ["Dentist"], schemaPhone: "15550100199", telLinks: ["15550109999"], schemaAddress: true, mapsLink: true };
    expect(types(extraChecks(inputs({ pages: [page({}, local)] })))).toEqual(expect.not.arrayContaining(["local_no_business_schema", "local_no_address", "local_no_maps_link"]));
    expect(types(extraChecks(inputs({ pages: [page({}, local)] })))).toContain("local_nap_mismatch");
    expect(types(extraChecks(inputs({ pages: [page({}, { ...local, telLinks: ["5550100199"] })] })))).not.toContain("local_nap_mismatch");
  });

  it("knows a local business type from an organisation", () => {
    expect(isLocalBusinessType("LocalBusiness")).toBe(true);
    expect(isLocalBusinessType("Dentist")).toBe(true);
    expect(isLocalBusinessType("ProfessionalService")).toBe(true);
    expect(isLocalBusinessType("Organization")).toBe(false);
    expect(isLocalBusinessType("Service")).toBe(false);
    expect(samePhone("+1 555 010 0199", "5550100199")).toBe(true);
  });
});

describe("technical extras", () => {
  it("flags http, a missing robots.txt or sitemap line, and pages without a viewport", () => {
    expect(types(extraChecks(inputs({ pages: [page({ finalUrl: "http://example.com/" })] })))).toContain("no_https");
    expect(types(extraChecks(inputs({ robotsTxt: null, crawlers: parseCrawlerAccess(null) })))).toContain("no_robots_txt");
    expect(types(extraChecks(inputs({ robotsTxt: "User-agent: *\nDisallow:\n" })))).toContain("no_sitemap_declared");
    expect(types(extraChecks(inputs({ pages: [page({}, { viewport: false })] })))).toContain("no_viewport");
    // A snapshot stored before signals existed is not blamed for a missing viewport.
    expect(types(extraChecks(inputs({ pages: [page({ auditSignals: undefined })] })))).not.toContain("no_viewport");
  });
});

describe("speed", () => {
  it("adds nothing without a speed test", () => {
    expect(types(extraChecks(inputs())).some((type) => ["slow_lcp", "layout_shift", "blocking_time"].includes(type))).toBe(false);
  });

  it("grades a measurement against Google's thresholds", () => {
    const found = extraChecks(inputs({ speed: { available: true, performance: 30, lcpMs: 5200, cls: 0.15, tbtMs: 250, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-12T00:00:00Z" } }));
    expect(found.find((issue) => issue.type === "slow_lcp")).toMatchObject({ severity: "critical", params: { seconds: "5.2" } });
    expect(found.find((issue) => issue.type === "layout_shift")).toMatchObject({ severity: "warning" });
    expect(found.find((issue) => issue.type === "blocking_time")).toMatchObject({ severity: "warning", params: { ms: 250 } });
  });
});

describe("llms.txt", () => {
  it("does not count an HTML page answering every address", () => {
    expect(looksLikeLlmsTxt("text/plain", "# Example\n> A plumber in Springfield")).toBe(true);
    expect(looksLikeLlmsTxt("text/html", "<!doctype html><html>")).toBe(false);
    expect(looksLikeLlmsTxt("text/plain", "<html><body>Not found</body></html>")).toBe(false);
    expect(looksLikeLlmsTxt("text/plain", "")).toBe(false);
  });
});

describe("the speed adapter", () => {
  it("maps a PageSpeed answer, and anything else to not available", async () => {
    const { fromPageSpeed, measureSpeed } = await import("./speed-source");
    const metrics = { fcpMs: 1200, lcpMs: 3100, cls: 0.04, tbtMs: 180, speedIndexMs: 2500, performance: 72 };
    expect(fromPageSpeed({ status: "ok", url: "https://example.com/", metrics, fetchedAt: "2026-12-12T00:00:00Z", cached: false })).toEqual({
      available: true,
      performance: 72,
      lcpMs: 3100,
      cls: 0.04,
      tbtMs: 180,
      inpMs: null,
      strategy: "mobile",
      fetchedAt: "2026-12-12T00:00:00Z",
    });
    expect(fromPageSpeed({ status: "ok", url: "https://example.com/", metrics: { ...metrics, performance: null }, fetchedAt: "x", cached: true })).toEqual({ available: false });
    expect(fromPageSpeed({ status: "unavailable" })).toEqual({ available: false });
    expect(fromPageSpeed({ status: "failed", error: "quota" })).toEqual({ available: false });
    // Until S4's pagespeed.ts is wired: not available.
    expect(await measureSpeed("https://example.com/")).toEqual({ available: false });
  });

  it("gives up on a slow or failing test instead of holding the scan", async () => {
    const { measureSpeedWithin } = await import("./speed-source");
    const never = () => new Promise<never>(() => {});
    expect(await measureSpeedWithin("https://example.com/", 10, never)).toEqual({ available: false });
    expect(await measureSpeedWithin("https://example.com/", 1000, async () => Promise.reject(new Error("x")))).toEqual({ available: false });
  });
});
