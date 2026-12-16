/**
 * How much of a title and a description a search result shows (16 Dec
 * ticket, the Google preview). Google cuts by width, not by characters, so
 * these are the usual round numbers and the page says "about". The computer's
 * are the ones the audit's own rules use (lib/audit/rules.ts LIMITS).
 */
export const SNIPPET = {
  computer: { titleMax: 60, descriptionMax: 158 },
  phone: { titleMax: 75, descriptionMax: 120 },
} as const;
export type SnippetDevice = keyof typeof SNIPPET;

/** Under these a title or description has room to spare (lib/audit/rules.ts LIMITS). */
export const SNIPPET_MIN = { title: 30, description: 70 } as const;

/** What is shown, and what is cut off, splitting between words where it can. */
export function clip(text: string, max: number): { shown: string; cut: string } {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return { shown: clean, cut: "" };
  const space = clean.lastIndexOf(" ", max);
  const at = space > max * 0.6 ? space : max;
  return { shown: `${clean.slice(0, at).trimEnd()} …`, cut: clean.slice(at).trim() };
}

export type LengthVerdict = "good" | "long" | "short" | "missing";

export function lengthVerdict(length: number, min: number, max: number): LengthVerdict {
  if (length === 0) return "missing";
  if (length > max) return "long";
  return length < min ? "short" : "good";
}

/** "https://www.example.com/a/b" as a search result writes it: the host, then the folders. */
export function addressTrail(url: string): { host: string; trail: string } {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    let path = pathname;
    try {
      path = decodeURIComponent(pathname);
    } catch {
      // A stray % in the address: shown as it is.
    }
    const parts = path.split("/").filter(Boolean);
    return { host: hostname.replace(/^www\./, ""), trail: [`${protocol}//${hostname}`, ...parts].join(" › ") };
  } catch {
    return { host: url, trail: url };
  }
}
