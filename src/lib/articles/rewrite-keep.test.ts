import { describe, expect, it } from "vitest";

import type { ReviewFields } from "./review";
import { keepFromCurrent, personEdits, picturesToMake, rewriteInstruction, rewriteModeOf, rewriteText, type RewriteContext, type RewriteMode } from "./rewrite-keep";

const PICTURE = '<img src="https://cdn.example/plate.jpg" alt="Plate" width="800" height="600" loading="lazy" decoding="async">';
const BLOCK = '<div data-repget-block="html" style="padding:12px"><p>Ask for our tasting box</p><a href="https://shop.example/box">See it</a></div>';
const GENERATED = "<p>An intro to platters.</p><h2>Sizes</h2><p>A small platter feeds four people.</p><p>A large one feeds ten people.</p><h2>How to order</h2><p>Ask the shop what it needs to know.</p>";
const PERSON = "We only use trays that can be returned, so nothing is thrown away.";
const CURRENT = `<p>An intro to platters.</p><h2>Sizes</h2><p>A small platter feeds four people.</p>${PICTURE}<p>${PERSON}</p><h2>How to order</h2><p>Ask the shop what it needs to know, or read <a href="https://partner.example/guide">this guide</a>.</p>${BLOCK}`;

const fields = (over: Partial<ReviewFields> = {}): ReviewFields => ({
  title: "Platters", slug: "my-platters", metaDescription: "Old description", bodyHtml: CURRENT, imageUrl: null, imageAlt: null, ...over,
});
const context = (over: Partial<RewriteContext> = {}, mode: RewriteMode = "rewrite"): RewriteContext => ({
  mode, current: fields(), ...rewriteText(CURRENT), live: { url: "https://shop.example/my-platters", everLive: true },
  edits: personEdits({ bodyHtml: GENERATED, metaDescription: "Old description" }, fields()), performance: null, ...over,
});
const next = (html: string) => ({ html, slug: "platters", metaDescription: "New description" });

describe("rewriteModeOf", () => {
  it.each([
    [{ operation: "refresh" }, "refresh"],
    [{ operation: "rewrite", previousStatus: "failed" }, "rewrite"],
    [{ previousStatus: "failed" }, "refresh"],
    [{ previousStatus: "published" }, "rewrite"],
    [{}, "rewrite"],
  ])("%o is a %s", (data, mode) => expect(rewriteModeOf(data)).toBe(mode));
});

describe("personEdits", () => {
  it("finds what a person added, took out and linked, and nothing the job builds itself", () => {
    const edits = personEdits({ bodyHtml: GENERATED, metaDescription: "Old description" }, fields({ metaDescription: "Mine" }));
    expect(edits.added).toEqual([PERSON, "Ask the shop what it needs to know, or read this guide."]);
    expect(edits.removed).toEqual(["A large one feeds ten people.", "Ask the shop what it needs to know."]);
    expect(edits.links).toEqual([{ url: "https://partner.example/guide", anchor: "this guide" }]);
    expect(edits).toMatchObject({ known: true, metaEdited: true });
  });

  it("claims nothing without the generated text on record", () => {
    expect(personEdits(null, fields())).toMatchObject({ known: false, added: [], metaEdited: null });
  });
});

describe("rewriteInstruction", () => {
  it("gives the writer the person's words and Google's figures only when there are any", () => {
    const performance = { days: 28, periodEnd: "2026-12-10", clicksBefore: 40, clicksAfter: 12, impressionsBefore: 900, impressionsAfter: 700, positionBefore: 6, positionAfter: 11 };
    const told = rewriteInstruction(context({ performance }, "refresh"), "body");
    expect(told).toContain(PERSON);
    expect(told).toContain('"clicksAfter":12');
    expect(told).not.toContain("cdn.example");
    expect(rewriteInstruction(context(), "body")).not.toContain("search_performance");
  });
});

describe("keepFromCurrent", () => {
  it("puts the picture and the HTML block back in their sections, and keeps the live address", () => {
    const result = keepFromCurrent({
      context: context(), carriedUrls: ["https://partner.example/guide"],
      next: next(`<p>New intro.</p><h2>Sizes</h2><p>Four or ten people.</p><p>${PERSON}</p><h2>How to order</h2><p>Ask the shop what it needs to know, or read <a href="https://partner.example/guide/">this guide</a>.</p>`),
    });
    expect(result.findings).toEqual([]);
    expect(result.kept).toEqual({ pictures: 1, htmlBlocks: 1 });
    expect(result.slug).toBe("my-platters");
    expect(result.metaDescription).toBe("New description");
    expect(result.links).toEqual(["https://shop.example/box"]);
    const [sizes, order] = [result.html.indexOf("<h2>Sizes"), result.html.indexOf("<h2>How to order")];
    expect(result.html.indexOf("plate.jpg")).toBeGreaterThan(sizes);
    expect(result.html.indexOf("plate.jpg")).toBeLessThan(order);
    expect(result.html.indexOf("tasting box")).toBeGreaterThan(order);
    // A second run adds nothing twice.
    expect(keepFromCurrent({ context: context(), carriedUrls: [], next: next(result.html) }).html).toBe(result.html);
  });

  it("reports the person's words, a link and a moved block that the new text lost", () => {
    const result = keepFromCurrent({ context: context(), carriedUrls: ["https://partner.example/guide"], next: next("<p>Intro.</p><h2>Prices</h2><p>It depends on the size.</p>") });
    expect(result.kept).toEqual({ pictures: 1, htmlBlocks: 1 });
    expect(result.findings.map((finding) => finding.code)).toEqual(["html_block_moved", "carried_link_missing", "person_edit_missing", "person_edit_missing"]);
  });

  it.each([
    ["a live page whose slug was left to the website", { current: fields({ slug: null }) }, null],
    ["an article that was never live and has no slug", { current: fields({ slug: null }), live: { url: null, everLive: false } }, "platters"],
  ])("%s", (_name, over, slug) => {
    expect(keepFromCurrent({ context: context(over), carriedUrls: [], next: next("<p>Intro.</p>") }).slug).toBe(slug);
  });

  it("keeps a description a person wrote", () => {
    const current = fields({ metaDescription: "Mine" });
    const edits = personEdits({ bodyHtml: GENERATED, metaDescription: "Old description" }, current);
    expect(keepFromCurrent({ context: context({ current, edits }), carriedUrls: [], next: next("<p>Intro.</p>") }).metaDescription).toBe("Mine");
  });
});

it("makes only the pictures the article does not have yet", () => {
  expect(picturesToMake(context(), 3)).toBe(2);
  expect(picturesToMake(null, 3)).toBe(3);
});
