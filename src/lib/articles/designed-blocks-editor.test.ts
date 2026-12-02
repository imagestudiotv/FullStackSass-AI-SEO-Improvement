import { getSchema, type Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { describe, expect, it } from "vitest";

import { HeadingIds } from "@/components/editor-heading-ids";
import { DesignedBlock, HtmlBlock } from "@/components/html-block-editor";
import { recommendedBlock, sourcesBlock, tldrLabel, BLOCK_IDS } from "@/lib/articles/article-blocks";
import { contactCardHtml, graphicFigureHtml, mapCardHtml } from "@/lib/articles/blocks/cards";
import { sanitizeHtml } from "@/lib/articles/sanitize";

/**
 * The article editor and RepGet's designed blocks (Previous ticket leftovers,
 * 2026-12-02): opening an article and saving it keeps every block as it was.
 *
 * Node has no DOM, so the editor itself is not mounted here. What decides a
 * round trip is checked instead: the editor's own schema (the same
 * extensions as components/rich-text-editor.tsx) gives each card's root to
 * an atom that stores its HTML whole - the highest-priority parse rule that
 * matches it - and the stored HTML, sent through the save path (the
 * sanitiser), comes back byte for byte. The blocks that are plain HTML (the
 * TL;DR, Sources, Recommended, a checklist table, "Our perspective") use only
 * tags the schema knows, with their heading ids kept by HeadingIds.
 */

const EXTENSIONS: Extensions = [
  StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
  Link.configure({ openOnClick: false }),
  Image.configure({ inline: false }),
  TableKit.configure({ table: { resizable: false } }),
  HeadingIds,
  HtmlBlock,
  DesignedBlock,
];
const schema = getSchema(EXTENSIONS);

type Rule = { owner: string; tag: string; priority: number };
const RULES: Rule[] = [
  ...Object.values(schema.nodes).flatMap((type) =>
    (type.spec.parseDOM ?? []).flatMap((rule) => ("tag" in rule && rule.tag ? [{ owner: type.name, tag: rule.tag, priority: rule.priority ?? 50 }] : [])),
  ),
  ...Object.values(schema.marks).flatMap((type) =>
    (type.spec.parseDOM ?? []).flatMap((rule) => ("tag" in rule && rule.tag ? [{ owner: type.name, tag: rule.tag, priority: rule.priority ?? 50 }] : [])),
  ),
];

/** Which node or mark the editor reads an element as: its highest-priority matching rule (ProseMirror's order). */
function readAs($: cheerio.CheerioAPI, element: Element): string | null {
  const matching = RULES.filter((rule) => $(element).is(rule.tag));
  matching.sort((a, b) => b.priority - a.priority);
  return matching[0]?.owner ?? null;
}

const brand = { name: "Brightframe Studio", color: "#c2a477" };
const map = mapCardHtml({ brand, language: "it", heading: null, line: null, address: "Rua Augusta 5, Lisboa" })!;
const contact = contactCardHtml({ brand, language: "it", heading: null, line: null, email: "hello@brightframe.test", phone: "+351 21 000 0000" })!;
const graphic = graphicFigureHtml({ url: "https://cdn.example/graphic.png", alt: "Rates", width: 1200, height: 900 })!;

const CARDS: [string, string, string][] = [
  ["map", map, '[data-repget-block="map"]'],
  ["contact", contact, '[data-repget-block="contact"]'],
  ["graphic", graphic, '[data-repget-block="graphic"]'],
];

/**
 * The editor's load -> save, for the atoms: each element the schema gives to
 * an atom with an `html` attribute is stored as its outer HTML (parseHTML:
 * element.outerHTML) and saved as exactly that (renderHTML: storedRoot).
 */
function atomsRoundTrip(html: string): { saved: string; atoms: string[] } {
  const $ = cheerio.load(html, null, false);
  const atoms: string[] = [];
  for (const element of $.root().children().toArray() as Element[]) {
    const owner = readAs($, element);
    if (owner === "designedBlock" || owner === "htmlBlock") {
      atoms.push(owner);
      const stored = $.html(element);
      $(element).replaceWith(stored);
    }
  }
  return { saved: sanitizeHtml($.html()), atoms };
}

describe("the article editor keeps RepGet's designed blocks", () => {
  it.each(CARDS)("reads the %s card as one designed block, not as text", (_kind, html, selector) => {
    const $ = cheerio.load(html, null, false);
    const root = $(selector).first()[0] as Element;
    expect(root).toBeDefined();
    expect(readAs($, root)).toBe("designedBlock");
  });

  it.each(CARDS)("saves the %s card byte for byte", (_kind, html) => {
    const article = `<h2 id="one">One</h2><p>Text</p>${html}<p>After</p>`;
    const { saved, atoms } = atomsRoundTrip(article);
    expect(atoms).toEqual(["designedBlock"]);
    expect(saved).toBe(sanitizeHtml(article));
    expect(saved).toContain(html.replace(/^<h2[^>]*>.*?<\/h2>/, ""));
  });

  it("keeps a customer's HTML block its own node, with its Edit code", () => {
    const block = '<div data-repget-block="html" style="padding:8px;overflow:hidden"><p>Offer</p></div>';
    const $ = cheerio.load(block, null, false);
    expect(readAs($, $("div")[0] as Element)).toBe("htmlBlock");
  });

  it("still sanitises a card on save: no scripts, handlers or unsafe styles", () => {
    const hostile =
      '<div data-repget-block="map" onclick="alert(1)" style="position:fixed;background-image:url(https://evil.test/x.png);background-color:#ffffff"><script>alert(1)</script><p style="color:#111111">Card</p><a href="javascript:alert(1)">x</a></div>';
    const { saved, atoms } = atomsRoundTrip(hostile);
    expect(atoms).toEqual(["designedBlock"]);
    expect(saved).not.toMatch(/onclick|script|position|url\(|javascript/i);
    expect(saved).toContain('style="background-color:#ffffff"');
    expect(saved).toContain('<p style="color:#111111">Card</p>');
  });

  it("keeps the plain blocks in tags the editor knows, with their ids", () => {
    const tldr = `<h2 id="${BLOCK_IDS.tldr}">${tldrLabel("it")}</h2><ul><li>Uno</li><li>Due</li></ul>`;
    const table = "<h3>Checklist</h3><table><thead><tr><th>Item</th><th>What to include</th></tr></thead><tbody><tr><td>Budget</td><td>Totals</td></tr></tbody></table>";
    const perspective = "<h2 id=\"our-perspective\">Our perspective</h2><p>We <strong>film</strong> every <em>wedding</em>.</p>";
    const sources = sourcesBlock([{ url: "https://navan.com/guide", title: "Guide", publisher: "Navan" }], "it")!.html;
    const recommended = recommendedBlock([{ url: "https://studio.test/a/", title: "A" }], "it")!.html;
    const article = [tldr, table, perspective, sources, recommended].join("");
    const $ = cheerio.load(article, null, false);
    // Wrappers the editor reads through without a node of their own.
    const transparent = new Set(["thead", "tbody"]);
    const unknown = ($("*").toArray() as Element[]).filter((element) => !transparent.has(element.name) && readAs($, element) === null).map((element) => element.name);
    expect(unknown).toEqual([]);
    expect(Object.keys(schema.nodes.heading.spec.attrs ?? {})).toContain("id");
    expect(schema.nodes.heading.spec.attrs?.id).toBeDefined();
    expect(sanitizeHtml(article)).toContain(`<h2 id="${BLOCK_IDS.sources}">`);
  });
});
