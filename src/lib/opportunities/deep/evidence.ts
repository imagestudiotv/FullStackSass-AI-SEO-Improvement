import type { Finding, SiteSnapshot } from "../detect/rules";

import type { DeepSite } from "./rules";
import type { FactRow, FactsEvidence } from "./types";

/**
 * What a step's rules are made of. On its own, so that a step imports it
 * without importing the other steps (rules.ts joins them all). A step takes
 * TYPES only from detect/rules.ts and rules.ts, or the files would import
 * each other in a circle.
 */

/** Facts in, a finding or null out: no network, no database, and never a guess. */
export type DeepRule = (site: SiteSnapshot & { deep: DeepSite }) => Finding | null;
export type Judge = Partial<Record<string, (site: SiteSnapshot & { deep: DeepSite }) => boolean>>;
/** For the AI step, per kind: `check` says how to confirm its rows by meaning (confirm: true only), `write` what the words are about. */
export type DeepNotes = Partial<Record<string, { check?: string; write: string }>>;

/** Facts kept and shown per finding. */
export const MAX_ROWS = 8;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** A link's or heading's words without the arrow a website draws after them ("Project enquiries →"): in a sentence it reads as a mistake. */
export function tidyLabel(text: string): string {
  return text.replace(/^[\s\u2190-\u21FF\u2794-\u27BF\u203A\u2039>]+|[\s\u2190-\u21FF\u2794-\u27BF\u203A\u2039>]+$/g, "") || text;
}

/** A finding's evidence, within the limits of the screen and the email. The strongest rows first. */
export function factsEvidence(input: { rows: FactRow[]; style?: FactsEvidence["style"]; confirm: boolean; total?: number }): FactsEvidence {
  const rows = input.rows.slice(0, MAX_ROWS).map((row) => ({
    ...row,
    text: cut(tidyLabel(row.text), 140),
    ...(row.detail === undefined ? {} : { detail: cut(row.detail, 220) }),
    ...(row.url === undefined ? {} : { url: cut(row.url, 160) }),
  }));
  return { style: input.style ?? "list", rows, total: Math.max(input.total ?? input.rows.length, rows.length), confirm: input.confirm };
}

