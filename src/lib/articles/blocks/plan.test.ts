import * as cheerio from "cheerio";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { numbersIn } from "./graphic";
import { assembleVisualBlocks, contactFromFacts, planArticleBlocks } from "./index";
import type { BlocksContext } from "./context";
import { makeArticleGraphic } from "./make-graphic";
import { parseBlocksPlan, planVisualBlocks, type BlocksPlanInput, type PlanFact } from "./plan";

afterEach(() => vi.resetAllMocks());

// A made-up wedding film studio.
const facts: PlanFact[] = [
  { kind: "price", text: "Full-day wedding films cost €1,900." },
  { kind: "price", text: "Half-day coverage costs €1,200." },
  { kind: "price", text: "A drone add-on is €250." },
  { kind: "location", text: "Our studio is at Rua das Flores 12, 1200-195 Lisboa." },
  { kind: "contact", text: "Write to hello@brightframe.example or call +351 21 000 0000." },
  { kind: "years_in_business", text: "Filming weddings since 2012." },
];
const html = "<p>Intro</p><h2>Planning</h2><p>A</p><h2>Prices</h2><p>B</p><h2>Getting there</h2><p>C</p><h2>Frequently asked questions</h2><h3>Q?</h3><p>A.</p>";
const input: BlocksPlanInput = {
  title: "How much does a wedding film cost in Lisbon?",
  language: "English",
  brandName: "Brightframe Studio",
  sections: ["Planning", "Prices", "Getting there", "Frequently asked questions"],
  faq: true,
  facts,
  area: "Lisbon",
  wants: { graphic: true, map: true, contact: true },
};
const answer = {
  graphic: {
    use: true,
    title: "Wedding film prices",
    kind: "bars",
    section: 1,
    items: [
      { label: "Full day", value: "€1,900", fact: 0 },
      { label: "Half day", value: "€1,200", fact: 1 },
      { label: "Drone add-on", value: "€250", fact: 2 },
    ],
  },
  address: { text: "Rua das Flores 12, 1200-195 Lisboa", fact: 3 },
  mapSection: 2,
  mapHeading: "Plan Your Lisbon Wedding Film",
  mapLine: "Visit Brightframe Studio to talk through your day.",
  contactHeading: "Discuss Your Wedding Film",
  contactLine: "Tell us about your date and venue.",
};
const reply = (value: unknown) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(value) }], usage: { input_tokens: 1, output_tokens: 1 } });

describe("the plan is checked against the facts", () => {
  it("keeps a grounded answer", () => {
    const plan = parseBlocksPlan(JSON.stringify(answer), input)!;
    expect(plan.graphic?.spec.items.map((item) => item.value)).toEqual(["€1,900", "€1,200", "€250"]);
    expect(plan.graphic?.h2).toBe(1);
    expect(plan.address).toBe("Rua das Flores 12, 1200-195 Lisboa");
    expect(plan.mapH2).toBe(2);
    expect(plan.contactHeading).toBe("Discuss Your Wedding Film");
  });

  it("drops an invented price, an invented address and card words with a number or a link", () => {
    const plan = parseBlocksPlan(
      JSON.stringify({
        ...answer,
        graphic: { ...answer.graphic, items: [...answer.graphic.items.slice(0, 2), { label: "Drone add-on", value: "€199", fact: 2 }] },
        address: { text: "Avenida da Liberdade 1, Lisboa", fact: 3 },
        mapHeading: "Book before 2027",
        contactLine: "See https://brightframe.example for more.",
      }),
      input,
    )!;
    expect(plan.graphic).toBeNull();
    expect(plan.address).toBeNull();
    expect(plan.mapHeading).toBeNull();
    expect(plan.contactLine).toBeNull();
    expect(plan.contactHeading).toBe("Discuss Your Wedding Film");
  });

  it("takes an address only from a location or contact fact, and no section that is the first or the FAQ", () => {
    const plan = parseBlocksPlan(JSON.stringify({ ...answer, address: { text: "Filming weddings", fact: 5 }, mapSection: 3, graphic: { ...answer.graphic, section: 0 } }), input)!;
    expect(plan.address).toBeNull();
    expect(plan.mapH2).toBeNull();
    expect(plan.graphic).toBeNull();
  });

  it("returns nothing for blocks that are not wanted, and null for an unreadable answer", () => {
    const plan = parseBlocksPlan(JSON.stringify(answer), { ...input, wants: { graphic: false, map: false, contact: true } })!;
    expect([plan.graphic, plan.address, plan.mapHeading]).toEqual([null, null, null]);
    expect(parseBlocksPlan("not json", input)).toBeNull();
  });

  it("asks one small request with the numbered facts and only the needed parts", async () => {
    mocks.create.mockResolvedValueOnce(reply(answer));
    await planVisualBlocks({ ...input, wants: { graphic: true, map: false, contact: false } });
    const [request] = mocks.create.mock.calls[0] as [{ model: string; messages: { content: string }[]; system: string }];
    // A short step (once Haiku): Opus 5.5 at the lowest effort.
    expect(request.model).toBe("claude-opus-5-5");
    expect((request as unknown as { output_config: { effort: string } }).output_config.effort).toBe("low");
    expect(request.messages[0].content).toContain("0. [price] Full-day wedding films cost €1,900.");
    expect(request.messages[0].content).toContain("Needed: graphic.");
    expect(request.system).toContain("WORD FOR");
  });
});

