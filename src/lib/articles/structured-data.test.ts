import { beforeAll, describe, expect, it, vi } from "vitest";

import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { createTestDb, type TestDb } from "@/test/db";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { reviewHash, type ReviewFields } from "./review";
import { articleStructuredData, schemaJson, visibleFaq } from "./structured-data";
import { ARTICLE_SCHEMA_KEY, articleSchemaOn } from "./structured-data-switch";

const QUESTIONS = "<h3>How long do they last?</h3><p>About ten years.</p><p>Longer indoors.</p><h3>Can they stay outside?</h3><ul><li>In summer</li><li>Under cover</li></ul>";
const FAQ = `<h2 id="faq">Frequently asked questions</h2>${QUESTIONS}`;
const revision = (over: Partial<ReviewFields> = {}): ReviewFields => ({
  title: "Choosing garden chairs",
  slug: "garden-chairs",
  metaDescription: "What to look for.",
  bodyHtml: `<h2>Wood or metal?</h2><h3>Which is lighter?</h3><p>Metal, from 40 EUR.</p>${FAQ}`,
  imageUrl: "https://shop.example/chairs.jpg",
  imageAlt: "Chairs",
  ...over,
});
const build = (fields: ReviewFields, language: string | null = "English") => articleStructuredData({ revision: fields, approvedHash: reviewHash(fields), language });

describe("articleStructuredData", () => {
  it("says what the approved article shows, and nothing it does not", () => {
    expect(build(revision())).toEqual({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Article", headline: "Choosing garden chairs", description: "What to look for.", image: "https://shop.example/chairs.jpg", inLanguage: "en" },
        {
          "@type": "FAQPage",
          inLanguage: "en",
          mainEntity: [
            { "@type": "Question", name: "How long do they last?", acceptedAnswer: { "@type": "Answer", text: "About ten years.\nLonger indoors." } },
            { "@type": "Question", name: "Can they stay outside?", acceptedAnswer: { "@type": "Answer", text: "In summer\nUnder cover" } },
          ],
        },
      ],
    });
  });

  it("leaves out what is missing or not known", () => {
    const bare = revision({ metaDescription: null, imageUrl: "data:image/png;base64,AA", bodyHtml: "<p>Text.</p>" });
    expect(build(bare, "Klingon")?.["@graph"]).toEqual([{ "@type": "Article", headline: "Choosing garden chairs" }]);
    expect(build(bare, "it-IT")?.["@graph"][0]).toMatchObject({ inLanguage: "it" });
  });

  it("is nothing for a text other than the approved one, or without a text", () => {
    expect(articleStructuredData({ revision: revision({ title: "Edited since" }), approvedHash: reviewHash(revision()) })).toBeNull();
    expect(build(revision({ bodyHtml: null }))).toBeNull();
  });

  it("cannot end the script it is printed in, and reads back the same", () => {
    const data = build(revision({ title: "</script><script>alert(1)</script> & <!-- \u2028" }))!;
    const json = schemaJson(data);
    expect(json).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(json)).toEqual(data);
  });
});

describe("visibleFaq", () => {
  it.each([
    ["in the article's language", `<h2>Întrebări frecvente</h2>${QUESTIONS}`, 2],
    ["not questions of an ordinary section", `<h2>Before you buy</h2>${QUESTIONS}`, 0],
    ["not a heading that only mentions them", `<h2>Frequently asked questions we never answer</h2>${QUESTIONS}`, 0],
    ["ends at the next section", `${FAQ}<h2>Sources</h2><h3>Where from?</h3><p>Here.</p>`, 2],
    ["ends at the contact card", `${FAQ}<div data-repget-block="contact"><p>Call us</p></div><h3>Anything else?</h3><p>No.</p>`, 2],
    ["not a heading that asks nothing, or a question with no answer", `${FAQ}<h3>Delivery</h3><p>Free.</p><h3>And then?</h3>`, 2],
    ["not an answer that is more than text", `${FAQ}<h3>What sizes?</h3><p>These:</p><table><tr><td>L</td></tr></table>`, 2],
  ])("%s", (_name, html, count) => {
    expect(visibleFaq(html)).toHaveLength(count);
  });
});

describe("the switch", () => {
  let test: TestDb;
  beforeAll(async () => {
    test = await createTestDb();
    state.db = test.db;
  });

  it("is off until its row says on, and off when it cannot be read", async () => {
    expect(await articleSchemaOn()).toBe(false);
    await test.db.insert(platformControls).values([{ key: ARTICLE_SCHEMA_KEY, enabled: false }, { key: "article_guard:all", enabled: true }]);
    expect(await articleSchemaOn()).toBe(false);
    await test.db.update(platformControls).set({ enabled: true });
    expect(await articleSchemaOn()).toBe(true);
    const broken = { select: () => { throw new Error("down"); } } as unknown as Pick<Executor, "select">;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await articleSchemaOn(broken)).toBe(false);
    log.mockRestore();
  });
});
