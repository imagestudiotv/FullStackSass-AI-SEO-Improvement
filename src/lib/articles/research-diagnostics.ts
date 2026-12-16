import type { ExcludedSeller, ResearchDiagnostics } from "./guard-types";
import { hostKey } from "./source-policy";

/**
 * Why research came out as it did, as counts of fixed words. Pure: it keeps no
 * address and no page text, so the result can be stored and shown to the team.
 *
 * collectResearchSources (research.ts) reports through `onSource`; the source
 * choice and the collection report refused sellers through `onExcluded`.
 */

/** The fixed words `onSource` uses. Anything else is counted as "other". */
export const RESEARCH_OUTCOMES = [
  // Before and during the searches.
  "no_provider", "no_market", "search_done", "search_failed", "zero_results",
  // The results that may be read, and those that may not.
  "candidate", "unsupported_page", "own_site", "refused_seller", "duplicate",
  // Choosing among them.
  "selected", "rank_failed", "rank_refused", "rank_none",
  // Reading.
  "read", "unresolved_redirect", "http_3xx", "http_4xx", "http_5xx", "access_gate", "not_html", "thin_text",
  "timeout", "primary_timeout_retry_queued", "unsafe_address", "too_large", "fetch_failed",
  // One more search after too little was found.
  "extra_search",
] as const;
export type ResearchOutcome = (typeof RESEARCH_OUTCOMES)[number];

const KNOWN: ReadonlySet<string> = new Set(RESEARCH_OUTCOMES);

/** Reading problems, in the order a tie is decided. */
const READING: readonly ResearchOutcome[] = [
  "access_gate", "http_4xx", "http_5xx", "timeout", "unresolved_redirect", "thin_text", "not_html", "http_3xx", "too_large", "unsafe_address", "fetch_failed",
];

/** Fewer readable sources than this is not research (synthesizeResearch). */
const ENOUGH = 2;

/**
 * Counts what one article's research met. `result(read)` names the ONE reason
 * that explains it best: the earliest step that left nothing to work with, and
 * otherwise the reading problem met most often.
 */
export function researchTally(): {
  onSource(result: { url: string; outcome: string }): void;
  onExcluded(seller: ExcludedSeller): void;
  excluded(): ExcludedSeller[];
  result(read: number): ResearchDiagnostics;
} {
  const counts = new Map<string, number>();
  const sellers = new Map<string, ExcludedSeller>();
  const count = (outcome: ResearchOutcome) => counts.get(outcome) ?? 0;

  function reason(read: number, searches: number): string {
    if (read >= ENOUGH) return "enough_sources";
    if (count("no_provider")) return "no_provider";
    if (count("no_market")) return "no_market";
    if (!searches) return "not_searched";
    if (count("search_failed") === searches) return "search_failed";
    if (!count("candidate")) {
      if (count("refused_seller")) return "only_sellers";
      return count("zero_results") && !count("unsupported_page") && !count("own_site") ? "zero_results" : "no_eligible_pages";
    }
    const worst = READING.map((outcome) => ({ outcome, times: count(outcome) })).sort((a, b) => b.times - a.times)[0]!;
    if (worst.times) return worst.outcome;
    if (sellers.size || count("refused_seller")) return "only_sellers";
    if (count("rank_none")) return "nothing_relevant";
    return "too_few_sources";
  }

  return {
    onSource({ outcome }) {
      const word = KNOWN.has(outcome) ? outcome : "other";
      counts.set(word, (counts.get(word) ?? 0) + 1);
    },
    onExcluded(seller) {
      const host = hostKey(seller.host) ?? seller.host.trim().toLowerCase();
      if (!host) return;
      const name = seller.name?.trim() || null;
      // One platform can hold several sellers: its tenants are told apart by name.
      if (!name && [...sellers.values()].some((known) => known.host === host)) return;
      if (name) sellers.delete(`${host} `);
      sellers.set(`${host} ${name?.toLowerCase() ?? ""}`, { host, name });
    },
    excluded: () => [...sellers.values()],
    result(read) {
      const searches = count("search_done") + count("search_failed");
      return {
        outcome: reason(read, searches),
        counts: Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b))),
        searches, candidates: count("candidate"), read, sellersExcluded: sellers.size,
      };
    },
  };
}
