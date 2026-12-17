import { withCache } from "@/lib/providers/cache";
import { noteRefusal, requireService } from "@/lib/spending/limits";
import { isServicePause } from "@/lib/spending/services";
import { knownDifficulty, type SearchIntent } from "@/lib/keywords/score";
import { isGoogleRedirect, resultHost } from "./google-redirect";

export { isGoogleRedirect, resultHost };

/**
 * DataForSEO client.
 *
 * Every call goes through the provider cache. Search volume and difficulty are
 * facts about the world that change monthly at most, so paying twice in a week
 * for the same query is money burned — and rank tracking later will be charged
 * PER KEYWORD PER CHECK, which is why check frequency, not plan size, is the
 * cost driver worth watching.
 *
 * Credentials are read at call time, never at import: the app must build and
 * run without them, and keyword research simply reports "not configured".
 */

const BASE_URL = "https://api.dataforseo.com/v3";

/** Requests are slow (multi-second); this bounds a hung one. */
const TIMEOUT_MS = 60_000;
/**
 * A search that asks DataForSEO to resolve Google's redirect links
 * (resolve_goto_urls) takes at least 40 seconds longer and at most 260 in all
 * (dataforseo.com/update/get-final-destination-urls-with-serp-api).
 */
const RESOLVE_TIMEOUT_MS = 280_000;


export class DataForSeoError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
    /** DataForSEO's own status code from the response body, e.g. 40204. */
    readonly apiStatusCode?: number,
  ) {
    super(message);
    this.name = "DataForSeoError";
  }

  /**
   * True when DataForSEO provably refused the task, so nothing was charged:
   * rejected credentials, or an error status in the response body (access,
   * funds, validation). Read by classifySpendError (lib/billing/spend-quota.ts)
   * so such a refusal hands its spend reservation back. A timeout or a 5xx
   * is not provable and stays "ambiguous".
   */
  get notBilled(): boolean {
    if (this.statusCode === 401) return true;
    // 40106 is completed, paid work with fewer results than requested.
    return typeof this.apiStatusCode === "number" && this.apiStatusCode !== 40106 &&
      this.apiStatusCode >= 40000 && this.apiStatusCode < 50000;
  }
}

export function isDataForSeoConfigured(): boolean {
  return Boolean(
    process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD,
  );
}

function authHeader(): string {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) {
    throw new DataForSeoError("DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD not set");
  }
  return `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`;
}

/**
 * DataForSEO returns HTTP 200 with an error status INSIDE the body, and nests
 * real data three levels deep (tasks[0].result[]). Treating a 200 as success
 * would silently produce empty keyword sets instead of a visible failure.
 */
type TaskResponse<T> = {
  cost?: number;
  status_code: number;
  status_message: string;
  tasks?: Array<{
    status_code: number;
    status_message: string;
    result?: T[] | null;
  }>;
};

/** Payment required, the account's own cost limit of the day, insufficient funds (docs.dataforseo.com/v3/appendix/errors). */
const OUT_OF_FUNDS = new Set([40200, 40203, 40210]);

async function outOfFunds(answer: string): Promise<Error> {
  return (await noteRefusal("dataforseo", 402, `DataForSEO: insufficient funds or its daily cost limit (${answer})`)) ?? new DataForSeoError(`DataForSEO error ${answer}`);
}

/** What a call cost, for its usage row; undefined when the service told none. */
export type OnCost = (cost: number | undefined) => Promise<void>;

/**
 * One paid call with its cost told exactly once: the figure in the answer, or
 * undefined when the call failed and may still have been billed. A call never
 * sent because the service is paused has no cost at all.
 */
async function costedPost<T>(endpoint: string, payload: Record<string, unknown>, onCost: OnCost | undefined): Promise<T[]> {
  let told = false;
  try {
    return await post<T>(endpoint, payload, async (cost) => {
      told = true;
      await onCost?.(cost);
    });
  } catch (error) {
    if (!told && !isServicePause(error) && !(error instanceof DataForSeoError && error.notBilled)) await onCost?.(undefined);
    throw error;
  }
}

