import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { topicPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { interactions, networkOf } from "@/lib/impact/calc";
import { impactPath } from "@/lib/impact/links";
import { reportTopicPath } from "@/lib/impact/page-links";
import { reportForPage } from "@/lib/impact/public-pages";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { signUpForPlan } from "@/lib/plans/features";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { ImpactBar, ImpactFoot, NOT_FOUND_METADATA, Preview, SHARE_PICTURE } from "./page-parts";
import { amount, Title } from "./parts";
import { barOf, inLanguage } from "./report-page";

import "./impact.css";
import "./pages.css";

/**
 * /impact/<project>/network: the report's RepGet Network posts under its
 * hashtag (design RepGet-Impact-Public-v11, networkPage): the same posts and
 * numbers as the report's Network section, so only what its owner approved.
 * A report without a hashtag has no such page.
 */

export async function topicMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  const report = open ? await reportForPage(slug) : null;
  if (!report?.topic) return NOT_FOUND_METADATA;
  const copy = IMPACT_PAGES_COPY[locale].topic;
  const values = { topic: report.topic, name: report.name };
  return {
    title: { absolute: format(copy.metaTitle, values) },
    description: format(copy.metaDescription, values),
    ...publicPageMetadata(reportTopicPath("en", report.slug), { locale: "en", openGraph: { siteName: "RepGet", type: "website", images: [report.coverUrl ? { url: report.coverUrl, alt: report.name } : SHARE_PICTURE] } }),
    // The same posts have their own pages, and the topic has its own on the Network: nothing here to find twice.
    robots: { index: false, follow: !preview },
  };
}

export async function TopicPage({ locale, slug }: { locale: Locale; slug: string }) {
  const { preview } = await requireImpact();
  const found = await reportForPage(slug);
  if (!found?.topic) notFound();
  const report = inLanguage(found, locale);
  const copy = IMPACT_PAGES_COPY[locale].topic;
  const words = IMPACT_COPY[locale];
  const reader = { copy: words, locale };
  const posts = networkOf(report.rows);
  return (
    <>
      {preview ? <Preview locale={locale} /> : null}
      <ImpactBar locale={locale} here="topic" report={await barOf(report, locale)} />
      <div className="rgi">
        <div className="wrap">
          {report.ownerOnly ? (
            <p className="preview" role="status">
              {words.ownerOnly}
            </p>
          ) : null}
          <div className="intro">
            <div className="over">{copy.eyebrow}</div>
            <h1>#{found.topic}</h1>
            <p>{format(report.sample ? copy.sample : copy.approved, { name: [report.name, report.subtitle].filter(Boolean).join(" • ") })}</p>
            <div className="actions">
              <Link className="dark" href={impactPath(locale, report.slug)}>
                {copy.report} ↗
              </Link>
              <Link className="cta" href={signUpForPlan("grow")} prefetch={false}>
                {copy.create}
              </Link>
            </div>
          </div>
          <div className="subgrid">
            <section className="topicPanel">
              <div className="line">
                <h2>{copy.posts}</h2>
                <Link href={topicPath(locale, found.topic)}>{copy.live} ↗</Link>
              </div>
              {posts.map((row) => (
                <div className="row" key={row.id}>
                  <div>
                    <small>
                      {row.publisher} · {words.relationships[row.relationship]}
                    </small>
                    <h3>
                      <Title row={row} />
                    </h3>
                    <small>{format(copy.numbers, { views: amount(reader, row.counts[0]), n: amount(reader, interactions([row])) })}</small>
                  </div>
                </div>
              ))}
              {posts.length ? null : <p>{copy.empty}</p>}
              <div className="actions">
                <Link className="btn" href={impactPath(locale, report.slug, "network")}>
                  {copy.explore} ↗
                </Link>
              </div>
            </section>
            <section className="topicPanel">
              <div className="over">{copy.activity}</div>
              <div className="sidecount">{amount(reader, interactions(posts))}</div>
              <small>{copy.interactions}</small>
              <p>{copy.counted}</p>
              <Link className="btn" href={impactPath(locale, report.slug, "external")}>
                {copy.external} ↗
              </Link>
            </section>
          </div>
          <ImpactFoot locale={locale}>
            {report.sample ? words.foot.snapshot : words.foot.live} · {report.date} · {report.reference}
          </ImpactFoot>
        </div>
      </div>
    </>
  );
}
