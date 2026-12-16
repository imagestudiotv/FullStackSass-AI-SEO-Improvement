import { describe, expect, it } from "vitest";

import { passportSvg, type PassportFacts } from "./passport";

const facts: PassportFacts = {
  name: "Brightframe Studio",
  category: "Photography",
  handle: "brightframe",
  host: "brightframe.example",
  logo: null,
  words: { label: "RepGet Business Passport", identity: "Public business identity", foot: "Shareable business profile" },
};

describe("the business passport", () => {
  it("carries the business's own facts, with its initials when the logo cannot be read", () => {
    const svg = passportSvg(facts);
    for (const text of ["REPGET BUSINESS PASSPORT", "Brightframe Studio", "Photography", "@brightframe", "brightframe.example", "repget.com/@brightframe", ">BS<"]) expect(svg).toContain(text);
    expect(svg).not.toContain("<image");
    expect(passportSvg({ ...facts, logo: "data:image/png;base64,AAAA" })).toContain('<image href="data:image/png;base64,AAAA"');
    expect(passportSvg({ ...facts, logo: "https://shop.example/logo.png" })).not.toContain("<image");
  });

  it("escapes what a member wrote and leaves a missing website out", () => {
    const svg = passportSvg({ ...facts, name: '<script>"A" & B</script>\u0007', host: null });
    expect(svg).not.toContain("<script>");
    expect(svg).not.toContain("\u0007");
    expect(svg).toContain("&lt;script&gt;&quot;A&quot; &amp; B&lt;/script&gt;");
    expect(svg).not.toContain("brightframe.example");
  });

  it("makes a long name fit the card", () => {
    const size = (svg: string) => Number(/font-size="(\d+)" font-weight="bold">W/.exec(svg)?.[1]);
    expect(size(passportSvg({ ...facts, name: "W".repeat(10) }))).toBe(37);
    expect(size(passportSvg({ ...facts, name: "W".repeat(60) }))).toBeLessThan(37);
    expect(passportSvg({ ...facts, name: "W".repeat(200) })).toContain("W…<");
  });
});
