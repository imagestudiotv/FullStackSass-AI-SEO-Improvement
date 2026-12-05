import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

/**
 * The Network's paid side in all six languages (docs/network.md): every
 * string the English has, non-empty, with the same {placeholders}, and the
 * feature lists as long as the English ones.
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

describe("the Network's paid-side copy", () => {
  const english = strings(NETWORK_PAY_COPY.en);
  it.each(LOCALES)("%s has every string, with the English placeholders", (locale) => {
    const theirs = strings(NETWORK_PAY_COPY[locale]);
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [path, text] of english) {
      expect(theirs.get(path)?.trim(), `${locale} ${path}`).toBeTruthy();
      expect(placeholders(theirs.get(path)!), `${locale} ${path}`).toEqual(placeholders(text));
    }
  });
});
