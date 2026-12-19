import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Website improvement opportunities: the pure parts (no database, no network, no real AI call). */

const ai = vi.hoisted(() => ({ create: vi.fn(), configured: true }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { beta: { messages: { create: ai.create } } },
  isAiConfigured: () => ai.configured,
  MODELS: { GENERATION: "claude-opus-5-5" },
}));
vi.mock("@/lib/usage", () => ({ llmCostUsd: () => 0.0612 }));

import { LOCALES } from "@/lib/i18n/config";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";

import { DEFAULT_BRAND, extractBrand } from "./detect/brand";
import { eligibility, nextEmail, pickToday, whyNone, type Candidate, type EmailRow } from "./eligibility";
import { buildPitchPrompt, confirmedServices, parsePitch, parsePitches, schemaFor, writePitch, type PitchInput } from "./ai";
import { DEFAULT_DAILY_LIMIT, DEFAULT_RUN_CAP_CENTS, settingsFromRows } from "./settings";
import { normalizePageUrl, opportunitySignature } from "./signature";
import { DEEP_KINDS } from "./deep/kinds";
import { afterMobilePathOf, improvementsHref, KIND_TEMPLATE, OPPORTUNITY_KINDS, picturePathsOf, proofPictureOf } from "./shared";
import { escapeHtml, injectionScript, markerScript, previewSpecSchema, sectionCss, sectionHtml, standalonePage } from "./templates";
import { checkImageToken, imageToken } from "./tokens";

const NOW = new Date("2026-12-12T08:00:00Z");
const DAY = 86_400_000;

describe("signature", () => {
  it("is the same for the same finding on the same page, whatever the address's form", () => {
    expect(normalizePageUrl("https://WWW.Example.test/Services/?utm_source=x#top")).toBe(normalizePageUrl("https://www.example.test/Services"));
    const a = opportunitySignature("no_faq", "https://www.example.test/", "no_faq");
    expect(a).toBe(opportunitySignature("no_faq", "https://www.example.test", "no_faq"));
    expect(a).toHaveLength(40);
    expect(a).not.toBe(opportunitySignature("no_blog", "https://www.example.test/", "no_blog"));
    expect(opportunitySignature("stale_blog", "https://a.test/", "stale_blog:2026-01-01")).not.toBe(opportunitySignature("stale_blog", "https://a.test/", "stale_blog:2026-03-01"));
  });
});

describe("eligibility", () => {
  const base: Candidate = {
    websiteId: "w1",
    organizationId: "o1",
    domain: "example.test",
    plan: "paid",
    createdAt: new Date(NOW.getTime() - 30 * DAY),
    lastRunAt: null,
    lastOpportunityAt: null,
    optedOut: false,
  };

  it("takes paid, trial and Free websites, with or without a Website Health check", () => {
    expect(eligibility(base, NOW)).toEqual({ eligible: true });
    expect(eligibility({ ...base, plan: "trial" }, NOW).eligible).toBe(true);
    expect(eligibility({ ...base, plan: "free" }, NOW).eligible).toBe(true);
  });

  it("refuses with a reason", () => {
    expect(eligibility({ ...base, optedOut: true }, NOW)).toEqual({ eligible: false, reason: "opted_out" });
    expect(eligibility({ ...base, plan: "none" }, NOW)).toEqual({ eligible: false, reason: "plan" });
    expect(eligibility({ ...base, createdAt: new Date(NOW.getTime() - DAY) }, NOW)).toEqual({ eligible: false, reason: "too_new" });
    expect(eligibility({ ...base, plan: "free", lastRunAt: new Date(NOW.getTime() - 60 * DAY) }, NOW)).toEqual({ eligible: false, reason: "free_done" });
    expect(eligibility({ ...base, lastRunAt: new Date(NOW.getTime() - 3 * DAY) }, NOW)).toEqual({ eligible: false, reason: "recent" });
    expect(eligibility({ ...base, lastRunAt: new Date(NOW.getTime() - 20 * DAY) }, NOW).eligible).toBe(true);
    expect(eligibility({ ...base, domain: "vm.tiktok.com" }, NOW)).toEqual({ eligible: false, reason: "not_a_website" });
  });

  it("picks the longest unseen first, up to the day's limit", () => {
    const list: Candidate[] = [
      { ...base, websiteId: "seen-recently", lastRunAt: new Date(NOW.getTime() - 15 * DAY) },
      { ...base, websiteId: "never" },
      { ...base, websiteId: "seen-long-ago", lastRunAt: new Date(NOW.getTime() - 40 * DAY) },
      { ...base, websiteId: "not-eligible", plan: "none" },
    ];
    expect(pickToday(list, NOW, 2).map((c) => c.websiteId)).toEqual(["never", "seen-long-ago"]);
    expect(pickToday(list, NOW, 0)).toEqual([]);
  });

});