async function post<T>(
  endpoint: string,
  payload: Record<string, unknown>,
  onCost?: (cost: number | undefined) => Promise<void>,
  allowPartialResults = false,
  timeoutMs = TIMEOUT_MS,
): Promise<T[]> {
  await requireService("dataforseo");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, {
      method: "POST",
      signal: controller.signal,
      // The credentials stay with the API host: never follow a redirect with them.
      redirect: "error",
      headers: {
        authorization: authHeader(),
        "content-type": "application/json",
      },
      // The API always takes an ARRAY of tasks, even for a single query.
      body: JSON.stringify([payload]),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new DataForSeoError("DataForSEO request timed out");
    }
    throw new DataForSeoError(
      error instanceof Error ? error.message : "DataForSEO request failed",
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401) {
    throw new DataForSeoError("DataForSEO credentials rejected", 401);
  }
  if (!response.ok) {
    if (response.status === 402) throw await outOfFunds(String(response.status));
    throw new DataForSeoError(
      `DataForSEO returned ${response.status}`,
      response.status,
    );
  }

  const body = (await response.json()) as TaskResponse<T>;
  await onCost?.(typeof body.cost === "number" && Number.isFinite(body.cost) ? body.cost : undefined);

  // 20000 is DataForSEO's "Ok" code; anything else is a failure in a 200.
  if (body.status_code !== 20000) {
    if (OUT_OF_FUNDS.has(body.status_code)) throw await outOfFunds(`${body.status_code} ${body.status_message}`);
    throw new DataForSeoError(
      `DataForSEO error ${body.status_code}: ${body.status_message}`,
      undefined,
      body.status_code,
    );
  }

  const task = body.tasks?.[0];
  if (!task) return [];
  // SERP depth can exceed what Google returns. 40106 still contains usable,
  // paid results: accept those only where the caller supports partial data.
  if (task.status_code !== 20000 && !(allowPartialResults && task.status_code === 40106 && Array.isArray(task.result))) {
    if (OUT_OF_FUNDS.has(task.status_code)) throw await outOfFunds(`${task.status_code} ${task.status_message}`);
    throw new DataForSeoError(
      `DataForSEO task error ${task.status_code}: ${task.status_message}`,
      undefined,
      task.status_code,
    );
  }

  return task.result ?? [];
}

/** One bounded public search; cached separately from private customer briefs. */
export async function articleSearch(
  keyword: string,
  locationName: string,
  languageName: string,
  onCost: (cost: number | undefined) => Promise<void>,
  /** resolveGoto: real addresses instead of Google's redirect links (default); off where only titles are read. */
  options: { resolveGoto?: boolean } = {},
) {
  const resolve = options.resolveGoto !== false;
  const params = {
    keyword: keyword.slice(0, 300), location_name: locationName, language_name: languageName, depth: 30,
    ...(resolve ? { resolve_goto_urls: true } : {}),
  };
  type Item = { type?: string; url?: string; title?: string; description?: string; breadcrumb?: string | null };
  let recorded = false;
  const result = await withCache(
    "dataforseo", "/serp/google/organic/live/advanced", params,
    async () => {
      try {
        return await post<{ items?: Item[] }>("/serp/google/organic/live/advanced", params, async cost => {
          recorded = true;
          await onCost(cost);
        }, true, resolve ? RESOLVE_TIMEOUT_MS : TIMEOUT_MS);
      } catch (error) {
        // Not sent, so there is no cost to record as unknown.
        if (!recorded && !isServicePause(error)) await onCost(undefined);
        throw error;
      }
    },
    3,
  );
  return {
    cached: result.cached,
    items: result.data.flatMap(row => row.items ?? [])
      .filter((item): item is Item & { url: string } => item.type === "organic" && typeof item.url === "string")
      .slice(0, 30)
      .map(item => ({ ...item, host: resultHost(item) })),
  };
}

/**
 * Public discussions about a keyword on one site - `site:reddit.com <keyword>`
 * (lib/social/discover.ts). Like articleSearch, but keeps Google's
 * "Discussions and forums" block as well as the organic results, since that
 * is where these threads are shown, and is cached for a day only: the point
 * is fresh conversations. With maxAgeMonths Google itself keeps to the last N
 * months (its "Past ... months" filter, `tbs=qdr:mN`), and each result keeps
 * the date Google shows for it, when it shows one.
 */
