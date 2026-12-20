import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import type { Locale } from "@/lib/i18n/config";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { impactPath } from "@/lib/impact/links";
import { impactHomePath, reportTopicPath, verifyPath } from "@/lib/impact/page-links";
import { siteUrl } from "@/lib/site-url";

/** What RepGet Impact's public pages share around their content (docs/impact.md, "The public pages"). Server-rendered. */

/** A page that is closed, or whose project is private or unknown: nothing of it is in the head either. */
export const NOT_FOUND_METADATA: Metadata = { title: { absolute: "RepGet" }, robots: { index: false, follow: false } };

/** The picture a shared link shows for the pages that have no cover of their own. */
export const SHARE_PICTURE = { url: "/images/impact/share.jpg", width: 1200, height: 630, alt: "RepGet Impact" } as const;

export const absolute = (path: string) => `${siteUrl()}${path}`;

/** Facts for search engines. "<" is escaped, so a project's name cannot end the script element. */
export function StructuredData({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** An administrator looks at the pages before they open. */
export function Preview({ locale }: { locale: Locale }) {
  return (
    <div className="rgi">
      <div className="wrap">
        <p className="preview" role="status">
          {IMPACT_COPY[locale].preview}
        </p>
      </div>
    </div>
  );
}

/** The report the bar is about. `portfolio`: its address, when the report is in one. */
export type BarReport = { slug: string; reference: string; topic: string | null; portfolio: string | null };

/** The bar of pages (design .pathbar). It names only the pages this report has. */
export function ImpactBar({ locale, here, report }: { locale: Locale; here: "report" | "portfolio" | "topic" | "verify"; report: BarReport | null }) {
  const words = IMPACT_PAGES_COPY[locale].nav;
  const links: [key: string, label: string, href: string | null][] = [
    ["impact", words.impact, impactHomePath(locale)],
    ["report", words.report, report && impactPath(locale, report.slug)],
    ["portfolio", words.portfolio, report?.portfolio ?? null],
    ["topic", words.topic, report?.topic ? reportTopicPath(locale, report.slug) : null],
    ["verify", words.verify, verifyPath(locale, report?.reference)],
  ];
  return (
    <div className="rgi">
      <nav className="pathbar" aria-label={words.label}>
        {links.map(([key, label, href]) =>
          href ? (
            // A lookup is counted per visitor, so it is not made in advance.
            <Link key={key} href={href} prefetch={key === "verify" ? false : undefined} className={key === here ? "here" : undefined} aria-current={key === here ? "page" : undefined}>
              {label}
            </Link>
          ) : null,
        )}
      </nav>
    </div>
  );
}

/** The line at the end of each page (design footer). */
export function ImpactFoot({ locale, children }: { locale: Locale; children?: ReactNode }) {
  return (
    <div className="foot">
      <Link className="footnav" href={impactHomePath(locale)}>
        {IMPACT_PAGES_COPY[locale].bar.discover} ↗
      </Link>
      {children ? <span>{children}</span> : null}
      <b>RepGet Impact</b>
    </div>
  );
}
