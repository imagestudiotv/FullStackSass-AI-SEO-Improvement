import "server-only";

import { readMainPages } from "./read";
import type { DeepSite } from "./rules";
import { collectStep1 } from "./step1/collect";
import { collectStep2 } from "./step2/collect";
import { collectStep3 } from "./step3/collect";
import type { PageFacts } from "./types";

export type CollectInput = {
  websiteId: string;
  homepageUrl: string;
  /** The main pages read; pages[0] is the homepage. */
  pages: PageFacts[];
  complete: boolean;
  /** The sitemap's pages (blog posts left out). */
  sitemapPages: string[];
  /** The kinds wanted from this scan: a step whose kinds are all off does no work and costs nothing. */
  kinds: ReadonlySet<string>;
  now: Date;
};

/** A collector that cannot finish in this time is left out. */
export const COLLECT_MS = 100_000;

async function within<T extends object>(work: Promise<T>, what: string): Promise<T | object> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<object>((resolve) => {
        timer = setTimeout(() => resolve({}), COLLECT_MS);
      }),
    ]);
  } catch (error) {
    console.error(`[opportunities] deeper checks: ${what} could not be read`, error);
    return {};
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the website's main pages and what each step needs beyond them. Null when the homepage could not be read. */
export async function loadDeep(input: { websiteId: string; homepageUrl: string; homepageHtml: string | null; sitemapPages: string[]; kinds: ReadonlySet<string>; now: Date }): Promise<DeepSite | null> {
  const { pages, complete } = await readMainPages(input);
  if (pages.length === 0) return null;
  const collect: CollectInput = { ...input, pages, complete };
  const [one, two, three] = await Promise.all([within(collectStep1(collect), "step 1"), within(collectStep2(collect), "step 2"), within(collectStep3(collect), "step 3")]);
  return { pages, complete, ...one, ...two, ...three } as DeepSite;
}