export async function discussionSearch(
  query: string,
  locationName: string,
  languageName: string,
  onCost: (cost: number | undefined) => Promise<void>,
  options: { maxAgeMonths?: number } = {},
) {
  const params = {
    keyword: query.slice(0, 300),
    location_name: locationName,
    language_name: languageName,
    depth: 20,
    ...(options.maxAgeMonths ? { search_param: `&tbs=qdr:m${options.maxAgeMonths}` } : {}),
    // A thread is recognised by its address (lib/social/suggest.ts threadFromUrl): Google's redirect links never are.
    resolve_goto_urls: true,
  };
  type Item = { type?: string; url?: string; title?: string; description?: string; timestamp?: string | null; items?: Item[] };
  let recorded = false;
  const result = await withCache(
    "dataforseo", "/serp/google/organic/live/advanced", params,
    async () => {
      try {
        return await post<{ items?: Item[] }>("/serp/google/organic/live/advanced", params, async cost => {
          recorded = true;
          await onCost(cost);
        }, true, RESOLVE_TIMEOUT_MS);
      } catch (error) {
        // Not sent, so there is no cost to record as unknown.
        if (!recorded && !isServicePause(error)) await onCost(undefined);
        throw error;
      }
    },
    1,
  );
  const items = result.data.flatMap(row => row.items ?? []).flatMap(item =>
    item.type === "discussions_and_forums" ? (item.items ?? []) : item.type === "organic" ? [item] : []);
  return {
    cached: result.cached,
    items: items
      // One left unresolved points at Google, not at a thread.
      .filter((item): item is Item & { url: string } => typeof item.url === "string" && !isGoogleRedirect(item.url))
      .map(item => ({ url: item.url, title: item.title ?? "", description: item.description ?? "", postedAt: dateOf(item.timestamp) }))
      .slice(0, 30),
  };
}

/** DataForSEO's "2024-03-12 08:15:00 +00:00"; null when missing or unreadable. */
function dateOf(timestamp: string | null | undefined): Date | null {
  if (!timestamp) return null;
  const date = new Date(timestamp.replace(" ", "T").replace(" ", ""));
  return Number.isNaN(date.getTime()) ? null : date;
}

export type KeywordMetrics = {
  term: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: SearchIntent | null;
  source: string;
};

/** Shape of the rows Labs endpoints return, as far as we consume them. */
type LabsKeywordItem = {
  keyword?: string;
  keyword_info?: {
    search_volume?: number | null;
    cpc?: number | null;
    competition?: number | null;
  };
  keyword_properties?: { keyword_difficulty?: number | null };
  search_intent_info?: { main_intent?: string | null };
};

/** DataForSEO's intent labels differ from ours; anything else is dropped. */
function mapIntent(value: string | null | undefined): SearchIntent | null {
  switch (value) {
    case "transactional":
      return "transactional";
    case "commercial":
      return "commercial";
    case "informational":
      return "informational";
    case "navigational":
      return "navigational";
    default:
      return null;
  }
}

function mapItem(item: LabsKeywordItem, source: string): KeywordMetrics | null {
  const term = item.keyword?.trim().toLowerCase();
  if (!term) return null;
  return {
    term,
    volume: item.keyword_info?.search_volume ?? null,
    // 0 is what Labs answers when it had nothing to measure: unknown, not easy (lib/keywords/score.ts).
    difficulty: knownDifficulty(item.keyword_properties?.keyword_difficulty),
    cpc: item.keyword_info?.cpc ?? null,
    intent: mapIntent(item.search_intent_info?.main_intent),
    source,
  };
}

/**
 * Expands seed terms into related keywords WITH metrics.
 *
 * One Labs call covers both expansion and metrics, which is why this is
 * preferred over calling a volume endpoint separately for every seed.
 */
