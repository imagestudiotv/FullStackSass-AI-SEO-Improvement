import { safeFetch } from "@/lib/net/safe-fetch";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";

import type { CollectInput } from "../load";
import { pageKey, readPage, sameSite } from "../page";
import { isMainPage } from "../read";
import type { PageFacts, PageLink } from "../types";
import { holdersOf, readAnswer, showsError, worthAsking, type BrokenLink, type ErrorAnswer } from "./links";
import { languageOf, languagePrefix, linkId } from "./pages";

/** What became of the website's own links that the main pages' reading did not answer. */
export type LinkCheck = {
  /** Only what answered "gone" twice, a pause apart, and looks like an error to a visitor. */
  broken: BrokenLink[];
  /** Addresses asked for here. */
  checked: number;
  /** Looked at as much as any scan does: not stopped by the clock, nothing that did not answer. */
  finished: boolean;
  /** linkId of a link that leads on to another address -> that page's key. */
  leadsTo: Record<string, string>;
  /** linkId of every link known to open, or to be gone. */
  answered: string[];
  /** More main pages, read on the way (other languages, past the main reading's limit): their links count too. */
  pages: PageFacts[];
};

/** What step 1 needs beyond the pages themselves. */
export type Step1Data = { links?: LinkCheck };

/** The most addresses asked for per scan. */
export const MAX_LINKS = 120;
/** The whole check's time limit, under COLLECT_MS. */
export const LINKS_MS = 80_000;
/** New addresses are asked for during this part of it; the rest is for the second look. */
const FIRST_ROUND = 0.65;
const AT_ONCE = 4;
const REQUEST_MS = 12_000;
/** Between the two looks at a link that seems gone. */
const PAUSE_MS = 4_000;
/** Links looked at a second time, at most. */
const MAX_SUSPECTS = 24;
/** So many "gone" among the links asked for says the website turns robots away, not that its links are broken. */
const DOUBTFUL = { atLeast: 10, share: 0.6 };

export type Asked = { url: string; status: number; html: string };
export type Ask = (url: string, method: "HEAD" | "GET", timeoutMs: number) => Promise<Asked | null>;

const ask: Ask = async (url, method, timeoutMs) => {
  try {
    const response = await safeFetch(url, {
      method,
      headers: { "user-agent": CRAWLER_USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "accept-encoding": "gzip, br" },
      timeoutMs,
      maxBytes: 2_500_000,
      overflow: "truncate",
    });
    const html = method === "GET" && /html/i.test(response.headers.get("content-type") ?? "") ? await response.text() : "";
    if (method === "GET" && !html) await response.body?.cancel().catch(() => undefined);
    return { url: response.url || url, status: response.status, html };
  } catch {
    return null;
  }
};

const gone = (status: number): status is 404 | 410 => status === 404 || status === 410;
/** Says nothing about the link today: asked again next month. */
const unclear = (status: number) => status === 408 || status === 429 || status >= 500;

/** Read once per scan, only when one of the step's kinds is wanted. It never throws: what cannot be read is left out, and its rules stay quiet. */
export async function collectStep1(input: CollectInput, options: { ask?: Ask; ms?: number; limit?: number; pauseMs?: number } = {}): Promise<Step1Data> {
  // weak_titles needs the pages only. The other two need to know where every link leads: one may point to a page under its old address.
  if (!input.kinds.has("broken_links") && !input.kinds.has("hidden_pages")) return {};
  try {
    return { links: await checkLinks(input, options) };
  } catch (error) {
    console.error("[opportunities] links could not be checked", error);
    return {};
  }
}

