import { safeFetch } from "@/lib/net/safe-fetch";
import { runPageSpeed } from "@/lib/site-intel/pagespeed";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";

import type { CollectInput } from "../load";
import { pageKey, readPage } from "../page";
import type { FetchPage } from "../read";

import { readDetail, scriptSentences, type PageDetail } from "./detail";
import { leadsAway } from "./leads";
import { gapCandidates, languageOf, speedCandidates, thinCandidates } from "./pages";
import { pathLanguage } from "./words";

/** What step 2 needs beyond the pages themselves. A part that is missing could not be read: its rules stay quiet. */
export type Step2Data = {
  /** A second, wider look at the pages a rule may say something about, by PageFacts.key. */
  checked?: Record<string, PageDetail>;
  /** The pages tested on a phone; seconds until the main content shows, null when the test failed. */
  speed?: { key: string; path: string; seconds: number | null }[];
  /** Translations that a page names but that were not among the pages read: opened now, by PageFacts.key. */
  opened?: string[];
  /** The sitemap's addresses in a language folder ("/es/..."), read or not. */
  languageAddresses?: string[];
};

/** The whole step's time limit, under the shared COLLECT_MS. A phone test may take up to 90 s: one that is not done by then is left out. */
export const STEP2_MS = 85_000;
/** Pages are not asked for any more after this part of the time. */
const LAST_START = 0.7;
/** Requests at once, phone tests included. */
const AT_ONCE = 4;
const MAX_BYTES = 2_500_000;
/** Translations opened per scan to be sure that they exist. */
const TRANSLATIONS = 4;

const fetchHtml: FetchPage = async (url) => {
  try {
    const response = await safeFetch(url, { headers: { "user-agent": CRAWLER_USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "accept-encoding": "gzip, br" }, timeoutMs: 15_000, maxBytes: MAX_BYTES, overflow: "truncate" });
    return { url: response.url || url, status: response.status, html: response.ok && /html/i.test(response.headers.get("content-type") ?? "") ? await response.text() : "" };
  } catch {
    return null;
  }
};

type Options = { fetchPage?: FetchPage; measure?: typeof runPageSpeed; ms?: number };

/** Read once per scan, only when one of the step's kinds is wanted. It never throws: what cannot be read is left out, and its rules stay quiet. */
export async function collectStep2(input: CollectInput, options: Options = {}): Promise<Step2Data> {
  const { pages, kinds } = input;
  const home = pages[0];
  if (!home) return {};
  const fetchPage = options.fetchPage ?? fetchHtml;
  const measure = options.measure ?? runPageSpeed;
  const ms = options.ms ?? STEP2_MS;
  const started = Date.now();
  const data: Step2Data = {};
  const tasks: (() => Promise<void>)[] = [];

  const read = async (url: string, key: string) => {
    if (Date.now() - started > ms * LAST_START) return null;
    const answer = await fetchPage(url);
    // Cut off or moved: what is missing from it may be there.
    return answer?.html && answer.html.length < MAX_BYTES * 0.98 && /<\/(body|html)>/i.test(answer.html) && pageKey(answer.url) === key ? answer.html : null;
  };

  if (kinds.has("unfinished_translation")) {
    data.languageAddresses = input.sitemapPages.filter((url) => languageFolder(url)).slice(0, 400);
    const opened: string[] = [];
    data.opened = opened;
    const unread = new Map(leadsAway(pages).filter((link) => !link.sure).map((link) => [link.own.key, link]));
    for (const link of [...unread.values()].slice(0, TRANSLATIONS)) {
      tasks.push(async () => {
        const html = await read(link.own.url, link.own.key);
        const page = html ? readPage(html, link.own.url) : null;
        // It opens, is in the reader's language, and names the page the link leads to as its other version.
        if (page && languageOf(page) === link.language && !page.noindex && page.versions.some((version) => version.key === link.target.key)) opened.push(link.own.key);
      });
    }
  }

  if (kinds.has("slow_pages")) {
    const tested = speedCandidates({ pages });
    const speed: NonNullable<Step2Data["speed"]> = tested.map((page) => ({ key: page.key, path: page.path, seconds: null }));
    tested.forEach((page, index) =>
      tasks.push(async () => {
        const result = await measure(page.url);
        // Without a key there is no test, and nothing to say either way.
        if (result.status !== "ok" || result.metrics.lcpMs === null) return;
        speed[index] = { ...speed[index], seconds: result.metrics.lcpMs / 1000 };
        data.speed = speed;
      }),
    );
  }

  const wanted = new Map([...(kinds.has("thin_pages") ? thinCandidates({ pages }) : []), ...(kinds.has("service_page_gaps") ? gapCandidates({ pages }) : [])].map((page) => [page.key, page]));
  if (wanted.size > 0) {
    // The homepage first: a sentence in its scripts too (a cookie notice) is not a page's own text.
    const shared = read(home.url, home.key)
      .then((html) => (html ? scriptSentences(html) : undefined))
      .catch(() => undefined);
    const checked: Record<string, PageDetail> = {};
    data.checked = checked;
    tasks.push(async () => void (await shared));
    for (const page of wanted.values()) {
      tasks.push(async () => {
        const html = await read(page.url, page.key);
        if (html) checked[page.key] = readDetail(html, await shared);
      });
    }
  }

  const worker = async () => {
    for (let task = tasks.shift(); task; task = tasks.shift()) {
      await task().catch((error) => console.error("[opportunities] step 2: a page could not be checked", error));
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.all(Array.from({ length: AT_ONCE }, worker)), new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
  // Nothing more is started, and what still arrives does not change what was handed over.
  tasks.length = 0;
  return { ...data, ...(data.opened ? { opened: [...data.opened] } : {}), ...(data.checked ? { checked: { ...data.checked } } : {}), ...(data.speed ? { speed: [...data.speed] } : {}) };
}

function languageFolder(url: string): boolean {
  try {
    return pathLanguage(new URL(url).pathname) !== null;
  } catch {
    return false;
  }
}
