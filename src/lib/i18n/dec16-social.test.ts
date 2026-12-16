import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { SOCIAL_READY_COPY } from "@/lib/i18n/dec16-social";

/**
 * The words of the social posting work of 2026-12-16 (a Pin by hand, the
 * board, the networks slides go to, why slides came back) in all six languages: every string the
 * English has, non-empty, with the same {placeholders}, and really translated.
 */

function strings(value: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") out.set(path, value);
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) for (const [p, s] of strings(child, path ? `${path}.${key}` : key)) out.set(p, s);
  }
  return out;
}
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("the social posting copy", () => {
  const english = strings(SOCIAL_READY_COPY.en);

  it.each(LOCALES)("%s has every string, with the English placeholders", (locale) => {
    const theirs = strings(SOCIAL_READY_COPY[locale]);
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [path, text] of english) {
      expect(theirs.get(path)?.trim(), `${locale} ${path}`).toBeTruthy();
      expect(placeholders(theirs.get(path)!), `${locale} ${path}`).toEqual(placeholders(text));
    }
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("%s is translated, not the English", (locale) => {
    const theirs = strings(SOCIAL_READY_COPY[locale]);
    const same = [...english].filter(([path, text]) => theirs.get(path) === text && text.length > 12);
    expect(same, locale).toEqual([]);
  });
});
