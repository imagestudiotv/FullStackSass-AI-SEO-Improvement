import type { SiteSnapshot } from "../../detect/rules";
import { pageKey, pathOfUrl } from "../page";
import type { DeepSite } from "../rules";
import type { PageFacts } from "../types";
import type { PageTrend, SearchData, SearchPair, TurnRow } from "./collect";

/** A made-up video studio for the tests of this step: every name and number is invented. */

export const HOST = "northlight-films.example.test";
export const at = (path: string) => `https://${HOST}${path}`;
export const keyAt = (path: string) => pageKey(at(path));

export function page(path: string, title: string, extra: Partial<PageFacts> = {}): PageFacts {
  return {
    url: at(path), key: keyAt(path), path: pathOfUrl(at(path)), lang: "en", title, description: `${title}, told with care.`, h1: [title], h2: [], words: 400,
    text: `${title}. We film in Milan, Como and Rome.`, links: [], versions: [], action: true, form: false, reviews: false, questions: false, deadPictures: 0, noindex: false, ...extra,
  };
}

export const PAGES: PageFacts[] = [
  page("/", "Video production in Milan"),
  page("/wedding-video", "Wedding video in Milan"),
  page("/wedding-films", "Wedding films"),
  page("/corporate-video", "Corporate video production"),
  page("/it/video-matrimonio", "Video di matrimonio a Milano", { lang: "it" }),
  page("/contact", "Contact the video studio"),
];

export const pair = (search: string, path: string, extra: Partial<SearchPair> = {}): SearchPair => {
  const row = { search, key: keyAt(path), clicks: 40, impressions: 900, position: 4, days: 28, firstPage: 1, ...extra };
  return { ...row, searchClicks: extra.searchClicks ?? row.clicks };
};
export const turn = (search: string, path: string, lead: number, extra: Partial<TurnRow> = {}): TurnRow => ({ search, key: keyAt(path), lead, takeovers: 4, both: 0, ...extra });
export const trend = (path: string, weeks: number[], extra: Partial<PageTrend> = {}): PageTrend => ({
  key: keyAt(path), weeks, impressionsBefore: 2000, impressionsAfter: 1500, positionBefore: 5, positionAfter: 8, yearAgo: { before: 0, after: 0 }, listed: true, ...extra,
});

export function site(search: Partial<SearchData> | null, extra: { pages?: PageFacts[]; complete?: boolean; services?: string[] } = {}): SiteSnapshot & { deep: DeepSite } {
  const deep: DeepSite = { pages: extra.pages ?? PAGES, complete: extra.complete ?? true, ...(search ? { search: { names: ["Northlight Films", "northlight films"], rivals: ["brightday studio"], posts: [], ...search } } : {}) };
  return {
    homepageUrl: at("/"), homepageHtml: null,
    website: { industry: "Video production", description: null, country: "IT", language: "en", siteLanguages: [], services: extra.services ?? ["Wedding video", "Corporate video"], blogUrl: null },
    pages: [], posts: [], sitemap: [], coverage: { read: 0, complete: false, knownUrls: [] }, pageSpeed: null, mobileRender: null, now: new Date("2026-12-15T06:00:00Z"), deep,
  };
}
