import { describe, expect, it } from "vitest";

import { recommendedLabel, sourcesLabel, tldrLabel } from "@/lib/articles/article-blocks";
import { blockWords } from "@/lib/articles/blocks/look";
import { contentsLabel } from "@/lib/articles/toc";

describe("Romanian customer articles", () => {
  it.each(["Romanian", "ro", "ro-RO", "română"])("label their blocks in Romanian (%s)", (language) => {
    expect(tldrLabel(language)).toBe("Pe scurt");
    expect(sourcesLabel(language)).toBe("Surse");
    expect(recommendedLabel(language)).toBe("Articole recomandate");
    expect(blockWords(language).getDirections).toBe("Cum ajungeți");
  });

  it("number their contents in Romanian", () => {
    expect(contentsLabel("Romanian")).toBe("Cuprins");
    expect(contentsLabel("ro")).toBe("Cuprins");
  });

  it("leave other languages as they were", () => {
    expect(tldrLabel("Italian")).toBe("In breve");
    expect(blockWords("German").getDirections).toBe("Route planen");
    expect(blockWords("Klingon").getDirections).toBe("Get directions");
  });
});