describe("the weekly emails", () => {
  const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
  const row = (id: string, weight: number, overrides: Partial<EmailRow> = {}): EmailRow => ({
    id,
    weight,
    status: "notified",
    suppressed: false,
    detectedAt: ago(30),
    requestedAt: null,
    dismissedAt: null,
    snoozedUntil: null,
    updatedAt: ago(30),
    ...overrides,
  });
  const sent = (opportunityId: string, days: number, status = "sent") => ({ opportunityId, status, at: ago(days) });
  const three = [row("small", 55), row("big", 90), row("middle", 74)];

  it("starts with the biggest problem, then one a week, biggest first", () => {
    expect(nextEmail(three, [], NOW)).toEqual({ id: "big" });
    expect(nextEmail(three, [sent("big", 6)], NOW)).toEqual({ none: "paced" });
    expect(nextEmail(three, [sent("big", 7)], NOW)).toEqual({ id: "middle" });
    expect(nextEmail(three, [sent("big", 14), sent("middle", 7)], NOW)).toEqual({ id: "small" });
  });

  it("stops after three, and when every problem was shown or opened", () => {
    const four = [...three, row("fourth", 50)];
    expect(nextEmail(four, [sent("big", 21), sent("middle", 14), sent("small", 7)], NOW)).toEqual({ none: "series_done" });
    expect(nextEmail([row("big", 90, { status: "viewed" })], [], NOW)).toEqual({ none: "nothing_new" });
    expect(nextEmail([row("big", 90, { suppressed: true })], [], NOW)).toEqual({ none: "nothing_new" });
  });

  it("stops when the customer answers or says no, and waits while one is put off", () => {
    expect(nextEmail([...three, row("asked", 92, { status: "requested", requestedAt: ago(3) })], [], NOW)).toEqual({ none: "answered" });
    expect(nextEmail([...three, row("no", 92, { status: "dismissed", dismissedAt: ago(3) })], [], NOW)).toEqual({ none: "answered" });
    expect(nextEmail([...three, row("question", 92, { status: "interested", updatedAt: ago(3) })], [], NOW)).toEqual({ none: "answered" });
    expect(nextEmail([...three, row("later", 92, { status: "snoozed", snoozedUntil: ago(-4) })], [], NOW)).toEqual({ none: "remind_later" });
  });

  it("an answer from before the problem was found does not silence a new one", () => {
    expect(nextEmail([row("new", 80, { detectedAt: ago(1) }), row("old", 92, { status: "requested", detectedAt: ago(40), requestedAt: ago(35) })], [], NOW)).toEqual({ id: "new" });
  });

  it("tries a failed email again, and keeps the pace after a skipped one", () => {
    expect(nextEmail(three, [sent("big", 1, "failed")], NOW)).toEqual({ id: "big" });
    expect(nextEmail(three, [sent("big", 1, "skipped")], NOW)).toEqual({ none: "paced" });
  });
});

