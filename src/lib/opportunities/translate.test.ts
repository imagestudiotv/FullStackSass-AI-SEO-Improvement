import { beforeEach, describe, expect, it, vi } from "vitest";

/** An improvement's words in the dashboard's language (15 Dec): the AI call mocked, the cache and the fallbacks. */

const ai = vi.hoisted(() => ({ create: vi.fn(), configured: true }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { beta: { messages: { create: ai.create } } },
  isAiConfigured: () => ai.configured,
  MODELS: { GENERATION: "claude-opus-5-5" },
}));
vi.mock("@/lib/usage", () => ({ llmCostUsd: () => 0.0212 }));

import type { OpportunityView } from "./shared";
import {
  applyTranslation,
  cachedTranslation,
  localizeViews,
  MAX_TRANSLATIONS_PER_VIEW,
  parseTranslation,
  translateOpportunity,
  translationSchema,
  type OpportunityText,
  type TranslatableRow,
  type TranslateOutcome,
} from "./translate";

const ENGLISH: OpportunityText = {
  headline: "Answer your visitors' questions before they call",
  problem: "Visitors cannot find answers about prices or the first visit.",
  solution: "We add a short FAQ section with the questions people ask most.",
  benefits: ["Fewer repeated calls", "More trust before booking", "Answers Google can show"],
  cta: "I want this on my website",
};

const ROMANIAN: OpportunityText = {
  headline: "Răspundeți la întrebările vizitatorilor înainte să sune",
  problem: "Vizitatorii nu găsesc răspunsuri despre prețuri sau prima vizită.",
  solution: "Adăugăm o secțiune scurtă de întrebări frecvente.",
  benefits: ["Mai puține apeluri repetate", "Mai multă încredere înainte de rezervare", "Răspunsuri pe care Google le poate afișa"],
  cta: "Vreau asta pe site-ul meu",
};

function row(overrides: Partial<TranslatableRow> = {}): TranslatableRow {
  return { id: "o1", websiteId: "w1", locale: "en", evidence: {}, ...ENGLISH, ...overrides };
}

function view(overrides: Partial<OpportunityView> = {}): OpportunityView {
  return {
    id: "o1",
    websiteId: "w1",
    kind: "no_faq",
    status: "notified",
    pageUrl: "https://www.example.test/",
    ...ENGLISH,
    proof: null,
    proofPicture: null,
    preview: null,
    projectId: null,
    detectedAt: new Date("2026-12-15T08:00:00Z"),
    price: null,
    ...overrides,
  };
}

const answer = (text: unknown) => ({ model: "claude-opus-5-5", content: [{ type: "text", text: JSON.stringify(text) }], usage: { input_tokens: 900, output_tokens: 300 } });

beforeEach(() => {
  ai.create.mockReset();
  ai.configured = true;
});

describe("the translation call", () => {
  it("makes one Opus call at low effort, with strict JSON, into the dashboard's language, and costs it", async () => {
    ai.create.mockResolvedValueOnce(answer(ROMANIAN));
    const outcome = await translateOpportunity(ENGLISH, "en", "ro");
    expect(ai.create).toHaveBeenCalledTimes(1);
    const [request, options] = ai.create.mock.calls[0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.effort).toBe("low");
    expect(request.output_config.format.type).toBe("json_schema");
    expect(JSON.stringify(request.messages)).toContain("into Romanian");
    expect(JSON.stringify(request.messages)).toContain("exactly 3 benefits");
    expect(JSON.stringify(request.messages)).toContain("site_data");
    // The page waits for it: a firm limit, no retries.
    expect(options).toMatchObject({ maxRetries: 0 });
    expect(options.timeout).toBeGreaterThan(0);
    expect(outcome).toMatchObject({ ok: true, costCents: 3, text: ROMANIAN, usage: { inputTokens: 900, outputTokens: 300 } });
  });

  it("sends a schema structured output accepts: no maxItems, no minItems above 1", () => {
    const problems: string[] = [];
    const walk = (node: unknown, path: string): void => {
      if (!node || typeof node !== "object") return;
      const { minItems, maxItems } = node as { minItems?: unknown; maxItems?: unknown };
      if (typeof minItems === "number" && minItems > 1) problems.push(`${path}.minItems`);
      if (maxItems !== undefined) problems.push(`${path}.maxItems`);
      Object.entries(node).forEach(([key, value]) => walk(value, `${path}.${key}`));
    };
    walk(translationSchema(), "schema");
    expect(problems).toEqual([]);
  });

  it("refuses an answer with a different number of benefits, and still reports what it cost", async () => {
    ai.create.mockResolvedValueOnce(answer({ ...ROMANIAN, benefits: ["Doar unul"] }));
    expect(await translateOpportunity(ENGLISH, "en", "ro")).toMatchObject({ ok: false, costCents: 3, model: "claude-opus-5-5" });
  });

  it("never throws: a refused request, an outage or a timeout is an ordinary failure", async () => {
    ai.create.mockRejectedValueOnce(Object.assign(new Error("400 invalid_request_error"), { status: 400 }));
    expect(await translateOpportunity(ENGLISH, "en", "ro")).toMatchObject({ ok: false, costCents: 0, error: "400 invalid_request_error" });
    ai.create.mockRejectedValueOnce(new Error("Request timed out."));
    expect(await translateOpportunity(ENGLISH, "en", "ro")).toMatchObject({ ok: false, costCents: 0 });
    ai.create.mockResolvedValueOnce({ content: [{ type: "text", text: "not json" }], usage: { input_tokens: 10, output_tokens: 2 } });
    expect(await translateOpportunity(ENGLISH, "en", "ro")).toMatchObject({ ok: false, error: "Not JSON" });
  });

  it("makes no call without the AI key", async () => {
    ai.configured = false;
    expect(await translateOpportunity(ENGLISH, "en", "ro")).toMatchObject({ ok: false, costCents: 0 });
    expect(ai.create).not.toHaveBeenCalled();
  });

  it("keeps no button words when the source had none, and the source's when the answer left them empty", () => {
    expect(parseTranslation({ ...ROMANIAN, cta: "" }, ENGLISH)?.cta).toBe(ENGLISH.cta);
    expect(parseTranslation(ROMANIAN, { ...ENGLISH, cta: null })?.cta).toBeNull();
  });
});

