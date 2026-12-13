import * as cheerio from "cheerio";

/**
 * A post's body as blocks: block 0 is the opening (everything before the
 * first <h2>), then one block per <h2> section, from its heading up to the
 * next one. The quality check names the blocks a problem is in, and the
 * targeted rewrite sends only those and puts them back in place
 * (lib/blog/writer-v2/write.ts fixDraftV2), so what passed stays exactly as
 * it was. Pure.
 */

export type BodyBlock = { index: number; heading: string | null; html: string };

/** The body cut into blocks, in order. Joining their html gives the body back. */
export function splitBlocks(html: string): BodyBlock[] {
  const $ = cheerio.load(html, null, false);
  const blocks: BodyBlock[] = [{ index: 0, heading: null, html: "" }];
  for (const node of $.root().contents().toArray()) {
    const outer = $.html(node);
    if (node.type === "tag" && node.name === "h2") {
      blocks.push({ index: blocks.length, heading: $(node).text().replace(/\s+/g, " ").trim(), html: outer });
    } else {
      blocks[blocks.length - 1].html += outer;
    }
  }
  return blocks;
}

export function joinBlocks(blocks: Pick<BodyBlock, "html">[]): string {
  return blocks.map((block) => block.html).join("");
}

/**
 * The body with some blocks replaced. A replacement for a block that does not
 * exist is ignored; a section's replacement that lost its <h2> keeps the old
 * heading in front, so the article's structure never breaks.
 */
export function replaceBlocks(html: string, replacements: { index: number; html: string }[]): string {
  const blocks = splitBlocks(html);
  for (const replacement of replacements) {
    const block = blocks[replacement.index];
    if (!block) continue;
    let next = replacement.html.trim();
    if (block.heading !== null && !/^<h2[\s>]/i.test(next)) {
      const $old = cheerio.load(block.html, null, false);
      next = `${$old.html($old("h2").first())}${next}`;
    }
    // The opening never takes a section heading: one that came back with one is cut there.
    if (block.heading === null) next = splitBlocks(next)[0].html;
    block.html = next;
  }
  return joinBlocks(blocks);
}