describe("why nobody is picked today", () => {
  const facts = { reason: null, eligible: 12, missingKeys: [], dailyLimit: 20, minAgeDays: 2, usedToday: 0 };

  it("says nothing when somebody is, and names the cause otherwise", () => {
    expect(whyNone(facts)).toBeNull();
    expect(whyNone({ ...facts, reason: "disabled" })).toContain("switched off");
    expect(whyNone({ ...facts, reason: "automatic_off" })).toContain("switched off");
    expect(whyNone({ ...facts, reason: "missing_keys", missingKeys: ["ANTHROPIC_API_KEY"] })).toBe("Missing keys: ANTHROPIC_API_KEY.");
    expect(whyNone({ ...facts, reason: "limit_reached", usedToday: 20 })).toContain("20 of 20");
    expect(whyNone({ ...facts, reason: "nobody_eligible", eligible: 0 })).toContain("No website is due");
  });
});

describe("settings", () => {
  it("defaults: the feature OFF, every basic kind on, the deeper ones off, no price, the default limit and cap", () => {
    const settings = settingsFromRows([]);
    expect(settings.enabled).toBe(false);
    // Customers are only scanned and emailed by themselves once an administrator says so.
    expect(settings.automatic).toBe(false);
    expect(OPPORTUNITY_KINDS.filter((kind) => !settings.kinds[kind])).toEqual([...DEEP_KINDS]);
    expect(OPPORTUNITY_KINDS.every((kind) => settings.prices[kind] === null)).toBe(true);
    expect(settings.dailyLimit).toBe(DEFAULT_DAILY_LIMIT);
    expect(settings.runCapCents).toBe(DEFAULT_RUN_CAP_CENTS);
    expect(settings.minAgeDays).toBe(2);
  });

  it("reads the administrators' rows", () => {
    const settings = settingsFromRows([
      { key: "opportunities:enabled", value: 1 },
      { key: "opportunities:kind:no_faq", value: 0 },
      { key: "opportunities:price:no_blog", value: 290 },
      { key: "opportunities:days:no_blog", value: 5 },
      { key: "opportunities:price:no_contact", value: 150 },
      { key: "opportunities:daily_limit", value: 5 },
      { key: "opportunities:run_cap_cents", value: 30 },
    ]);
    expect(settings.enabled).toBe(true);
    expect(settings.kinds.no_faq).toBe(false);
    expect(settings.prices.no_blog).toEqual({ euros: 290, days: 5 });
    expect(settings.prices.no_contact).toEqual({ euros: 150, days: null });
    expect(settings.dailyLimit).toBe(5);
    expect(settings.runCapCents).toBe(30);
  });
});

describe("tokens", () => {
  const saved = process.env.BETTER_AUTH_SECRET;
  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = "test-secret-not-real";
  });
  afterEach(() => {
    process.env.BETTER_AUTH_SECRET = saved;
  });

  it("signs one picture of one opportunity", () => {
    const token = imageToken("opp-1", "after")!;
    expect(checkImageToken("opp-1", "after", token)).toBe(true);
    expect(checkImageToken("opp-1", "before", token)).toBe(false);
    expect(checkImageToken("opp-2", "after", token)).toBe(false);
    expect(checkImageToken("opp-1", "after", `${token}x`)).toBe(false);
  });

  it("signs nothing without a secret", () => {
    delete process.env.BETTER_AUTH_SECRET;
    expect(imageToken("opp-1", "after")).toBeNull();
    expect(checkImageToken("opp-1", "after", "anything")).toBe(false);
  });
});

const LABELS = { ribbon: "Preview", exampleReviews: "Example reviews" };

