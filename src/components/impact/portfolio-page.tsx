import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

import { profilePath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { impactPath } from "@/lib/impact/links";
import { portfolioPath, samplePortfolioPath } from "@/lib/impact/page-links";
import { portfolio, PORTFOLIO_PAGE_SIZE, reportForPage, samplePortfolio, type Portfolio, type PortfolioProject } from "@/lib/impact/public-pages";
import { SAMPLE_BUSINESS } from "@/lib/impact/sample-report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { ArticleSection } from "./article-section";
import { absolute, ImpactBar, ImpactFoot, NOT_FOUND_METADATA, Preview, SHARE_PICTURE, StructuredData } from "./page-parts";

import "./impact.css";
import "./pages.css";

/**
 * /impact/portfolio/<handle>: one business's public campaign reports (design
 * RepGet-Impact-Public-v11, portfolio), and /impact/sample/portfolio with
 * the built-in sample. `handle` null is the sample. A business without a
 * public report has no portfolio: a 404, like an unknown one.
 */

export type PortfolioSearch = { page?: string | string[] };

const pageOf = (search: PortfolioSearch) => Math.max(1, Math.trunc(Number(search.page)) || 1);
const load = (handle: string | null, page: number) => (handle === null ? Promise.resolve(page === 1 ? samplePortfolio(SAMPLE_BUSINESS) : null) : portfolio(handle, page));

export async function portfolioMetadata(locale: Locale, handle: string | null, search: PortfolioSearch = {}): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  const page = pageOf(search);
  const found = open ? await load(handle, page) : null;
  if (!found?.projects.length) return NOT_FOUND_METADATA;
  const copy = IMPACT_PAGES_COPY[locale].portfolio;
  const cover = found.projects[0].coverUrl;
  const address = found.handle ? portfolioPath("en", found.handle, page) : samplePortfolioPath("en");
  return {
    title: { absolute: format(copy.metaTitle, { name: found.name }) },
    description: format(copy.metaDescription, { name: found.name }),
    ...publicPageMetadata(address, { locale: "en", openGraph: { siteName: "RepGet", type: "website", images: [cover ? { url: cover, alt: found.name } : SHARE_PICTURE] } }),
    ...(preview || found.projects.every((project) => project.sample) ? { robots: { index: false, follow: true } } : {}),
  };
}

function Project({ project, locale }: { project: PortfolioProject; locale: Locale }) {
  const copy = IMPACT_PAGES_COPY[locale].portfolio;
  const numbers: [string, number][] = [
    [copy.posts, project.posts],
    [copy.external, project.external],
    [copy.articles, project.articles],
  ];
  return (
    <section className="port">
      <div className={`hero${project.coverUrl ? " art" : ""}`} style={project.coverUrl ? ({ "--photo": `url("${project.coverUrl}")` } as CSSProperties) : undefined}>
        <small>{project.sample ? copy.sample : copy.cover}</small>
        {/* The name as a picture: the heading beside it is the real one. */}
        <div className="covername" aria-hidden="true">
          {project.name}
        </div>
      </div>
      <div>
        <div className="over">{project.featured ? copy.featured : copy.campaign}</div>
        <h2>{[project.name, project.subtitle].filter(Boolean).join(" • ")}</h2>
        <p>{project.preparedBy}</p>
        <div className="mini">
          {numbers.map(([label, value]) => (
            <div key={label}>
              <b>{formatNumber(value, locale)}</b>
              <small>{label}</small>
            </div>
          ))}
        </div>
        <div className="actions">
          <Link className="dark" href={impactPath(locale, project.slug)}>
            {copy.report} ↗
          </Link>
          <Link className="btn" href={impactPath(locale, project.slug, "sources")}>
            {copy.sources}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** The list for search engines: only real projects. */
function listData(found: Portfolio, handle: string) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: found.name,
    url: absolute(portfolioPath("en", handle)),
    mainEntity: { "@type": "ItemList", itemListElement: found.projects.filter((project) => !project.sample).map((project, index) => ({ "@type": "ListItem", position: index + 1, name: project.name, url: absolute(impactPath("en", project.slug)) })) },
  };
}

export async function PortfolioPage({ locale, handle, search = {} }: { locale: Locale; handle: string | null; search?: PortfolioSearch }) {
  const { preview } = await requireImpact();
  const page = pageOf(search);
  const found = await load(handle, page);
  if (!found?.projects.length) notFound();
  const copy = IMPACT_PAGES_COPY[locale].portfolio;
  const pages = Math.ceil(found.total / PORTFOLIO_PAGE_SIZE);
  const first = await reportForPage(found.projects[0].slug);
  const address = (to: number) => (found.handle ? portfolioPath(locale, found.handle, to) : samplePortfolioPath(locale));
  return (
    <>
      {found.handle && !preview ? <StructuredData data={listData(found, found.handle)} /> : null}
      {preview ? <Preview locale={locale} /> : null}
      <ImpactBar locale={locale} here="portfolio" report={first && { slug: first.slug, reference: first.reference, topic: first.topic, portfolio: address(1) }} />
      <div className="rgi">
        <div className="wrap">
          <div className="intro">
            <div className="over">{copy.eyebrow}</div>
            <h1>{found.name}</h1>
            <p>{found.handle ? (found.description ?? copy.intro) : copy.sampleIntro}</p>
            {found.handle ? (
              <p className="profilelink">
                <Link href={profilePath(locale, found.handle)}>{copy.profile} ↗</Link>
              </p>
            ) : null}
          </div>
          {found.projects.map((project) => (
            <Project key={project.slug} project={project} locale={locale} />
          ))}
          {pages > 1 ? (
            <nav className="pages" aria-label={copy.eyebrow}>
              {page > 1 ? (
                <Link className="btn" rel="prev" href={address(page - 1)}>
                  {copy.previous}
                </Link>
              ) : null}
              <small>{format(copy.page, { page, pages })}</small>
              {page < pages ? (
                <Link className="btn" rel="next" href={address(page + 1)}>
                  {copy.next}
                </Link>
              ) : null}
            </nav>
          ) : null}
          {found.coverage.length ? (
            <>
              <div className="intro coverage">
                <h2>{copy.coverage}</h2>
              </div>
              <ArticleSection sheet={{ copy: IMPACT_COPY[locale], locale, articles: found.coverage }} />
            </>
          ) : null}
          {found.projects.some((project) => project.sample) ? <p className="note">{format(IMPACT_COPY[locale].legend.sample, { name: found.projects.find((project) => project.sample)?.name ?? "" })}</p> : null}
          <ImpactFoot locale={locale} />
        </div>
      </div>
    </>
  );
}
