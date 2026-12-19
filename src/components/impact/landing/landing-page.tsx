import "server-only";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { topicPath } from "@/lib/club/post-rules";
import { localePath, type Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { articlesOf, barWidth, externalOf, interactions, METRICS, socialOf, total, unique, type ReportRow } from "@/lib/impact/calc";
import { CHANNEL_LOOK, IMPACT_CHANNELS, type ImpactChannel, type ReportSection } from "@/lib/impact/config";
import { impactPath } from "@/lib/impact/links";
import { impactHomePath, reportTopicPath, SAMPLE_SLUG, samplePortfolioPath } from "@/lib/impact/page-links";
import { SAMPLE_REPORT, SAMPLE_STORY_URL } from "@/lib/impact/sample-report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { signUpForPlan, TRIAL_DAYS } from "@/lib/plans/features";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { absolute, NOT_FOUND_METADATA, Preview, SHARE_PICTURE, StructuredData } from "../page-parts";
import { amount } from "../parts";
import { Trend } from "../trend";
import { MetricSwitch, StepSwitch } from "./switches";

import "../impact.css";
import "./landing.css";

/**
 * /impact (docs/impact.md): what RepGet Impact is (design
 * RepGet-Impact-Public-v11, landing). The card, the steps and their numbers
 * are the built-in sample's, worked out by the report's own functions, and
 * every one leads to its place in the sample report. RepGet Impact is in the
 * paid plans, so both calls to action lead to their registration, not to the
 * free Network (Daniel, 20 Dec 2026).
 */

const START_HREF = signUpForPlan("grow");
/** The channels a report names; press articles and "other" are no channel, Google Business Profile is not in the design's row. */
const CHANNELS = IMPACT_CHANNELS.filter((channel) => !["article", "other", "google_business"].includes(channel));

export async function impactLandingMetadata(locale: Locale): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  if (!open) return NOT_FOUND_METADATA;
  const copy = IMPACT_PAGES_COPY[locale].landing;
  return {
    title: { absolute: copy.metaTitle },
    description: copy.metaDescription,
    ...publicPageMetadata("/impact", { locale, openGraph: { siteName: "RepGet", type: "website", images: [SHARE_PICTURE] } }),
    ...(preview ? { robots: { index: false, follow: true } } : {}),
  };
}

function Mark({ channel, size = 23 }: { channel: ImpactChannel; size?: number }) {
  if (channel === "network") return <Image className="lpMark" src="/images/repget-mark.png" alt="" width={size} height={size} />;
  return (
    <i style={{ background: CHANNEL_LOOK[channel].colour }} aria-hidden="true">
      {CHANNEL_LOOK[channel].symbol}
    </i>
  );
}

function Badge({ children }: { children: ReactNode }) {
  return (
    <div className="lpBadge">
      <Image src="/images/repget-mark.png" alt="" width={21} height={21} /> {children}
    </div>
  );
}

/** The design's twenty-five lines behind the card. */
const WAVES = Array.from({ length: 25 }, (_, i) => ({ d: `M-50 ${85 + i * 12} C280 ${410 + i * 7} 365 ${30 + i * 18} 785 255 S1300 ${520 - i * 15} 1650 ${105 + i * 12}`, opacity: (0.13 + i * 0.006).toFixed(3) }));