describe("templates", () => {
  const hostile = '<script>alert(1)</script>"onload="x';
  const spec = previewSpecSchema.parse({
    template: "faq",
    title: hostile,
    subtitle: "Answers",
    items: [{ title: hostile, text: "<img src=x onerror=alert(1)>" }],
    button: "Ask",
    colors: { primary: "red;background:url(javascript:x)", accent: "#123456" },
  });

  it("escapes every word and refuses a colour that is not a hex", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    const html = sectionHtml(spec, DEFAULT_BRAND, LABELS);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Preview");
    const page = standalonePage(spec, DEFAULT_BRAND, LABELS, "en");
    expect(page).not.toContain("javascript:");
    expect(page).not.toContain("<script>alert");
  });

  it("draws every kind's template", () => {
    for (const kind of OPPORTUNITY_KINDS) {
      const one = previewSpecSchema.parse({ template: KIND_TEMPLATE[kind], title: "A new section", items: [{ title: "One", text: "First" }], button: "Go" });
      const html = sectionHtml(one, DEFAULT_BRAND, LABELS);
      expect(html, kind).toContain("data-repget-preview");
      // The phone menu shows the entries, not a heading; every other kind shows its heading.
      expect(html, kind).toContain(KIND_TEMPLATE[kind] === "mobile_menu" ? "One" : "A new section");
    }
  });

  it("never shows example reviews without saying that they are examples", () => {
    const reviews = previewSpecSchema.parse({ template: "testimonials_strip", title: "What our homeowners say", items: [{ title: "A homeowner", text: "Kept us informed." }] });
    expect(sectionHtml(reviews, DEFAULT_BRAND, LABELS)).toContain("Example reviews");
    expect(standalonePage(reviews, DEFAULT_BRAND, LABELS)).toContain("Example reviews");
    expect(sectionHtml(spec, DEFAULT_BRAND, LABELS)).not.toContain("Example reviews");
    for (const locale of LOCALES) expect(improvementsCopy(locale).page.exampleReviews.length, locale).toBeGreaterThan(20);
  });

  it("puts the section back when the page throws it away, and seals the picture only while it shows", () => {
    for (const script of [injectionScript(spec, DEFAULT_BRAND, LABELS), markerScript(spec, "Missing here", "#0f766e")]) {
      expect(script).toContain("if(!el.isConnected||");
      expect(script).toContain("rgpSeal(el)");
      expect(script).toContain("window.navigation.addEventListener('navigate'");
    }
  });

  it("injects the section as data, never as code from the words", () => {
    const script = injectionScript(spec, DEFAULT_BRAND, LABELS);
    expect(script).not.toContain("<script>alert(1)</script>");
    expect(() => new Function(script)).not.toThrow();
  });

  it("brings the section's own CSS into the live page, so the after picture is styled", () => {
    const script = injectionScript(spec, DEFAULT_BRAND, LABELS);
    expect(script).toContain("createElement('style')");
    expect(script).toContain(".rgp{all:initial");
    expect(script).toContain(".rgp .rgp-faq");
  });
});

