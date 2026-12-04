import { describe, expect, it } from "vitest";

import { NETWORK_EMAIL_COPY } from "@/lib/club/email-copy";
import { LOCALES } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

/**
 * The Network's words in all six languages (docs/network.md): every string
 * the English has, non-empty, with the same {placeholders}; and the menu's
 * "Network" entry in each language.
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

describe.each([
  ["pages", NETWORK_COPY],
  ["emails", NETWORK_EMAIL_COPY],
  ["engagement (wave 2)", ENGAGE_COPY],
] as const)("the Network's %s copy", (_name, copy) => {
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

describe("the menu", () => {
  it.each(LOCALES)("%s names the Network in the header and the app sidebar", (locale) => {
    expect(getMessages(locale).nav.network.trim()).toBeTruthy();
    expect(getMessages(locale).app.nav.network.trim()).toBeTruthy();
  });
});