export async function ImpactLandingPage({ locale }: { locale: Locale }) {
  const { preview } = await requireImpact();
  const copy = IMPACT_PAGES_COPY[locale].landing;
  const report = IMPACT_COPY[locale];
  const show = (value: number | null) => amount({ copy: report, locale }, value);
  const section = (name: ReportSection) => impactPath(locale, SAMPLE_SLUG, name);

  const { rows, trend, name } = SAMPLE_REPORT;
  const social = socialOf(rows);
  const external = externalOf(rows);
  const articles = articlesOf(rows);
  const all = interactions(social) ?? 0;
  const outside = interactions(external) ?? 0;
  const insight = (text: string, link: string, href: string) => (
    <div className="lpInsight">
      <span>{text}</span>
      <Link href={href}>{link} ↗</Link>
    </div>
  );

  const metrics = [
    {
      name: copy.metrics.views,
      value: show(total(social, 0)),
      panel: (
        <>
          <div className="lpGraph">
            <Trend title={report.chart.title} locale={locale} points={trend} />
          </div>
          {insight(format(copy.insights.views, { posts: social.length, channels: unique(social.map((row) => row.channel)).length }), copy.insights.viewPosts, section("publications"))}
        </>
      ),
    },
    {
      name: copy.metrics.engagement,
      value: show(all),
      panel: (
        <>
          <div className="lpGraph lpBars">
            {METRICS.slice(1).map((metric, index) => (
              <div key={metric}>
                {report.metrics[metric]}
                <span>
                  <i style={{ width: `${barWidth(total(social, index + 1), all)}%` }} />
                </span>
                <b>{show(total(social, index + 1))}</b>
              </div>
            ))}
            <small>{format(copy.insights.external, { n: show(outside) })}</small>
          </div>
          {insight(format(copy.insights.engagement, { percent: Math.round((100 * outside) / all) }), copy.insights.viewContributors, section("external"))}
        </>
      ),
    },
    {
      name: copy.metrics.articles,
      value: show(articles.length),
      panel: (
        <>
          <div className="lpGraph lpPubs">
            {articles.map((row) => (
              <a key={row.id} href={row.url ?? undefined} target="_blank" rel="nofollow noopener noreferrer">
                {row.publisher} <span>↗</span>
              </a>
            ))}
          </div>
          {insight(format(copy.insights.articles, { count: articles.length }), copy.insights.viewCoverage, section("press"))}
        </>
      ),
    },
  ];

  const sources: { row: ReportRow; kind: string; href: string }[] = [
    { row: social[0], kind: copy.how.kinds.owned, href: section("publications") },
    { row: external[0], kind: copy.how.kinds.external, href: section("external") },
    { row: articles[0], kind: copy.how.kinds.article, href: section("press") },
  ];
  const panels: ReactNode[] = [
    <div key="sources">
      <div className="lpSampleHead">
        {name} <span>{copy.how.sources}</span>
      </div>
      {sources.map(({ row, kind, href }) => (
        <Link className="lpRow" key={row.id} href={href}>
          <Mark channel={row.channel} size={28} />
          <span>
            {row.publisher}
            <small>
              {kind} · {row.channel === "article" ? copy.how.publisher : CHANNEL_LOOK[row.channel].name}
            </small>
          </span>
          ↗
        </Link>
      ))}
    </div>,
    <div key="engagement">
      <div className="lpSampleHead">
        {copy.how.engagement} <span>{copy.sampleData}</span>
      </div>
      <strong>{show(all)}</strong> {copy.how.interactions}
      <div className="lpSplit">
        <div style={{ width: `${barWidth(all - outside, all)}%` }} />
      </div>
      <p>
        {copy.how.own} <b>{show(all - outside)}</b>
      </p>
      <p>
        {copy.how.others} <b>{show(outside)}</b>
      </p>
      <Link className="lpText" href={section("external")}>
        {copy.how.explore} ↗
      </Link>
    </div>,
    <div key="coverage">
      <div className="lpSampleHead">
        {copy.metrics.articles} <span>{format(copy.how.sourcesCount, { count: articles.length })}</span>
      </div>
      {articles.slice(0, 3).map((row) => (
        <a className="lpRow" key={row.id} href={row.url ?? undefined} target="_blank" rel="nofollow noopener noreferrer">
          <span>
            {row.publisher}
            <small>{row.title}</small>
          </span>
          ↗
        </a>
      ))}
      <Link className="lpText" href={section("sources")}>
        {copy.how.calculated} ↗
      </Link>
    </div>,
  ];

  const questions = copy.faq.items.map((item) => ({ q: item.q, a: format(item.a, { days: TRIAL_DAYS }) }));
  // On a phone the heading is sized so that its longest line still fits: some languages need more letters than the design's English.
  const longest = Math.max(copy.title.lines[0].length, `${copy.title.lines[1]} ${copy.title.accent}`.length);
  const [beforeTopic, afterTopic] = copy.network.text.split("{topic}");

  return (
    <div className="lp">
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "RepGet", item: absolute(localePath(locale, "/")) },
                { "@type": "ListItem", position: 2, name: "RepGet Impact", item: absolute(impactHomePath(locale)) },
              ],
            },
            { "@type": "FAQPage", inLanguage: locale, mainEntity: questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
          ],
        }}
      />
      {preview ? <Preview locale={locale} /> : null}
      <div className="lpSky">
        <div className="lpIntro">
          <Badge>RepGet Impact</Badge>
          <h1 style={{ "--fit": Math.max(0.7, Math.min(1, 17 / longest)).toFixed(2) } as CSSProperties}>
            {copy.title.lines[0]}
            <br />
            {copy.title.lines[1]} <em>{copy.title.accent}</em>
          </h1>
          <p>{copy.intro}</p>
          <div className="lpButtons">
            <Link className="cta" href={START_HREF} prefetch={false}>
              {copy.start} &nbsp; →
            </Link>
            <Link href={impactPath(locale, SAMPLE_SLUG)}>
              {copy.sample} &nbsp; ↗
            </Link>
          </div>
        </div>
        <div className="lpStage">
          <svg className="lpWave" viewBox="0 0 1600 500" preserveAspectRatio="none" aria-hidden="true">
            {WAVES.map((wave) => (
              <path key={wave.d} d={wave.d} stroke="#ff7535" strokeOpacity={wave.opacity} fill="none" />
            ))}
          </svg>
          <Link className="lpPol lpLeft" href={section("publications")}>
            <span className="shotTag">{copy.left.tag}</span>
            <span className="shotText">
              {copy.left.title}
              <small>{copy.left.link} ↗</small>
            </span>
          </Link>
          <a className="lpPol lpRight" href={SAMPLE_STORY_URL} target="_blank" rel="noopener">
            <span className="shotTag">{copy.right.tag}</span>
            <span className="shotText">
              {name}
              <small>{copy.right.link} ↗</small>
            </span>
          </a>
          <div className="lpBoard">
            <div className="lpBar">
              <div className="lpThumb">
                <Image src="/images/repget-mark.png" alt="" width={30} height={30} />
              </div>
              <div>
                {name}
                <small>Image Studio × Dumitru Culiuc</small>
              </div>
              <span>{copy.sampleData}</span>
            </div>
            <MetricSwitch label={copy.metrics.label} metrics={metrics} />
          </div>
        </div>
      </div>

      <ul className="lpChannels" aria-label={copy.channels}>
        {CHANNELS.map((channel) => (
          <li key={channel}>
            <Mark channel={channel} /> {CHANNEL_LOOK[channel].name}
          </li>
        ))}
      </ul>

      <div className="lpHow">
        <div className="lpWrap">
          <div className="lpKicker">{copy.how.kicker}</div>
          <h2>{copy.how.title}</h2>
          <StepSwitch steps={copy.how.steps.map((step, index) => ({ ...step, panel: panels[index] }))} />
        </div>
      </div>

      <div className="lpWrap lpFeature">
        <div className="lpPoster">
          <div>{copy.network.place}</div>
          <strong>{name}</strong>
        </div>
        <div>
          <Badge>RepGet Network</Badge>
          <h2>{copy.network.title}</h2>
          <p>
            {beforeTopic}
            <b>#{SAMPLE_REPORT.topic}</b>
            {afterTopic}
          </p>
          <p>{copy.network.invite}</p>
          <div className="lpButtons">
            <Link className="cta" href={topicPath(locale, SAMPLE_REPORT.topic ?? name)}>
              {copy.network.discover} ↗
            </Link>
            <Link href={reportTopicPath(locale, SAMPLE_SLUG)}>{copy.network.preview}</Link>
          </div>
        </div>
      </div>

      <div className="lpFaq">
        <div className="lpKicker">{copy.faq.kicker}</div>
        <h2>{copy.faq.title}</h2>
        {questions.map(({ q, a }) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
        <Link className="lpText" href={samplePortfolioPath(locale)}>
          {copy.faq.portfolio} ↗
        </Link>
      </div>

      <div className="lpEnd">
        <h2>{copy.end.title}</h2>
        <div className="lpButtons">
          <Link className="cta" href={START_HREF} prefetch={false}>
            {copy.end.join} &nbsp; →
          </Link>
          <Link href={impactPath(locale, SAMPLE_SLUG)}>{copy.end.sample}</Link>
        </div>
      </div>
    </div>
  );
}