export async function keywordIdeas(
  seeds: string[],
  locationName: string,
  languageName: string,
  limit = 200,
  onCost?: OnCost,
): Promise<{ metrics: KeywordMetrics[]; cached: boolean }> {
  if (seeds.length === 0) return { metrics: [], cached: true };

  // The endpoint caps seeds per request; more than this is silently ignored.
  const keywords = seeds.slice(0, 20);
  const params = {
    keywords,
    location_name: locationName,
    language_name: languageName,
    limit,
    include_serp_info: false,
    include_seed_keyword: true,
  };

  const { data, cached } = await withCache(
    "dataforseo",
    "/dataforseo_labs/google/keyword_ideas/live",
    params,
    () =>
      costedPost<{ items?: LabsKeywordItem[] }>(
        "/dataforseo_labs/google/keyword_ideas/live",
        params,
        onCost,
      ),
  );

  const seen = new Set<string>();
  const metrics: KeywordMetrics[] = [];
  for (const result of data) {
    for (const item of result.items ?? []) {
      const mapped = mapItem(item, "dataforseo_ideas");
      if (mapped && !seen.has(mapped.term)) {
        seen.add(mapped.term);
        metrics.push(mapped);
      }
    }
  }

  return { metrics, cached };
}

/**
 * Keywords a domain already ranks for.
 *
 * Distinct from ideas: these are terms the site has proven traction on, which
 * are usually the cheapest wins because some authority already exists.
 */
export async function keywordsForSite(
  domain: string,
  locationName: string,
  languageName: string,
  limit = 100,
  onCost?: OnCost,
): Promise<{ metrics: KeywordMetrics[]; cached: boolean }> {
  const params = {
    target: domain,
    location_name: locationName,
    language_name: languageName,
    limit,
  };

  const { data, cached } = await withCache(
    "dataforseo",
    "/dataforseo_labs/google/ranked_keywords/live",
    params,
    () =>
      costedPost<{ items?: Array<{ keyword_data?: LabsKeywordItem }> }>(
        "/dataforseo_labs/google/ranked_keywords/live",
        params,
        onCost,
      ),
  );

  const seen = new Set<string>();
  const metrics: KeywordMetrics[] = [];
  for (const result of data) {
    for (const item of result.items ?? []) {
      const mapped = item.keyword_data
        ? mapItem(item.keyword_data, "dataforseo_ranked")
        : null;
      if (mapped && !seen.has(mapped.term)) {
        seen.add(mapped.term);
        metrics.push(mapped);
      }
    }
  }

  return { metrics, cached };
}

/* ------------------------------------------------------------------------ */
/* Backlinks API: domain rank                                               */
/* ------------------------------------------------------------------------ */

/** DataForSEO Backlinks API accepts up to 1,000 targets per bulk_ranks task. */
export const BULK_RANKS_MAX_TARGETS = 1000;

type BulkRanksResult = { items?: Array<{ target?: string; rank?: number | null }> | null };

/**
 * DataForSEO Rank for up to 1,000 domains in ONE task
 * (POST /v3/backlinks/bulk_ranks/live), on the 0-100 scale
 * (rank_scale "one_hundred"). The rank is DataForSEO's own measure, based on
 * the referring domains pointing at a target - it is not Ahrefs' Domain
 * Rating or any other company's metric, and is labelled as DataForSEO Rank
 * wherever it is shown.
 *
 * The Backlinks API is a separate DataForSEO subscription from the keyword
 * APIs: an account without it answers 40204, which surfaces as a
 * DataForSeoError with apiStatusCode 40204. Not cached here - the caller
 * stores results in domain_metrics, which is the cache.
 *
 * Returns target -> rank; a target missing from the answer maps to null
 * (DataForSEO returned nothing for it).
 */
export async function bulkDomainRanks(targets: string[], onCost?: OnCost): Promise<Map<string, number | null>> {
  if (targets.length === 0) return new Map();
  if (targets.length > BULK_RANKS_MAX_TARGETS) {
    throw new DataForSeoError(`At most ${BULK_RANKS_MAX_TARGETS} targets per request`);
  }
  const results = await costedPost<BulkRanksResult>("/backlinks/bulk_ranks/live", { targets, rank_scale: "one_hundred" }, onCost);
  const ranks = new Map<string, number | null>(targets.map((t) => [t, null]));
  for (const result of results) {
    for (const item of result.items ?? []) {
      const target = item.target?.trim().toLowerCase();
      if (!target || !ranks.has(target)) continue;
      ranks.set(target, typeof item.rank === "number" ? Math.round(item.rank) : null);
    }
  }
  return ranks;
}