describe("contact details come only from the facts", () => {
  it("reads the email anywhere and the phone only from contact facts", () => {
    expect(contactFromFacts(facts)).toEqual({ email: "hello@brightframe.example", phone: "+351 21 000 0000" });
    expect(contactFromFacts(facts.filter((fact) => fact.kind !== "contact"))).toEqual({ email: null, phone: null });
    // A price is never a phone number.
    expect(contactFromFacts([{ kind: "price", text: "Packages from 1 900 000 0" }]).phone).toBeNull();
  });
});

const context: BlocksContext = {
  settings: { graphic: true, map: true, contact: true },
  brandName: "Brightframe Studio",
  brandColor: "#c2a477",
  logoUrl: null,
  language: "English",
  facts,
  area: "Lisbon",
  country: "Portugal",
  googleAddress: null,
};
const article = { title: input.title, html, faq: true };

describe("each block only with its switch and its data", () => {
  it("plans all three, and the article gets them in order", async () => {
    const plan = vi.fn(async (i: BlocksPlanInput) => parseBlocksPlan(JSON.stringify(answer), i));
    const planned = (await planArticleBlocks(context, article, { plan }))!;
    const out = assembleVisualBlocks(html, planned, { url: "https://cdn.example/g.png", alt: "Wedding film prices", width: 1280, height: 720 }, { faq: true });
    const $ = cheerio.load(out, null, false);
    expect($("[data-repget-block]").toArray().map((el) => $(el).attr("data-repget-block"))).toEqual(["graphic", "map", "contact"]);
    expect(out.indexOf('data-repget-block="contact"')).toBeGreaterThan(out.indexOf("Frequently asked questions"));
    expect($('[data-repget-block="map"]').text()).toContain("Rua das Flores 12, 1200-195 Lisboa");
    // Every number in the blocks' text is in the facts, the title or the area.
    const known = new Set([...facts.map((f) => f.text), article.title].flatMap(numbersIn));
    expect($("[data-repget-block]").text().match(/\d(?:[\d.,]*\d)?/g)?.every((n) => known.has(n.replace(/\s/g, "")) || known.has(n))).toBe(true);
  });

  it.each([
    ["switches off", { ...context, settings: { graphic: false, map: false, contact: false } }],
    ["no facts and no Google listing", { ...context, facts: [] }],
  ])("adds nothing with %s, and asks no model", async (_case, ctx) => {
    const plan = vi.fn();
    expect(await planArticleBlocks(ctx, article, { plan })).toBeNull();
    expect(plan).not.toHaveBeenCalled();
    expect(assembleVisualBlocks(html, null, null, { faq: true })).toBe(html);
  });

  it("gives no graphic when no facts fit, and no map card without an address", async () => {
    const plan = vi.fn(async (i: BlocksPlanInput) => parseBlocksPlan(JSON.stringify({ ...answer, graphic: { ...answer.graphic, use: false }, address: { text: "", fact: -1 } }), i));
    const noAddress = { ...context, facts: facts.filter((f) => f.kind !== "location") };
    const planned = (await planArticleBlocks(noAddress, article, { plan }))!;
    expect(planned.graphic).toBeNull();
    expect(planned.map).toBeNull();
    expect(planned.contact?.email).toBe("hello@brightframe.example");
  });

  it("uses Google's listing address when the site gives none, and plain wording without the model", async () => {
    const planned = (await planArticleBlocks(
      { ...context, settings: { graphic: false, map: true, contact: true }, facts: [facts[4]], googleAddress: "Rua Augusta 5, Lisboa" },
      article,
      { plan: vi.fn(async () => null) },
    ))!;
    expect(planned.map?.address).toBe("Rua Augusta 5, Lisboa");
    const out = assembleVisualBlocks(html, planned, null, { faq: true });
    expect(out).toContain("Visit Brightframe Studio");
    expect(out).toContain("Get in touch with Brightframe Studio");
  });

  it("gives no contact card without an email or phone, even when switched on", async () => {
    const planned = await planArticleBlocks(
      { ...context, settings: { graphic: false, map: false, contact: true }, facts: facts.filter((f) => f.kind !== "contact") },
      article,
      { plan: vi.fn() },
    );
    expect(planned).toBeNull();
  });
});

