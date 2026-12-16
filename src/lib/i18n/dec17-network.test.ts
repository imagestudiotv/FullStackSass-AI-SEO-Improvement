import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { DEC17_NETWORK_COPY } from "./dec17-network";
import { DISCOVERY_COPY } from "./dec17-network-discovery";
import { NETWORK_MEET_COPY } from "./dec17-network-meet";
import { NETWORK_PROFILE_DEC17_COPY } from "./dec17-network-profile";
import { NETWORK_SEARCH_COPY } from "./dec17-network-search";
import { RANKINGS_COPY } from "./dec17-network-rankings";
import { NETWORK_SCREEN_COPY } from "./dec17-network-screens";

/** The redesign's words are complete in the 6 languages, with the same placeholders, and really translated. */

const FILES = { shared: DEC17_NETWORK_COPY, screens: NETWORK_SCREEN_COPY, meet: NETWORK_MEET_COPY, profile: NETWORK_PROFILE_DEC17_COPY, rankings: RANKINGS_COPY, search: NETWORK_SEARCH_COPY, discovery: DISCOVERY_COPY } as Record<string, Record<string, unknown>>;

function strings(value: unknown, at = ""): [string, string][] {
  if (typeof value === "string") return [[at, value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, child]) => strings(child, `${at}.${key}`));
  return [];
}
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe.each(Object.entries(FILES))("the redesign's words (%s)", (_name, copy) => {
  const english = strings(copy.en);
  it.each(LOCALES.filter((locale) => locale !== "en"))("are complete in %s", (locale) => {
    const theirs = new Map(strings(copy[locale]));
    expect([...theirs.keys()]).toEqual(english.map(([key]) => key));
    for (const [key, text] of english) {
      const other = theirs.get(key) ?? "";
      expect(other.trim(), key).not.toBe("");
      expect(placeholders(other), key).toEqual(placeholders(text));
      // Sentences are translated, not copied.
      if (text.split(" ").length > 4) expect(other, key).not.toBe(text);
    }
  });
});
