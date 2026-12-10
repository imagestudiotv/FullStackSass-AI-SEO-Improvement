import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";

import { copilotFounderReviewsCopy } from "./copilot-founder-reviews";

/**
 * "Show more reviews" and "All customer feedback" side by side on a 390px
 * phone in every language (client check, 2026-12-10: Spanish, Italian,
 * Romanian and German wrapped to two lines). The English pair fits with
 * room to spare (measured in headless Chrome at 390px: 330px of 354px), so
 * no language's pair may be longer than the English, in either state of the
 * first button.
 */

const en = copilotFounderReviewsCopy("en").reviews;
const longest = (t: typeof en) => Math.max(t.showMore.length, t.showLess.length) + t.allFeedback.length;

describe("the review buttons' labels", () => {
  it.each(LOCALES)("%s: no longer than the English", (locale) => {
    const t = copilotFounderReviewsCopy(locale).reviews;
    expect(longest(t), `${t.showMore} / ${t.showLess} + ${t.allFeedback}`).toBeLessThanOrEqual(longest(en));
    for (const label of [t.showMore, t.showLess, t.allFeedback]) expect(label.trim()).not.toBe("");
    expect(t.showMore).not.toBe(t.showLess);
  });

  it("the buttons are set tighter on a phone, and may still wrap rather than overflow", () => {
    const css = readFileSync(join(__dirname, "../../../app/(marketing)/_home/sections/reviews.module.css"), "utf8");
    const phone = css.slice(css.lastIndexOf("@media (max-width: 640px)"));
    expect(phone).toMatch(/\.rt-actions \{\s*gap: 8px;\s*\}/);
    expect(phone).toMatch(/\.rt-showmore,\s*\.rt-all-reviews \{\s*padding: 10px 13px;\s*gap: 6px;\s*\}/);
    expect(css).not.toMatch(/\.rt-actions \{[^}]*flex-wrap: nowrap/);
  });
});
