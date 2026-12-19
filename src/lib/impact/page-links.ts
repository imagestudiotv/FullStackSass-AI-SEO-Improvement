import { localePath, type Locale } from "@/lib/i18n/config";

import { impactPath } from "./links";

/** The addresses of the pages around a report (docs/impact.md, "The public pages"). Pure; the report imports it in the browser, so it holds no data. */

/** The built-in sample report (./sample-report.ts). "sample" is in RESERVED_SLUGS, so no project can have it. */
export const SAMPLE_SLUG = "sample";

/** /impact: what RepGet Impact is. */
export const impactHomePath = (locale: Locale) => localePath(locale, "/impact");

/** /impact/verify: "Check a report"; `reference` looks one up at once. Not "ref": on every page that is a partner's link, which next.config.ts sends through /go. */
export const verifyPath = (locale: Locale, reference?: string) => localePath(locale, `/impact/verify${reference ? `?report=${encodeURIComponent(reference)}` : ""}`);

/** /impact/portfolio/<handle>: the public reports of one Network profile. */
export function portfolioPath(locale: Locale, handle: string, page = 1): string {
  return `${impactPath(locale, "portfolio")}/${handle}${page > 1 ? `?page=${page}` : ""}`;
}

/** The sample portfolio has no Network profile, so it hangs on the sample report. */
export const samplePortfolioPath = (locale: Locale) => `${impactPath(locale, SAMPLE_SLUG)}/portfolio`;

/** /impact/<project>/network: the project's posts under its hashtag. */
export const reportTopicPath = (locale: Locale, slug: string) => `${impactPath(locale, slug)}/network`;