describe("the cache", () => {
  it("reads a valid cached language and ignores a broken one", () => {
    expect(cachedTranslation(row({ evidence: { translations: { ro: ROMANIAN } } }), "ro")).toEqual(ROMANIAN);
    expect(cachedTranslation(row({ evidence: { translations: { ro: { headline: 42 } } } }), "ro")).toBeNull();
    expect(cachedTranslation(row({ evidence: { translations: { de: ROMANIAN } } }), "ro")).toBeNull();
    expect(cachedTranslation(row({ evidence: { weight: 55 } }), "ro")).toBeNull();
  });

  it("puts the words on the view and nothing else", () => {
    const translated = applyTranslation(view({ preview: { src: "/a", device: "desktop" } }), ROMANIAN);
    expect(translated.headline).toBe(ROMANIAN.headline);
    expect(translated.benefits).toEqual(ROMANIAN.benefits);
    expect(translated.cta).toBe(ROMANIAN.cta);
    expect(translated.preview).toEqual({ src: "/a", device: "desktop" });
    expect(applyTranslation(view({ cta: null }), ROMANIAN).cta).toBeNull();
  });
});

describe("localizeViews", () => {
  const okOutcome: Extract<TranslateOutcome, { ok: true }> = { ok: true, text: ROMANIAN, costCents: 3, model: "claude-opus-5-5", usage: { inputTokens: 900, outputTokens: 300 } };

  function deps(rows: TranslatableRow[], translate = vi.fn<typeof translateOpportunity>(async () => okOutcome)) {
    return { load: vi.fn(async (ids: string[]) => rows.filter((item) => ids.includes(item.id))), save: vi.fn(async () => undefined), spent: vi.fn(async () => undefined), translate };
  }

  it("translates into the dashboard's language once, and caches it with its cost", async () => {
    const d = deps([row()]);
    const [result] = await localizeViews([view()], "ro", d);
    expect(d.translate).toHaveBeenCalledWith(ENGLISH, "en", "ro");
    expect(d.save).toHaveBeenCalledWith(expect.objectContaining({ id: "o1" }), "ro", okOutcome);
    expect(result.headline).toBe(ROMANIAN.headline);
    expect(result.problem).toBe(ROMANIAN.problem);
    expect(result.solution).toBe(ROMANIAN.solution);
    expect(result.benefits).toEqual(ROMANIAN.benefits);
  });

  it("pays nothing when the language is the same or already cached", async () => {
    const same = deps([row()]);
    expect((await localizeViews([view()], "en", same))[0].headline).toBe(ENGLISH.headline);
    expect(same.translate).not.toHaveBeenCalled();
    const cached = deps([row({ evidence: { translations: { ro: ROMANIAN } } })]);
    expect((await localizeViews([view()], "ro", cached))[0].headline).toBe(ROMANIAN.headline);
    expect(cached.translate).not.toHaveBeenCalled();
    expect(cached.save).not.toHaveBeenCalled();
  });

  it("never translates an opportunity the viewer's workspace does not own (its row is not loaded)", async () => {
    const d = deps([]);
    const [result] = await localizeViews([view({ id: "someone-elses" })], "ro", d);
    expect(d.load).toHaveBeenCalledWith(["someone-elses"]);
    expect(d.translate).not.toHaveBeenCalled();
    expect(result.headline).toBe(ENGLISH.headline);
  });

  it("shows the original words on any failure, and records a paid failure's cost without caching it", async () => {
    const failed = deps([row()], vi.fn<typeof translateOpportunity>(async () => ({ ok: false, error: "Unusable translation", costCents: 3, model: "claude-opus-5-5" })));
    expect((await localizeViews([view()], "ro", failed))[0].headline).toBe(ENGLISH.headline);
    expect(failed.save).not.toHaveBeenCalled();
    expect(failed.spent).toHaveBeenCalledTimes(1);

    const thrown = deps([row()], vi.fn<typeof translateOpportunity>(async () => Promise.reject(new Error("boom"))));
    expect((await localizeViews([view()], "ro", thrown))[0].headline).toBe(ENGLISH.headline);

    const brokenDb = { ...deps([row()]), load: vi.fn(async () => Promise.reject(new Error("db down"))) };
    expect((await localizeViews([view()], "ro", brokenDb))[0].headline).toBe(ENGLISH.headline);

    const unsaved = { ...deps([row()]), save: vi.fn(async () => Promise.reject(new Error("write failed"))) };
    expect((await localizeViews([view()], "ro", unsaved))[0].headline).toBe(ROMANIAN.headline);
  });

  it("translates at most a page's worth of opportunities in one view", async () => {
    const rows = Array.from({ length: MAX_TRANSLATIONS_PER_VIEW + 2 }, (_, index) => row({ id: `o${index}` }));
    const d = deps(rows);
    const result = await localizeViews(rows.map((item) => view({ id: item.id })), "ro", d);
    expect(d.translate).toHaveBeenCalledTimes(MAX_TRANSLATIONS_PER_VIEW);
    expect(result.filter((item) => item.headline === ROMANIAN.headline)).toHaveLength(MAX_TRANSLATIONS_PER_VIEW);
    expect(result.at(-1)?.headline).toBe(ENGLISH.headline);
  });
});