describe("the AI pitch", () => {
  const good = {
    kind: "no_faq",
    headline: "Answer your patients' questions before they call",
    problem: "Visitors cannot find answers about prices, insurance or the first visit on the homepage.",
    solution: "We add a short FAQ section with the five questions patients ask most.",
    benefits: ["Fewer repeated calls", "More trust before booking", "Answers Google can show"],
    cta: "I want this on my website",
    preview: { title: "Questions patients ask", subtitle: "", items: [{ title: "Do you take my insurance?", text: "Yes, most plans." }], button: "", placement: "before_footer", colors: { primary: "#0f766e", accent: "#f59e0b" } },
  };

  it("accepts a valid answer and forces the template from the kind", () => {
    const result = parsePitch({ ...good, preview: { ...good.preview, template: "hero_cta" } }, ["no_faq", "no_cta"]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pitch.kind).toBe("no_faq");
      expect(result.pitch.preview.template).toBe(KIND_TEMPLATE.no_faq);
    }
  });

  it("refuses scores, audits, unknown kinds and wrong shapes", () => {
    expect(parsePitch({ ...good, headline: "Your website scored 42/100 today" }, ["no_faq"])).toMatchObject({ ok: false });
    expect(parsePitch({ ...good, problem: "Our audit found many problems on your homepage." }, ["no_faq"])).toMatchObject({ ok: false });
    expect(parsePitch(good, ["no_blog"])).toMatchObject({ ok: false });
    expect(parsePitch({ ...good, benefits: ["Only one"] }, ["no_faq"])).toMatchObject({ ok: false });
    expect(parsePitch({ ...good, headline: "x".repeat(96) }, ["no_faq"])).toMatchObject({ ok: false });
  });

  it("keeps every usable problem, one per kind; a bad entry does not cost the others", () => {
    const blog = { ...good, kind: "no_blog", headline: "Nothing to read between two visits" };
    const answer = parsePitches({ problems: [good, { ...blog, benefits: [] }, blog, good, { ...good, kind: "invented" }] }, ["no_faq", "no_blog"]);
    expect(answer.ok && answer.pitches.map((pitch) => pitch.kind)).toEqual(["no_faq", "no_blog"]);
    expect(answer.ok && answer.dropped).toMatch(/^no_blog: benefits.* \| invented: Kind not allowed/);
    expect(parsePitches({ problems: [] }, ["no_faq"])).toMatchObject({ ok: false, reason: "none" });
    expect(parsePitches({ problems: [{ ...blog, benefits: [] }] }, ["no_blog"])).toMatchObject({ ok: false, reason: "unusable" });
    expect(parsePitches(good, ["no_faq"])).toMatchObject({ ok: false, reason: "unusable" });
  });

  const input: PitchInput = {
    locale: "it",
    website: { url: "https://www.example-dental.test/", name: "Example Dental", industry: "Dentist", language: "it", country: "IT", description: null },
    brand: DEFAULT_BRAND,
    findings: [{ kind: "no_faq", pageUrl: "https://www.example-dental.test/", weight: 55, evidenceKey: "no_faq", evidence: { faqSection: false } }],
    allowedKinds: ["no_faq", "no_cta"],
    screenshots: { desktop: { data: Buffer.from("jpg"), contentType: "image/jpeg" }, mobile: null },
  };

  it("marks the faults a visitor feels, strongest first, and asks for every problem", async () => {
    const prompt = buildPitchPrompt({
      ...input,
      findings: [
        { kind: "slow_mobile", pageUrl: "https://www.example-dental.test/", weight: 90, evidenceKey: "slow_mobile", evidence: {} },
        { kind: "no_faq", pageUrl: "https://www.example-dental.test/", weight: 55, evidenceKey: "no_faq", evidence: {} },
      ],
    });
    expect(prompt).toContain("- FELT slow_mobile");
    expect(prompt).toContain("- no_faq");
    ai.create.mockReset().mockRejectedValue(Object.assign(new Error("bad"), { status: 400 }));
    await writePitch(input);
    const system = ai.create.mock.calls[0][0].system as string;
    expect(system).toContain("One entry for every finding in the list");
    expect(system).toContain("never promise a time or a speed after the fix");
    ai.create.mockReset();
  });

  it("makes one Opus call at low effort with strict JSON and the screenshot, and records its cost", async () => {
    ai.configured = true;
    ai.create.mockResolvedValueOnce({ content: [{ type: "text", text: JSON.stringify({ problems: [good] }) }], usage: { input_tokens: 4000, output_tokens: 600 } });
    const outcome = await writePitch(input);
    expect(ai.create).toHaveBeenCalledTimes(1);
    const request = ai.create.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.effort).toBe("low");
    expect(request.output_config.format.type).toBe("json_schema");
    expect(JSON.stringify(request.messages)).toContain('"type":"image"');
    expect(JSON.stringify(request.messages)).toContain("Italian");
    expect(outcome).toMatchObject({ ok: true, costCents: 7 });
  });

  it("sends a schema structured output accepts: no maxItems, no minItems above 1 (both a 400 on 14 Dec 2026)", () => {
    const problems: string[] = [];
    const walk = (node: unknown, path: string): void => {
      if (!node || typeof node !== "object") return;
      const { minItems, maxItems } = node as { minItems?: unknown; maxItems?: unknown };
      if (typeof minItems === "number" && minItems > 1) problems.push(`${path}.minItems`);
      if (maxItems !== undefined) problems.push(`${path}.maxItems`);
      Object.entries(node).forEach(([key, value]) => walk(value, `${path}.${key}`));
    };
    walk(schemaFor(["no_faq", "no_cta", "missing_service_pages"]), "schema");
    expect(problems).toEqual([]);
  });

  it("checks services without a page by meaning, against the website's own pages", async () => {
    const services = { kind: "missing_service_pages" as const, pageUrl: "https://www.example-dental.test/", weight: 58, evidenceKey: "s", evidence: { services: ["AI visibility", "Podcasts", "Crowns"] } };
    const prompt = buildPitchPrompt({ ...input, findings: [services], pages: [{ path: "/rank-on-chatgpt", title: "Rank on ChatGPT" }, { path: "/team", title: null }] });
    expect(prompt).toContain("/rank-on-chatgpt | Rank on ChatGPT\n/team");
    expect(buildPitchPrompt({ ...input, pages: [{ path: "/team", title: null }] })).not.toContain("/team");
    // The findings are checked against what the homepage says.
    expect(buildPitchPrompt({ ...input, homepageText: "Testimonials Now I can run again" })).toContain("Now I can run again");
    expect(buildPitchPrompt(input)).not.toContain("The homepage's words");
    expect(schemaFor(["missing_service_pages", "no_cta"]).required).toEqual(["services_without_page", "problems"]);
    expect(schemaFor(["no_cta"]).required).toEqual(["problems"]);
    expect(confirmedServices(services.evidence.services, ["podcasts ", "Crowns", "Invented"])).toEqual(["Podcasts", "Crowns"]);
    // One left is no problem, and neither is an answer that did not say.
    expect(confirmedServices(services.evidence.services, ["Crowns"])).toBeNull();
    expect(confirmedServices(services.evidence.services, undefined)).toBeNull();
  });

  it("records a refused request (400) as unusable instead of throwing, so the job does not retry it", async () => {
    ai.configured = true;
    ai.create.mockRejectedValueOnce(Object.assign(new Error("400 invalid_request_error"), { status: 400 }));
    expect(await writePitch(input)).toMatchObject({ ok: false, reason: "unusable", costCents: 0, error: "400 invalid_request_error" });
  });

  it("still throws other failures (an outage is retried)", async () => {
    ai.configured = true;
    ai.create.mockRejectedValueOnce(Object.assign(new Error("529 overloaded"), { status: 529 }));
    await expect(writePitch(input)).rejects.toThrow("529 overloaded");
  });

  it("makes no call without the AI key", async () => {
    ai.configured = false;
    ai.create.mockClear();
    expect(await writePitch(input)).toMatchObject({ ok: false, reason: "unavailable", costCents: 0 });
    expect(ai.create).not.toHaveBeenCalled();
    ai.configured = true;
  });
});

