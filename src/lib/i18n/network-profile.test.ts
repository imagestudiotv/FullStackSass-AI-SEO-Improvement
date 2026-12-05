import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { MESSAGE_MODAL_COPY } from "@/lib/i18n/network-message";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

/** The Network profile's words in all six languages: every English string, non-empty, with the English {placeholders}. */

function strings(value: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") out.set(path, value);
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) for (const [p, s] of strings(child, path ? `${path}.${key}` : key)) out.set(p, s);
  }
  return out;
}
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe.each([
  ["profile", PROFILE_COPY],
  ["message modal", MESSAGE_MODAL_COPY],
] as const)("the Network %s copy", (_name, copy) => {
  const english = strings(copy.en);
  it.each(LOCALES)("%s has every string, with the English placeholders", (locale) => {
    const theirs = strings(copy[locale]);
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [path, text] of english) {
      expect(theirs.get(path)?.trim(), `${locale} ${path}`).toBeTruthy();
      expect(placeholders(theirs.get(path)!), `${locale} ${path}`).toEqual(placeholders(text));
    }
  });
});