async function checkLinks(input: CollectInput, options: { ask?: Ask; ms?: number; limit?: number; pauseMs?: number }): Promise<LinkCheck> {
  const request = options.ask ?? ask;
  const ms = options.ms ?? LINKS_MS;
  const limit = options.limit ?? MAX_LINKS;
  const started = Date.now();
  const stopAt = started + ms;
  const home = input.pages[0];
  const read = new Set(input.pages.map((page) => page.key));
  const extra: PageFacts[] = [];
  const known = new Set<string>(read);
  const answered = new Set<string>();
  const leadsTo: Record<string, string> = {};
  const suspects: { id: string; url: string }[] = [];
  let finished = true;
  let checked = 0;

  // Pages before posts and files; first those of the homepage's language, last what only leads to another language.
  const queues: { id: string; url: string; page: boolean }[][] = [[], [], [], []];
  const language = languageOf(home, home);
  const add = (page: PageFacts) => {
    const own = languageOf(page, home) === language;
    const rank = (link: PageLink) => {
      if (!isMainPage(link.url)) return 3;
      if (own && (languagePrefix(new URL(link.url).pathname) ?? language) === language) return 0;
      return link.place === "body" ? 1 : 2;
    };
    for (const link of page.links) {
      if (!worthAsking(link)) continue;
      const id = linkId(link);
      if (known.has(id)) continue;
      known.add(id);
      queues[rank(link)].push({ id, url: link.url, page: isMainPage(link.url) });
    }
  };
  input.pages.forEach(add);
  const next = () => queues.find((queue) => queue.length > 0)?.shift();

  const firstRoundEnds = started + ms * FIRST_ROUND;
  let busy = 0;
  const worker = async () => {
    for (;;) {
      if (checked >= limit) return;
      if (Date.now() >= firstRoundEnds) {
        if (queues.some((queue) => queue.length > 0)) finished = false;
        return;
      }
      const item = next();
      if (!item) {
        if (busy === 0) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
        continue;
      }
      checked += 1;
      busy += 1;
      const timeout = Math.min(REQUEST_MS, Math.max(1_000, firstRoundEnds + 5_000 - Date.now()));
      // A page is read at once (its own links count too); for a post or a file the short question is enough, unless the server refuses it.
      let answer = item.page ? null : await request(item.url, "HEAD", timeout).catch(() => null);
      if (!answer || (answer.status >= 400 && !gone(answer.status))) answer = await request(item.url, "GET", timeout).catch(() => null);
      busy -= 1;
      if (!answer || unclear(answer.status)) {
        finished = false;
        continue;
      }
      if (gone(answer.status)) {
        suspects.push({ id: item.id, url: item.url });
        continue;
      }
      if (answer.status >= 400) continue;
      answered.add(item.id);
      const final = pageKey(answer.url);
      if (final !== item.id && sameSite(answer.url, home.url)) leadsTo[item.id] = final;
      if (item.page && answer.html && answer.status === 200 && sameSite(answer.url, home.url) && isMainPage(answer.url) && !read.has(final)) {
        read.add(final);
        known.add(final);
        const page = readPage(answer.html, answer.url);
        // Kept for its links only.
        extra.push({ ...page, text: "" });
        add(page);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));

  const broken = input.kinds.has("broken_links") ? await secondLook() : [];
  // A link that is gone is no way to another page: for hidden pages that is an answer.
  for (const { id } of suspects) answered.add(id);
  return { broken, checked, finished, leadsTo, answered: [...answered], pages: extra };

  async function secondLook(): Promise<BrokenLink[]> {
    if (suspects.length === 0) return [];
    if (suspects.length >= DOUBTFUL.atLeast && suspects.length >= checked * DOUBTFUL.share) {
      finished = false;
      return [];
    }
    if (suspects.length > MAX_SUSPECTS) finished = false;
    await new Promise((resolve) => setTimeout(resolve, options.pauseMs ?? PAUSE_MS));
    const again = async (url: string): Promise<Asked | null> => {
      const left = stopAt - Date.now();
      return left < 1_000 ? null : request(url, "GET", Math.min(REQUEST_MS, left)).catch(() => null);
    };
    // What the website shows for an address that cannot exist; asked for only when an answer does not say "not found" itself.
    let madeUp: Promise<ErrorAnswer | null> | null = null;
    const errorPage = () => (madeUp ??= again(new URL("/page-that-cannot-exist-7f3a91", home.url).toString()).then((answer) => (answer && gone(answer.status) ? readAnswer(answer.html) : null)));

    const queue = suspects.slice(0, MAX_SUSPECTS);
    const confirmed: BrokenLink[] = [];
    const all = [...input.pages, ...extra];
    const look = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const answer = await again(item.url);
        if (!answer || unclear(answer.status)) {
          finished = false;
          continue;
        }
        if (!gone(answer.status)) continue;
        const shown = readAnswer(answer.html);
        if (!showsError(shown, null) && !showsError(shown, shown.words >= 10 ? await errorPage() : null)) {
          finished = false;
          continue;
        }
        const holders = holdersOf(item.id, all);
        if (holders.length > 0) confirmed.push({ url: item.url, key: item.id, status: answer.status, holders });
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, look));
    return confirmed.sort((a, b) => a.key.localeCompare(b.key));
  }
}
