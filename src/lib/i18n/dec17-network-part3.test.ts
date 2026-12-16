import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { DEC17_FEED_COPY } from "./dec17-network-feed";
import { DEC17_OPPORTUNITIES_COPY } from "./dec17-network-opportunities";
import { pluralForm } from "./format";

/** The post window's, the feed's and Business Opportunities' words are complete in the 6 languages, with the same placeholders, and really translated. */

const FILES = { feed: DEC17_FEED_COPY, opportunities: DEC17_OPPORTUNITIES_COPY } as Record<string, Record<string, unknown>>;

function strings(value: unknown, at = ""): [string, string][] {
  if (typeof value === "string") return [[at, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, child]) => strings(child, `${at}.${key}`));
  return [];
}
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

describe.each(Object.entries(FILES))("the words of part 3 (%s)", (_name, copy) => {
  const english = strings(copy.en);
  it.each(LOCALES.filter((locale) => locale !== "en"))("are complete in %s", (locale) => {
    const theirs = new Map(strings(copy[locale]));
    expect([...theirs.keys()]).toEqual(english.map(([key]) => key));
    for (const [key, text] of english) {
      const other = theirs.get(key) ?? "";
      expect(other.trim(), key).not.toBe("");
      expect(placeholders(other), key).toEqual(placeholders(text));
      if (text.includes("|")) expect(other.split("|"), key).toHaveLength(locale === "ro" ? 3 : 2);
      if (text.split(" ").length > 4) expect(other, key).not.toBe(text);
    }
  });
  it("uses no long dash", () => {
    for (const locale of LOCALES) for (const [key, text] of strings(copy[locale])) expect(text, `${locale}${key}`).not.toMatch(/\u2014/);
  });
});

describe("the words about opportunities", () => {
  it("count in Romanian's three forms", () => {
    const count = DEC17_OPPORTUNITIES_COPY.ro.page.count;
    expect(new Set([1, 5, 25].map((n) => pluralForm(count, n))).size).toBe(3);
  });

  it("say that links are not sold and rankings not promised", () => {
    expect(DEC17_FEED_COPY.en.fields.linkNote).toContain("Selling links and promising rankings are not allowed");
    for (const locale of LOCALES) expect(DEC17_FEED_COPY[locale].fields.linkNote).toContain("nofollow");
  });

  it("say that a growth story's numbers are the member's own", () => {
    expect(DEC17_FEED_COPY.en.cards.reported).toBe("{source} · Reported by the member");
  });
});
