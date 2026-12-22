import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { flatFont } from "./image";

const tags = (font: Buffer) => Array.from({ length: font.readUInt16BE(4) }, (_, i) => font.toString("latin1", 12 + i * 16, 16 + i * 16));

describe("the banner's font", () => {
  it("switches off kerning and ligatures, so a word is drawn as wide as it was measured", () => {
    const geist = readFileSync(join(process.cwd(), "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"));
    const flat = flatFont(geist);
    expect(tags(geist)).toContain("GPOS");
    expect(tags(flat)).not.toContain("GPOS");
    expect(tags(flat)).not.toContain("GSUB");
    expect(tags(flat)).not.toContain("kern");
    expect(tags(flat)).toContain("glyf");
    expect(flat.length).toBe(geist.length);
    expect(tags(geist)).toContain("GPOS"); // the original is left as it was
  });
});