describe("picture problems on the run", () => {
  it("keeps the provider's reason, without keys or signatures", async () => {
    const { captureError } = await import("./run");
    expect(captureError({ ok: false, reason: "failed", error: "ScreenshotOne 400: bad scripts_wait_until" })).toBe("ScreenshotOne 400: bad scripts_wait_until");
    expect(captureError({ ok: false, reason: "failed", error: "GET https://api.test/take?access_key=abc123&signature=deadbeef failed" })).toBe(
      "GET https://api.test/take?access_key=***&signature=*** failed",
    );
    expect(captureError({ ok: false, reason: "unavailable" })).toBe("unavailable");
  });
});

describe("links", () => {
  it("stays in the app", () => {
    expect(improvementsHref("w1")).toBe("/websites/w1/improvements");
    expect(improvementsHref("w1", "o1")).toBe("/websites/w1/improvements?o=o1");
  });
});

describe("the proof's pictures (15 Dec)", () => {
  type Shot = { url: string; device: string; scripts?: string; allowErrorPage?: boolean };
  const image = (name: string) => ({ image: Buffer.from(name), contentType: "image/jpeg" });
  function provider(fail: (request: Shot) => boolean = () => false) {
    const capture = vi.fn(async (request: Shot) =>
      fail(request) ? { ok: false as const, reason: "failed" as const, error: `timeout on ${request.device}` } : { ok: true as const, ...image("shot"), provider: "fake" },
    );
    return { name: "fake", available: () => true, centsPerCapture: 1, capture };
  }
  const plan = (kind: (typeof OPPORTUNITY_KINDS)[number], pageUrl = "https://www.example.test/") => ({ kind, pageUrl, homepageUrl: "https://www.example.test/", scripts: { marker: "MARK", inject: "INJECT" } });
  const plain = { desktop: image("desktop"), mobile: image("mobile") };
  const save = vi.fn(async (index: number, name: string) => `w1/o${index}/${name}.jpg`);
  const take = async (plans: ReturnType<typeof plan>[], options: { fake?: ReturnType<typeof provider>; capCents?: number } = {}) => {
    const { problemPictures } = await import("./run");
    const fake = options.fake ?? provider();
    const cost = { cents: 2 };
    return { results: await problemPictures({ provider: fake, cost, capCents: options.capCents ?? 60, plans, plain, save }), shots: fake.capture.mock.calls.map(([request]) => request), cost };
  };

  it("photographs the real error page, and draws nothing for it", async () => {
    const { results, shots } = await take([plan("broken_pages", "https://www.example.test/old-offer")]);
    expect(shots).toEqual([{ url: "https://www.example.test/old-offer", device: "desktop", allowErrorPage: true }]);
    expect(results[0]).toEqual({ proof: { path: "w1/o0/proof.jpg", device: "desktop" }, preview: null, problems: [] });
  });

  it("marks the missing place on their phone, and shows the new section on a computer", async () => {
    const { results, shots, cost } = await take([plan("no_contact")]);
    expect(shots.map((shot) => `${shot.device}:${shot.scripts}`)).toEqual(["mobile:MARK", "desktop:INJECT"]);
    expect(results[0]).toEqual({ proof: { path: "w1/o0/proof.jpg", device: "mobile" }, preview: "w1/o0/after.jpg", problems: [] });
    expect(cost.cents).toBe(4);
  });

  it("uses the phone picture already taken for a slow page: no second capture", async () => {
    const { results, shots } = await take([plan("slow_mobile")]);
    expect(shots).toEqual([]);
    expect(results[0]).toEqual({ proof: { path: "w1/o0/proof.jpg", device: "mobile" }, preview: null, problems: [] });
  });

  it("falls back to the plain phone picture, never for an error page, and says what failed", async () => {
    const fake = provider((request) => request.scripts !== "INJECT");
    const { results } = await take([plan("no_contact"), plan("broken_pages", "https://www.example.test/x")], { fake });
    expect(results[0]).toMatchObject({ proof: { device: "mobile" }, problems: ["proof: timeout on mobile"] });
    expect(results[1]).toEqual({ proof: null, preview: null, problems: ["proof: timeout on desktop"] });
  });

  it("stays within the cost cap, the biggest problem's pictures first", async () => {
    const { results, shots, cost } = await take([plan("no_contact"), plan("no_faq")], { capCents: 5 });
    expect(shots).toHaveLength(3);
    expect(cost.cents).toBe(5);
    expect(results[0].problems).toEqual([]);
    expect(results[1].proof).not.toBeNull();
    expect(results[1].problems).toEqual(["preview: skipped, run cost cap"]);
  });

  it("serves a picture only from this opportunity's own folder", () => {
    const row = { id: "o1", websiteId: "w1" };
    expect(afterMobilePathOf({ ...row, evidence: { afterMobilePath: "w1/o1/after-mobile.jpg" } })).toBe("w1/o1/after-mobile.jpg");
    expect(proofPictureOf({ ...row, evidence: { proofPicture: { path: "w1/o1/proof.jpg", device: "mobile" } } })).toEqual({ path: "w1/o1/proof.jpg", device: "mobile" });
    for (const path of ["w2/o9/proof.jpg", "w1/o1/../../w2/o9/proof.jpg", 7, null]) {
      expect(proofPictureOf({ ...row, evidence: { proofPicture: { path } } })).toBeNull();
      expect(afterMobilePathOf({ ...row, evidence: { afterMobilePath: path } })).toBeNull();
    }
    expect(proofPictureOf({ ...row, evidence: null })).toBeNull();
    expect(proofPictureOf({ ...row, evidence: { proofPicture: "w1/o1/proof.jpg" } })).toBeNull();
    const evidence = { proofPicture: { path: "w1/o1/proof.jpg" }, afterMobilePath: "w1/o1/am.jpg" };
    expect(picturePathsOf({ ...row, evidence, beforeDesktopPath: "w1/o1/b.jpg", beforeMobilePath: null, afterPath: "w1/o1/a.jpg" })).toEqual(["w1/o1/b.jpg", "w1/o1/a.jpg", "w1/o1/am.jpg", "w1/o1/proof.jpg"]);
  });
});