describe("a guarded article", () => {
  const offer = (name: string, quote: string, price: string | null) =>
    ({ id: "O1", name, quote, price, url: "https://shop.example/platter", pageTitle: null, origin: "page" as const, observedAt: "2026-12-16T00:00:00Z" });
  const offers = [offer("Party platter", "Party platter for 6 people, from 180 lei", "from 180 lei"), offer("Family platter", "Family platter for 10 people, from 280 lei", "from 280 lei")];
  const seller = {
    ownNames: ["Platouri Demo"], ownHosts: ["shop.example"], industry: "Catering", services: ["Food platters"], country: "Romania", language: "English", area: null, places: [], servesWidely: false,
    competitors: [{ name: "Zentrova", host: "rival.example" }], allowedCompetitors: [],
  };
  const demo: BlocksContext = { ...context, brandName: "Platouri Demo", settings: { graphic: true, map: true, contact: false }, facts: [], googleAddress: "Strada Demo 5", googleName: "Platouri Demo" };
  const rows = [{ label: "Party platter, 6 people", value: "from 180 lei", fact: 0 }, { label: "Family platter, 10 people", value: "from 280 lei", fact: 1 }];
  const plan = (graphic: object) => vi.fn(async (i: BlocksPlanInput) => parseBlocksPlan(JSON.stringify({ ...answer, mapHeading: "", mapLine: "", address: { text: "", fact: -1 }, graphic: { ...answer.graphic, title: "Platter prices", items: rows, ...graphic } }), i));
  const run = (graphic: object, ctx = demo) => planArticleBlocks(ctx, article, { plan: plan(graphic), guarded: true, offers, seller });

  it("draws the business's own offers, each with its quantity, unit and qualifier", async () => {
    const planned = await run({});
    expect(planned?.graphic?.spec.items).toEqual(rows.map(({ label, value }) => ({ label, value })));
    expect(planned?.map).toMatchObject({ address: "Strada Demo 5", line: "The address is below." });
  });

  it.each([
    ["a price that is not the business's own", { items: [{ ...rows[0], value: "149 lei" }, rows[1]] }],
    ["a price without its 'from'", { items: [{ ...rows[0], value: "180 lei" }, rows[1]] }],
    ["a number without its currency", { items: [{ ...rows[0], value: "180" }, rows[1]] }],
    ["a price without its quantity", { items: [{ ...rows[0], label: "Party platter" }, rows[1]] }],
    ["a label about something else", { items: [{ ...rows[0], label: "Sushi boxes, 6 people" }, rows[1]] }],
    ["another seller in the title", { title: "Zentrova platter prices" }],
    ["a promise in the title", { title: "Platters with free delivery" }],
  ])("draws nothing with %s", async (_case, graphic) => {
    expect((await run(graphic))?.graphic ?? null).toBeNull();
  });

  it("uses no address from a listing under another name", async () => {
    expect((await run({}, { ...demo, googleName: "Zentrova" }))?.map).toBeNull();
  });
});

describe("making the graphic", () => {
  it("draws it with the cover and logo it could read, and stores one PNG", async () => {
    const spec = parseBlocksPlan(JSON.stringify(answer), input)!.graphic!.spec;
    const cover = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#335577" } }).jpeg().toBuffer();
    const stored: { data: Buffer; type: string; name: string }[] = [];
    const figure = await makeArticleGraphic(
      { spec, brandColor: "#c2a477", coverUrl: "https://cdn.example/cover.jpg", logoUrl: "https://cdn.example/logo.png" },
      {
        // The logo is unreadable: the graphic is made without it.
        fetchImage: async (url) => (url.endsWith("cover.jpg") ? cover : Buffer.from("not an image")),
        store: async (data, type, name) => {
          stored.push({ data, type, name });
          return "https://cdn.example/stored/graphic.png";
        },
      },
    );
    expect(figure).toEqual({ url: "https://cdn.example/stored/graphic.png", alt: "Wedding film prices. Full day: €1,900; Half day: €1,200; Drone add-on: €250", width: 1280, height: 720 });
    expect(stored).toHaveLength(1);
    expect(stored[0].type).toBe("image/png");
    expect((await sharp(stored[0].data).metadata()).width).toBe(1280);
  });
});
