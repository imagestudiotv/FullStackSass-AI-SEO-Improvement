import type { PageSnapshot } from "@/lib/websites/crawl";

import type { AuditSignals } from "./page-signals";

/**
 * Test pages for the interactive audit (no customer data: example.com only).
 * Imported by tests alone.
 */

export const NO_SIGNALS: AuditSignals = {
  schemaTypes: [],
  entityName: null,
  sameAsCount: 0,
  schemaPhone: null,
  schemaAddress: false,
  telLinks: [],
  addressElement: false,
  mapsLink: false,
  viewport: true,
  share: { ogTitle: null, ogDescription: null, ogImage: null, twitterCard: null, twitterTitle: null, twitterDescription: null, twitterImage: null },
};

/** A healthy page; override what a test is about. */
export function page(overrides: Partial<PageSnapshot> = {}, signals: Partial<AuditSignals> = {}): PageSnapshot {
  return {
    finalUrl: "https://example.com/",
    statusCode: 200,
    title: "Example Plumbing - emergency plumbers in Springfield",
    metaDescription: "Emergency plumbers in Springfield, open 24 hours. Fixed prices, no call-out fee, and a two-year guarantee on all of our work.",
    ogSiteName: "Example Plumbing",
    lang: "en",
    h1: "Emergency plumbers",
    headings: ["Emergency plumbers", "How much does a plumber cost?", "Our services"],
    text: "",
    internalLinks: ["/about"],
    externalHosts: [],
    wordCount: 800,
    internalUrls: ["https://example.com/about"],
    images: [{ src: "/a.jpg", alt: "A van" }],
    canonical: "https://example.com/",
    h1Count: 1,
    noindex: false,
    htmlBytes: 40_000,
    faviconUrl: null,
    ogImageUrl: null,
    platformSignals: [],
    generator: null,
    ...overrides,
    auditSignals: overrides.auditSignals === undefined ? { ...NO_SIGNALS, ...signals } : overrides.auditSignals,
  };
}

export const ROBOTS_OK = "User-agent: *\nDisallow:\nSitemap: https://example.com/sitemap.xml\n";