describe("the section fits the website it is put in (16 Dec)", () => {
  const spec = previewSpecSchema.parse({ template: "blog_section", title: "Three articles", items: [{ title: "One" }, { title: "Two" }, { title: "Three" }], button: "Read" });

  it("leaves a narrow column and takes the page's own colours and fonts, in both pictures", () => {
    for (const script of [injectionScript(spec, DEFAULT_BRAND, LABELS), markerScript(spec, "Missing here", "#0f766e")]) {
      expect(script).toContain("'grid-column','1 / -1'");
      expect(script).toContain("rgpPut(");
      expect(script).toContain("rgpLook()");
      expect(() => new Function(script)).not.toThrow();
    }
  });

  it("keeps the scanned colours as the fallback, and never a heading too pale to read on white", () => {
    expect(sectionCss({ ...spec, colors: { primary: "#14b8a6", accent: "#312e81" } }, DEFAULT_BRAND)).toContain("var(--rgp-p,#14b8a6)");
    const pale = sectionCss({ ...spec, colors: { primary: "#ccc4a7", accent: "#f5f5dc" } }, DEFAULT_BRAND);
    expect(pale).toContain("var(--rgp-a,#111827)");
    expect(pale).not.toContain("#f5f5dc");
  });

  it("does not take a framework's default blue for the brand's", () => {
    const brand = extractBrand("<style>.a{color:#007bff}.b{color:#007bff}.btn{background:#ccc4a7}</style>", "https://example.com/");
    expect([brand.primary, brand.accent]).toEqual(["#ccc4a7", DEFAULT_BRAND.accent]);
  });
});

describe("the injected section on a phone (15 Dec)", () => {
  const spec = previewSpecSchema.parse({ template: "blog_section", title: "Three articles", items: [{ title: "One" }, { title: "Two" }, { title: "Three" }], button: "Read" });

  it("stacks the cards in one column and never grows wider than the screen", () => {
    const css = sectionCss(spec, DEFAULT_BRAND);
    expect(css).toContain("minmax(min(220px,100%),1fr)");
    expect(css).toContain("max-width:100%");
    const phone = css.slice(css.indexOf("@media (max-width:640px)"));
    expect(phone).toContain(".rgp .rgp-grid{grid-template-columns:1fr;");
    expect(phone).toContain(".rgp .rgp-split{grid-template-columns:1fr;");
  });

  it("scrolls a tall section to its top, and the marker box fits a phone", () => {
    const inject = injectionScript(spec, DEFAULT_BRAND, LABELS);
    const mark = markerScript(spec, "A page for each service goes here", "#0f766e");
    expect(inject).toContain("rgpShow(el)");
    expect(mark).toContain("rgpShow(box)");
    expect(mark).toContain("width:calc(100% - 24px)");
    expect(() => new Function(inject)).not.toThrow();
    expect(() => new Function(mark)).not.toThrow();
  });

  it("scrolls once, instantly: a smooth-scrolling site kept the phone picture at the top (imagestudio, 15 Dec)", () => {
    const inject = injectionScript(spec, DEFAULT_BRAND, LABELS);
    expect(inject).toContain("behavior:'instant'");
    expect(inject).toContain("scrollBehavior='auto'");
    expect(inject).not.toContain("scrollBy(");
  });
});
