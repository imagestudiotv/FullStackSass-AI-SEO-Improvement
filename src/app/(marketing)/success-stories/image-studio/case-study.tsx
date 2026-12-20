import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { BlogYouTube } from "@/components/blog-blocks/blog-youtube";
import { homePath } from "@/lib/blog/locale";
import { jsonLdScript } from "@/lib/blog/shared";
import { YOUTUBE_WORDS, youTubePoster } from "@/lib/blog/youtube";
import { profilePath } from "@/lib/club/links";
import { CASE_STUDY_UPDATES_COPY } from "@/lib/i18n/case-study-updates";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber, intlTag } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { CASE_STUDY_COPY, CASE_STUDY_PATH, caseStudyReport, DEFAULT_REPORT, IMAGE_STUDIO, type CaseStudyCopy } from "@/lib/marketing/case-study-image-studio";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { siteUrl } from "@/lib/site-url";
import { breadcrumbList, organizationRef } from "@/lib/structured-data";
import { withCopy, type LocaleCopy } from "@/lib/success-stories/image-studio-copy";
import { imageStudioDefaults, placeFigures, type OctoberFigure } from "@/lib/success-stories/image-studio-defaults";
import { fallbackLang, inLocale, paragraphs, type ImageStudioStory, type MonthlyUpdate } from "@/lib/success-stories/image-studio-fields";
import { TRIAL_DAYS } from "@/lib/plans/features";
import { cn } from "@/lib/utils";

import styles from "./case-study.module.css";
import { InlineText, plainText } from "./inline-text";
import { StoryLink } from "./story-link";

/**
 * The Image Studio case study, in every language (lib/marketing/
 * case-study-image-studio.ts holds the numbers and the words): /success-stories/
 * image-studio and /it/success-stories/image-studio and the rest render this.
 *
 * The client's design of 2026-12-16: the business card, the performance
 * report, then the story beside its menu. Every figure of the latest report is
 * worked out from its numbers (caseStudyReport), and so is whether the page
 * may speak of growth. The October reading - the starting point, the work, the
 * weekly chart, the owner's words - is kept whole under "Original report and published content".
 *
 * What the owner edits in Admin -> Success stories -> Image Studio
 * (lib/success-stories/image-studio-fields.ts; client, 2026-12-08) comes in as
 * `story`: the search report's numbers, the headline figures (placeFigures
 * says where each one goes), the "updated" and "next update" dates, the monthly updates, which join the
 * growth journal, and the page's text. Without it (tests, a build without a
 * database) the page shows what is written in code.
 *
 * Readable without JavaScript: the before/after tabs are radio buttons, and
 * the questions and the original report are native <details>.
 */

const DAY = 24 * 60 * 60 * 1000;
/** Image Studio's logo, as its success story card shows it (lib/success-stories/stories.ts): 128x128. */
const IMAGE_STUDIO_LOGO = "/images/testimonials/image-studio.webp";
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function dates(locale: Locale) {
  // The first of the month is "1er" in French and "1°" in Italian; Intl writes "1".
  const first = (iso: string, text: string) =>
    utc(iso).getUTCDate() !== 1 ? text : locale === "fr" ? text.replace(/^1(?=\D)/, "1er") : locale === "it" ? text.replace(/^1(?=\D)/, "1°") : text;
  const as = (options: Intl.DateTimeFormatOptions) => (iso: string) => first(iso, formatDate(utc(iso), locale, { ...options, timeZone: "UTC" }));
  return {
    /** 1 October 2026 */
    long: as({ day: "numeric", month: "long", year: "numeric" }),
    /** 1 October */
    dayMonth: as({ day: "numeric", month: "long" }),
    /** 1 Oct */
    short: as({ day: "numeric", month: "short" }),
    /** The chart's labels, on two lines: "5" over "Oct". */
    day: (iso: string) => formatDate(utc(iso), locale, { day: "numeric", timeZone: "UTC" }),
    month: (iso: string) => formatDate(utc(iso), locale, { month: "short", timeZone: "UTC" }),
    /** October 2026 */
    monthYear: (iso: string) => formatDate(utc(iso), locale, { month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

/** Steps the axis can count in: at most four lines above zero, whatever the numbers grow to. */
const STEPS = [10, 20, 25, 40, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

/**
 * The chart, to scale: the axis runs to the step above the best week; a week
 * that began on or after RepGet's first day is highlighted, and the first
 * day is marked where it falls inside its week.
 */
export function clicksChart() {
  const weeks = IMAGE_STUDIO.weeks;
  const top = Math.max(...weeks.map((week) => week.clicks));
  const step = STEPS.find((candidate) => Math.ceil(top / candidate) <= 4) ?? STEPS[STEPS.length - 1];
  const axisMax = Math.ceil(top / step) * step;
  const started = utc(IMAGE_STUDIO.started).getTime();
  const startIndex = weeks.findIndex((week) => started >= utc(week.start).getTime() && started < utc(week.start).getTime() + 7 * DAY);
  const startDay = startIndex >= 0 ? (started - utc(weeks[startIndex].start).getTime()) / DAY : 0;
  const before = weeks.filter((week) => utc(week.start).getTime() + 7 * DAY <= started);
  return {
    axisMax,
    ticks: Array.from({ length: axisMax / step }, (_, index) => (index + 1) * step),
    startAt: startIndex >= 0 ? ((startIndex + startDay / 7) / weeks.length) * 100 : null,
    bars: weeks.map((week, index) => ({
      ...week,
      height: (week.clicks / axisMax) * 100,
      after: utc(week.start).getTime() >= started,
      // The month under its first week only, so narrow columns are not crowded.
      newMonth: index === 0 || utc(week.start).getUTCMonth() !== utc(weeks[index - 1].start).getUTCMonth(),
    })),
    /** The last day the bars cover: the last week's Sunday. */
    end: new Date(utc(weeks[weeks.length - 1].start).getTime() + 6 * DAY).toISOString().slice(0, 10),
    min: Math.min(...before.map((week) => week.clicks)),
    max: Math.max(...before.map((week) => week.clicks)),
  };
}

/** `changes`: the page text changed in the admin for this language (image-studio-copy.ts). */
export function caseStudyMetadata(locale: Locale, changes?: LocaleCopy): Metadata {
  const c = withCopy(CASE_STUDY_COPY[locale], changes);
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    ...publicPageMetadata(CASE_STUDY_PATH, { locale, openGraph: { type: "article" } }),
  };
}

/** The design's arrow after a link's words: decoration. */
const Arrow = ({ down = false }: { down?: boolean }) => <span aria-hidden="true"> {down ? "↓" : "↗"}</span>;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const later = (a: string, b: string) => (a > b ? a : b);

/** Numbers in the page's language: 665 · 56.8K · 2.34× · 134% · +134%. */
function numbers(locale: Locale) {
  const tag = intlTag(locale);
  return {
    n: (value: number) => formatNumber(value, locale),
    // British English writes "56.8k"; the design's is the usual "56.8K".
    compact: (value: number) => value.toLocaleString(locale === "en" ? "en-US" : tag, { notation: "compact", maximumFractionDigits: 1 }),
    times: (value: number) => `${value.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`,
    percent: (value: number, digits = 0) => value.toLocaleString(tag, { style: "percent", maximumFractionDigits: digits }),
    plus: (value: number) => value.toLocaleString(tag, { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }),
  };
}

export function CaseStudyPage({
  locale,
  story,
  preview = false,
}: {
  locale: Locale;
  /** From the database (lib/success-stories/image-studio-read.ts); none: the page as written in code. */
  story?: ImageStudioStory;
  /** The admin preview: draft updates are shown, marked as drafts. */
  preview?: boolean;
}) {
  // The text written in code, with what the owner changed in the admin on top (Daniel, 2026-12-11).
  const c = withCopy(CASE_STUDY_COPY[locale], story?.copy?.[locale]);
  const st = c.story;
  const u = CASE_STUDY_UPDATES_COPY[locale];
  const t = getMessages(locale);
  const newTab = t.home.opensInNewTab;
  const d = dates(locale);
  const { n, compact, times, percent, plus } = numbers(locale);
  const s = IMAGE_STUDIO;
  const latest = story?.report ?? DEFAULT_REPORT;
  const report = caseStudyReport(latest);
  const days = latest.days;
  // Its place in the growth journal.
  const reportMonth = latest.published.slice(0, 7);
  const heroAccent = report.grew ? st.heroAccent : st.neutral.heroAccent;
  const month = d.monthYear(s.started);

  const settings = story?.settings ?? imageStudioDefaults();
  const updates = (story?.updates ?? []).filter((update) => preview || update.published);
  // "What comes next" is the October plan ("On 1 November, the first full month..."): once a month has been reported, it is out of date.
  const reported = (story?.updates ?? []).some((update) => update.published);
  const placed = placeFigures(settings);
  // Never older than the report on the page, whatever the admin's date says.
  const updatedOn = later(settings.updatedOn, latest.published);
  const nextUpdate = settings.nextUpdate && settings.nextUpdate > updatedOn ? settings.nextUpdate : null;
  const updatedLine = nextUpdate
    ? format(c.updated, { date: d.long(updatedOn), next: d.long(nextUpdate) })
    : format(u.updatedOnly, { date: d.long(updatedOn) });

  const facts = {
    live: n(s.liveArticles.length),
    planned: n(s.dayOne.plannedArticles),
    written: n(s.writtenArticles),
    keywords: n(s.dayOne.keywords),
    questions: n(s.aiQuestions),
    checks: n(s.aiChecks),
    from: d.dayMonth(s.baselineFrom),
    to: d.long(s.baselineTo),
    weekClicks: n(s.baseline.clicks),
    weekImpressions: n(s.baseline.impressions),
    days: n(days),
    clicksUp: plus(report.clicks.increase),
    impressionsUp: plus(report.impressions.increase),
    updated: d.long(updatedOn),
    next: nextUpdate ? d.long(nextUpdate) : "",
  };
  const faq = c.faq
    // With no next update set, a question about its date has no answer.
    .filter((item) => nextUpdate || !`${item.q} ${item.a}`.includes("{next}"))
    .map((item) => ({ q: format(item.q, facts), a: format(item.a, facts) }));

  const site = siteUrl();
  const path = localePath(locale, CASE_STUDY_PATH);
  const signUp = localePath(locale, "/sign-up");
  const trail = [
    { name: t.successStories.eyebrow, path: localePath(locale, "/success-stories") },
    { name: "Image Studio", path },
  ];
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: `${st.heroTitle} ${heroAccent}`,
      alternativeHeadline: c.title,
      description: c.metaDescription,
      image: { "@type": "ImageObject", url: `${site}${s.banner.src}`, width: s.banner.width, height: s.banner.height },
      inLanguage: locale,
      url: `${site}${path}`,
      mainEntityOfPage: `${site}${path}`,
      datePublished: s.published,
      dateModified: updatedOn,
      author: organizationRef(site),
      publisher: organizationRef(site),
      // With its logo, the one the testimonials show (Ahrefs, 2026-12-08: an Organization with no logo).
      about: { "@type": "Organization", name: "Image Studio", url: s.site, logo: { "@type": "ImageObject", url: `${site}${IMAGE_STUDIO_LOGO}`, width: 128, height: 128 } },
    },
    breadcrumbList(site, trail),
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: plainText(item.a) } })),
    },
    // Google needs the upload date: no video data until it is known (IMAGE_STUDIO.video).
    ...(s.video.uploadDate
      ? [
          {
            "@context": "https://schema.org",
            "@type": "VideoObject",
            name: st.videoName,
            description: st.videoText,
            thumbnailUrl: youTubePoster(s.video.id),
            uploadDate: s.video.uploadDate,
            embedUrl: `https://www.youtube-nocookie.com/embed/${s.video.id}`,
          },
        ]
      : []),
  ];

  const menu = [
    { to: "results", number: "01", words: st.menu.results },
    { to: "video", number: "02", words: st.menu.video },
    { to: "business", number: null, words: st.menu.business },
    { to: "strategy", number: "03", words: st.menu.strategy },
    { to: "journal", number: "04", words: st.menu.journal },
    { to: "evidence", number: "05", words: st.menu.evidence },
    { to: "faq", number: "06", words: st.menu.faq },
  ];

  const compared = [
    { key: "clicks", figures: report.clicks, panel: styles.panelClicks },
    { key: "impressions", figures: report.impressions, panel: styles.panelImpressions },
  ];

  const strategy: { step: "audit" | "research" | "plan" | "create" | "monitor"; value: string }[] = [
    { step: "audit", value: `${n(latest.auditScore)}/${n(100)}` },
    { step: "research", value: placed.october.keywords ?? n(s.dayOne.keywords) },
    { step: "plan", value: placed.october.planned ?? n(s.plannedArticles) },
    { step: "create", value: placed.october.written ?? n(s.writtenArticles) },
    { step: "monitor", value: placed.october.ai ?? n(s.aiQuestions) },
  ];

  // The journal after October: the months the owner wrote about and the latest report, oldest first.
  const months: { month: string; update: MonthlyUpdate | null }[] = updates.map((update) => ({ month: update.month, update }));
  if (!months.some((entry) => entry.month === reportMonth)) months.push({ month: reportMonth, update: null });
  months.sort((a, b) => a.month.localeCompare(b.month));

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        // Our own constants and the admin's text, escaped like every blog page's.
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      <section id="business" tabIndex={-1} aria-label={st.businessEyebrow} className={styles.opening}>
        <div className={styles.wrap}>
          <div className={styles.business}>
            <div className={styles.banner}>
              {/* The largest element above the fold. sizes: the screen less the page's and the card's padding. */}
              <Image
                src={s.banner.src}
                alt={st.bannerAlt}
                width={s.banner.width}
                height={s.banner.height}
                sizes="(max-width: 850px) calc(100vw - 98px), (max-width: 1120px) calc(100vw - 126px), 994px"
                preload
                fetchPriority="high"
              />
              {/* The studio's wordmark; its name follows as text. */}
              <div className={styles.wordmark} aria-hidden="true">
                IMAGE<b>STUDIO</b>
                <small>PHOTOGRAPHY &amp; FILM</small>
              </div>
              <span className={styles.location}>{st.location}</span>
            </div>
            <div>
              <p className={styles.eyebrow}>01 / {st.businessEyebrow}</p>
              <p className={styles.businessName}>Image Studio</p>
              <p className={styles.businessText}>{st.businessText}</p>
              <div className={styles.businessLinks}>
                <a className={styles.website} href={s.site} target="_blank" rel="noopener">
                  {st.visitWebsite}
                  <Arrow />
                  <span className="sr-only"> {newTab}</span>
                </a>
                <Link prefetch={false} className={styles.profile} href={profilePath(locale, s.networkHandle)}>
                  {st.businessProfile}
                  <Arrow />
                </Link>
              </div>
            </div>
            <dl className={styles.facts}>
              {[
                { label: st.industryLabel, value: st.industry },
                { label: st.journeyLabel, value: capital(format(st.journey, { month })) },
                { label: st.platformLabel, value: s.platform },
              ].map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <header className={styles.hero}>
        <div className={styles.wrap}>
          <nav aria-label={t.app.editor.breadcrumbLabel} className={styles.crumb}>
            <Link href={trail[0].path}>{trail[0].name}</Link>
            <span aria-hidden="true"> / </span>
            <span aria-current="page">Image Studio</span>
          </nav>
          <div className={styles.heroGrid}>
            <div>
              <p className={styles.eyebrow}>{st.heroEyebrow}</p>
              <h1>
                {st.heroTitle} <em>{heroAccent}</em>
              </h1>
              <p className={styles.lead}>{report.doubled ? st.heroText : st.neutral.heroText}</p>
              <div className={styles.actions}>
                <StoryLink to="results" className={styles.btn}>
                  {st.explore}
                  <Arrow down />
                </StoryLink>
                <a className={styles.textLink} href={s.site} target="_blank" rel="noopener">
                  {st.visitStudio}
                  <Arrow />
                  <span className="sr-only"> {newTab}</span>
                </a>
              </div>
              <p className={styles.note}>{format(st.heroNote, { month })}</p>
            </div>
            <div className={styles.proof}>
              <div className={styles.proofTop}>
                <span>{st.reportLabel}</span>
                <span className={styles.tag}>{st.ongoing}</span>
              </div>
              <p className={cn(styles.heroNumber, report.clicks.grew && styles.green)}>{times(report.clicks.multiple)}</p>
              <p className={styles.proofLabel}>{report.doubled ? st.moreClicks : st.neutral.moreClicks}</p>
              <div className={styles.miniChart}>
                <div>
                  <i style={{ height: `${report.clicks.share.toFixed(1)}%` }} />
                  <small>{st.baseline}</small>
                </div>
                <div>
                  <i style={{ height: `${report.clicks.latestShare.toFixed(1)}%` }} />
                  <small>{st.latest}</small>
                </div>
              </div>
              <dl className={styles.proofMetrics}>
                <div>
                  <dt>{st.clicks}</dt>
                  <dd className={cn(report.clicks.grew && styles.green)}>{plus(report.clicks.increase)}</dd>
                </div>
                <div>
                  <dt>{st.impressions}</dt>
                  <dd className={cn(report.impressions.grew && styles.green)}>{plus(report.impressions.increase)}</dd>
                </div>
              </dl>
              <p className={styles.note}>
                {format(st.reportSource, { days })}
                <br />
                {format(st.reportPublished, { date: d.long(latest.published) })}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className={cn(styles.wrap, styles.editorial)}>
        <aside className={styles.aside}>
          <nav aria-label={st.menuTitle}>
            <p className={styles.eyebrow} aria-hidden="true">
              {st.menuTitle}
            </p>
            <ul className={styles.menu}>
              {menu.map((item) => (
                <li key={item.to}>
                  <StoryLink to={item.to}>
                    {item.number ? <span>{item.number}</span> : null}
                    {item.words}
                    {item.number ? null : <span aria-hidden="true"> ↑</span>}
                  </StoryLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.asideCta}>
            <b>{st.motto}</b>
            <p className={styles.text}>{st.menuCta}</p>
            <Link prefetch={false} className={styles.btn} href={signUp}>
              {c.ctaPrimary}
              <Arrow />
            </Link>
          </div>
        </aside>

        <article className="min-w-0">
          <Section id="results" eyebrow={`01 / ${st.resultsEyebrow}`} title={report.grew ? st.resultsTitle : st.neutral.resultsTitle} text={format(st.resultsText, { days })} tag={st.resultsTag}>
            <dl className={styles.four}>
              {[
                { label: st.clicks, value: n(report.clicks.latest), change: report.clicks },
                { label: st.impressions, value: compact(report.impressions.latest), change: report.impressions },
                { label: st.position, value: n(report.position), change: null },
                { label: st.ctr, value: percent(report.ctr, 1), change: null },
              ].map((figure) => (
                <div key={figure.label}>
                  <dt>{figure.label}</dt>
                  <dd className={styles.figure}>{figure.value}</dd>
                  {figure.change ? (
                    <dd className={cn(styles.up, figure.change.grew && styles.green)}>
                      {figure.change.grew ? `↑ ${percent(figure.change.increase)}` : plus(figure.change.increase)}
                    </dd>
                  ) : null}
                </div>
              ))}
            </dl>
            {/* Headline figures the owner added or renamed in Admin. */}
            {placed.own.length > 0 ? (
              <dl className={styles.four}>
                {placed.own.map((figure, index) => (
                  <div key={index}>
                    <dt lang={fallbackLang(figure.label, locale)}>{inLocale(figure.label, locale)}</dt>
                    <dd className={styles.figure}>{figure.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <fieldset className={styles.compare}>
              <legend>
                <h3>{st.compareTitle}</h3>
              </legend>
              <input type="radio" name="case-study-metric" id="metric-clicks" defaultChecked className={cn(styles.metricInput, styles.pickClicks)} />
              <input type="radio" name="case-study-metric" id="metric-impressions" className={cn(styles.metricInput, styles.pickImpressions)} />
              <div className={styles.tabs}>
                <label htmlFor="metric-clicks" className={styles.tabClicks}>
                  {st.clicks}
                </label>
                <label htmlFor="metric-impressions" className={styles.tabImpressions}>
                  {st.impressions}
                </label>
              </div>
              {compared.map((metric) => (
                <div key={metric.key} data-metric={metric.key} className={metric.panel}>
                  <p className={styles.barLabel}>
                    <span>{st.compareBaseline}</span>
                    <b>{n(metric.figures.baseline)}</b>
                  </p>
                  <div aria-hidden="true" className={styles.bar} style={{ width: `${metric.figures.share.toFixed(1)}%` }} />
                  <p className={styles.barLabel}>
                    <span>{format(st.compareLatest, { days })}</span>
                    <b>{n(metric.figures.latest)}</b>
                  </p>
                  <div aria-hidden="true" className={cn(styles.bar, styles.barLatest)} style={{ width: `${metric.figures.latestShare.toFixed(1)}%` }} />
                </div>
              ))}
              <p className={styles.note}>{st.compareNote}</p>
            </fieldset>
          </Section>

          <Section id="video" eyebrow={`02 / ${st.videoEyebrow}`} title={st.videoTitle}>
            <p className={styles.note}>{st.videoText}</p>
            <BlogYouTube
              video={{ id: s.video.id, start: null }}
              playLabel={format(YOUTUBE_WORDS[locale].playNamed, { title: st.videoName })}
              frameTitle={st.videoName}
              lang={locale}
              className={styles.video}
            />
            <p className={styles.videoLink}>
              <a href={`https://www.youtube.com/watch?v=${s.video.id}`} target="_blank" rel="noopener">
                {st.videoLink}
                <Arrow />
                <span className="sr-only"> {newTab}</span>
              </a>
            </p>
          </Section>

          <Section id="strategy" eyebrow={`03 / ${st.strategyEyebrow}`} title={report.grew ? st.strategyTitle : st.neutral.strategyTitle} text={st.strategyText}>
            {strategy.map(({ step, value }, index) => (
              <div key={step} data-step={step} className={styles.feature}>
                <p className={styles.featureTag}>
                  0{index + 1} · {st[step].tag}
                </p>
                <h3>{st[step].title}</h3>
                <p className={styles.big}>{value}</p>
                <p className={styles.featureText}>{st[step].text}</p>
              </div>
            ))}
            <div className={styles.feature}>
              <p className={styles.featureTag}>{st.motto}</p>
              <h3>{st.strategyCta}</h3>
              <Link className={styles.btn} href={homePath(locale)}>
                {st.strategyLink}
                <Arrow />
              </Link>
            </div>
          </Section>

          <Section id="journal" eyebrow={`04 / ${st.journalEyebrow}`} title={st.journalTitle}>
            <div className={styles.two}>
              <ol className={styles.timeline}>
                <Event when={d.long(s.started)} title={st.begins.title}>
                  <p className={styles.text}>{st.begins.text}</p>
                </Event>
                <Event when={d.long(s.writtenTo)} title={st.engine.title}>
                  <p className={styles.text}>{format(st.engine.text, { written: n(s.writtenArticles) })}</p>
                </Event>
                {months.map((entry) => (
                  <MonthEvent
                    key={entry.month}
                    month={entry.month}
                    update={entry.update}
                    // The month of the latest report: its date, its increase and its line.
                    report={
                      entry.month === reportMonth
                        ? {
                            when: d.long(latest.published),
                            title: report.doubled ? st.doubled.title : st.neutral.reportTitle,
                            figure: plus(report.clicks.increase),
                            grew: report.clicks.grew,
                            text: report.impressions.grew
                              ? format(st.doubled.text, { impressions: percent(report.impressions.increase) })
                              : format(st.neutral.reportText, { impressions: plus(report.impressions.increase) }),
                          }
                        : null
                    }
                    monthName={d.monthYear(`${entry.month}-01`)}
                    locale={locale}
                    words={{ more: st.readUpdate, figures: u.figuresLabel, newTab }}
                  />
                ))}
              </ol>
              <div className={styles.box}>
                <span className={styles.tag}>{st.latestTag}</span>
                <h3 className={styles.boxTitle}>{st.latestTitle}</h3>
                <p className={styles.text}>{st.latestText}</p>
                <p className={styles.note}>{updatedLine}</p>
                <StoryLink to="original-report" className={cn(styles.btn, styles.outline)}>
                  {st.latestLink}
                  <Arrow down />
                </StoryLink>
              </div>
            </div>
          </Section>

          <Section id="evidence" eyebrow={`05 / ${st.evidenceEyebrow}`} title={st.evidenceTitle}>
            <details open className={styles.evidence}>
              <summary>{st.dataTitle}</summary>
              <div className={styles.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{st.dataMetric}</th>
                      <th scope="col">{st.dataBaseline}</th>
                      <th scope="col">{st.dataLatest}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">{st.dataClicks}</th>
                      <td>{n(report.clicks.baseline)}</td>
                      <td>{n(report.clicks.latest)}</td>
                    </tr>
                    <tr>
                      <th scope="row">{st.dataImpressions}</th>
                      <td>{n(report.impressions.baseline)}</td>
                      <td>{n(report.impressions.latest)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className={styles.text}>{format(st.dataNote, { days })}</p>
            </details>
            <details className={styles.evidence}>
              <summary>{st.originalTitle}</summary>
              <OriginalReport locale={locale} c={c} figures={placed.october} auditScore={latest.auditScore} reported={reported} newTab={newTab} />
            </details>
            <details className={styles.evidence}>
              <summary>{st.ownershipTitle}</summary>
              <p className={styles.text}>{st.ownershipText}</p>
            </details>
          </Section>

          <Section id="faq" eyebrow={`06 / ${st.faqEyebrow}`} title={c.faqTitle}>
            <p className={styles.note}>{st.faqText}</p>
            <div className={cn(styles.faq, styles.links)}>
              {faq.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>
                    <InlineText text={item.a} locale={locale} newTab={newTab} />
                  </p>
                </details>
              ))}
            </div>
          </Section>

          <section aria-labelledby="cta-title" className={styles.ctaSection}>
            <div className={styles.cta}>
              <p className={styles.eyebrow}>{st.motto}</p>
              <h2 id="cta-title">{c.ctaTitle}</h2>
              <p>{c.ctaBody}</p>
              <Link prefetch={false} className={styles.btn} href={signUp}>
                {c.ctaPrimary}
                <Arrow />
              </Link>
              <p className={styles.ctaNote}>{format(st.ctaNote, { trial: TRIAL_DAYS })}</p>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}

/** One numbered part of the story: its small line, heading and, at the top, its text and tag. */
function Section({ id, eyebrow, title, text, tag, children }: { id: string; eyebrow: string; title: string; text?: string; tag?: string; children: ReactNode }) {
  const heading = (
    <>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={`${id}-title`}>{title}</h2>
      {text ? <p className={styles.text}>{text}</p> : null}
    </>
  );
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={styles.section}>
      {tag ? (
        <div className={styles.sectionHead}>
          <div>{heading}</div>
          <span className={styles.tag}>{tag}</span>
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}

/** One dated entry of the growth journal. */
function Event({
  when,
  title,
  titleLang,
  draft = false,
  month,
  children,
}: {
  when: string;
  title: string;
  titleLang?: string;
  /** The admin preview's marker on an update that is not public yet. */
  draft?: boolean;
  /** data-month, for the tests. */
  month?: string;
  children: ReactNode;
}) {
  return (
    <li data-month={month} className={styles.event}>
      <p className={styles.when}>
        {when}
        {draft ? <span className={styles.draft}>Draft - not on the public page</span> : null}
      </p>
      <h3 lang={titleLang}>{title}</h3>
      {children}
    </li>
  );
}

/**
 * A month in the journal: the owner's update, the latest report, or both in
 * one entry. His own first figure is the large one, else the report's
 * increase. The report's line, or an update's first paragraph, stays in view;
 * the rest of a long update opens under it, so the timeline keeps its shape.
 */
function MonthEvent({
  month,
  update,
  report,
  monthName,
  locale,
  words,
}: {
  month: string;
  update: MonthlyUpdate | null;
  report: { when: string; title: string; figure: string; grew: boolean; text: string } | null;
  monthName: string;
  locale: Locale;
  words: { more: string; figures: string; newTab: string };
}) {
  const title = update ? inLocale(update.title, locale) : (report?.title ?? "");
  const body = update ? paragraphs(withoutTitle(inLocale(update.body, locale), title)) : [];
  const shown = report ? [] : body.slice(0, 1);
  const rest = report ? body : body.slice(1);
  const bodyLang = update ? fallbackLang(update.body, locale) : undefined;
  const [first, ...more] = update?.figures ?? [];
  const written = (list: string[]) =>
    list.map((paragraph, index) => (
      <p key={index} className={styles.text}>
        <InlineText text={paragraph} locale={locale} newTab={words.newTab} />
      </p>
    ));
  return (
    <Event
      when={report?.when ?? monthName}
      title={title}
      titleLang={update ? fallbackLang(update.title, locale) : undefined}
      draft={update ? !update.published : false}
      month={month}
    >
      {first ? (
        <dl className={styles.eventFigure} aria-label={format(words.figures, { month: monthName })}>
          <div>
            <dt lang={fallbackLang(first.label, locale)}>{inLocale(first.label, locale)}</dt>
            <dd className={cn(styles.big, styles.green)}>{first.value}</dd>
          </div>
          {more.map((figure, index) => (
            <div key={index}>
              <dt lang={fallbackLang(figure.label, locale)}>{inLocale(figure.label, locale)}</dt>
              <dd>{figure.value}</dd>
            </div>
          ))}
        </dl>
      ) : report ? (
        <p className={cn(styles.big, report.grew && styles.green)}>{report.figure}</p>
      ) : null}
      {report ? <p className={styles.text}>{report.text}</p> : null}
      {shown.length > 0 ? (
        <div lang={bodyLang} className={styles.links}>
          {written(shown)}
        </div>
      ) : null}
      {rest.length > 0 ? (
        <details className={styles.more}>
          <summary>{words.more}</summary>
          <div lang={bodyLang} className={styles.links}>
            {written(rest)}
          </div>
        </details>
      ) : null}
    </Event>
  );
}

/** An update's text without its title, when the text starts with the title again. */
function withoutTitle(text: string, title: string): string {
  const [first, ...rest] = text.trim().split("\n");
  return title && rest.length > 0 && first.trim() === title ? rest.join("\n").trim() : text;
}

/** The October reading as it was published: the client, the starting point, the work, the weekly chart and the owner's words. */
function OriginalReport({
  locale,
  c,
  figures,
  auditScore,
  reported,
  newTab,
}: {
  locale: Locale;
  c: CaseStudyCopy;
  figures: Partial<Record<OctoberFigure, string>>;
  auditScore: number;
  /** A month has been published since: the October plan is out of date. */
  reported: boolean;
  newTab: string;
}) {
  const s = IMAGE_STUDIO;
  const d = dates(locale);
  const { n } = numbers(locale);
  const chart = clicksChart();
  const live = s.liveArticles.length;
  const scheduled = s.writtenArticles - live;
  const lastWeek = s.weeks[s.weeks.length - 1];
  // The first two to go live, in date order.
  const [first, second] = [...s.liveArticles].sort((a, b) => a.live.localeCompare(b.live));
  // The articles' titles are English, as on imagestudio.com.
  const titleLang = locale === DEFAULT_LOCALE ? undefined : "en";
  const columns: CSSProperties = { gridTemplateColumns: `repeat(${chart.bars.length}, minmax(0, 1fr))` };

  return (
    <div id="original-report" tabIndex={-1} className={cn(styles.original, styles.links)}>
      <p>{format(c.story.originalIntro, { date: d.long(s.published) })}</p>
      <p className={styles.eyebrow}>{format(c.eyebrow, { date: d.long(s.started) })}</p>
      <h3>{c.title}</h3>
      <p>{c.lede}</p>

      <h4>{c.clientTitle}</h4>
      {c.client.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <dl className={styles.client}>
        <div>
          <dt>{c.servicesLabel}</dt>
          <dd>{c.services}</dd>
        </div>
        <div>
          <dt>{c.buyersLabel}</dt>
          <dd>{c.buyers}</dd>
        </div>
      </dl>

      <h4>{c.startTitle}</h4>
      <p>{format(c.startIntro, { from: d.dayMonth(s.baselineFrom), to: d.long(s.baselineTo) })}</p>
      <dl className={styles.baseline}>
        {[
          { value: figures.clicks ?? `≈ ${n(s.baseline.clicks)}`, label: c.baseline.clicks },
          { value: `≈ ${n(s.baseline.impressions)}`, label: c.baseline.impressions },
          { value: figures.position ?? `≈ ${n(s.baseline.position)}`, label: c.baseline.position },
        ].map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
      <p>{format(c.auditIntro, { date: d.long(s.started), score: n(auditScore), pages: n(s.audit.pagesRead) })}</p>
      <ul className={styles.bullets}>
        {c.auditFindings.map((finding) => (
          <li key={finding}>
            {format(finding, { noindex: n(s.audit.noindex), titles: n(s.audit.longTitles), thin: n(s.audit.thinPages), minor: n(s.audit.minor) })}
          </li>
        ))}
      </ul>
      <p>{format(c.aiStart, { questions: n(s.aiQuestions), checks: n(s.aiChecks), from: d.dayMonth(s.started), to: d.long(s.aiTo) })}</p>

      <h4>{c.doneTitle}</h4>
      <ol className={styles.steps}>
        <li>
          <p className={styles.when}>{format(c.steps.plan.when, { date: d.short(s.started) })}</p>
          <h5>{c.steps.plan.title}</h5>
          <p>{format(c.steps.plan.body, { keywords: n(s.dayOne.keywords), planned: n(s.dayOne.plannedArticles) })}</p>
        </li>
        <li>
          <p className={styles.when}>{format(c.steps.articles.when, { from: d.short(s.started), to: d.short(s.writtenTo) })}</p>
          <h5>{format(c.steps.articles.title, { written: n(s.writtenArticles) })}</h5>
          <p>{format(c.steps.articles.body, { words: n(s.averageWords), live: n(live) })}</p>
          <ul>
            {s.liveArticles.map((article) => (
              <li key={article.url}>
                <a href={article.url} target="_blank" rel="noopener">
                  <span lang={titleLang}>{article.title}</span>
                  <span className="sr-only"> {newTab}</span>
                </a>{" "}
                ({d.short(article.live)})
              </li>
            ))}
          </ul>
          <p>{format(c.steps.articles.rest, { scheduled: n(scheduled) })}</p>
        </li>
        <li>
          <p className={styles.when}>{format(c.steps.ai.when, { date: d.short(s.started) })}</p>
          <h5>{c.steps.ai.title}</h5>
          <p>{format(c.steps.ai.body, { questions: n(s.aiQuestions) })}</p>
        </li>
      </ol>

      <h4>{c.resultsTitle}</h4>
      <figure className={styles.weeks}>
        <h5>{c.chartTitle}</h5>
        {/* The bars as one image for screen readers; the table under "Show the numbers" has every value. */}
        <div
          role="img"
          aria-label={format(c.chartLabel, {
            from: d.dayMonth(s.weeks[0].start),
            to: d.long(chart.end),
            min: n(chart.min),
            max: n(chart.max),
            last: n(lastWeek.clicks),
            lastWeek: d.dayMonth(lastWeek.start),
          })}
        >
          <div aria-hidden="true" className={styles.plot}>
            {chart.ticks.map((tick) => (
              <div key={tick} className={styles.tick} style={{ bottom: `${(tick / chart.axisMax) * 100}%` }}>
                <span>{n(tick)}</span>
              </div>
            ))}
            {chart.startAt !== null ? (
              // Behind the bars, so their values stay readable.
              <div className={styles.firstDay} style={{ left: `${chart.startAt}%` }}>
                <span>{format(c.startMarker, { date: d.short(s.started) })}</span>
              </div>
            ) : null}
            <div className={styles.weekBars} style={columns}>
              {chart.bars.map((bar) => (
                <div key={bar.start} data-week={bar.start} className={cn(styles.weekBar, bar.after && styles.weekAfter)} style={{ height: `${bar.height}%` }}>
                  <b>{n(bar.clicks)}</b>
                </div>
              ))}
            </div>
          </div>
          <div aria-hidden="true" data-week-days="" className={styles.weekDays} style={columns}>
            {chart.bars.map((bar) => (
              <span key={bar.start}>
                {d.day(bar.start)}
                <br />
                {bar.newMonth ? d.month(bar.start) : " "}
              </span>
            ))}
          </div>
        </div>
        <figcaption>{format(c.chartCaption, { date: d.long(s.dataTo) })}</figcaption>
      </figure>
      <details className={styles.numbers}>
        <summary>{c.showNumbers}</summary>
        <div className={styles.scroll}>
          <table>
            <thead>
              <tr>
                <th scope="col">{c.columns.week}</th>
                <th scope="col">{c.columns.clicks}</th>
                <th scope="col">{c.columns.impressions}</th>
                <th scope="col">{c.columns.position}</th>
              </tr>
            </thead>
            <tbody>
              {s.weeks.map((week) => (
                <tr key={week.start} data-row={week.start}>
                  <td>{d.short(week.start)}</td>
                  <td>{n(week.clicks)}</td>
                  <td>{n(week.impressions)}</td>
                  <td>{n(week.position)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p>
        {format(c.resultsBody, {
          week: d.dayMonth(lastWeek.start),
          clicks: n(lastWeek.clicks),
          position: n(lastWeek.position),
          before: n(s.baseline.position),
          first: d.dayMonth(first.live),
          second: d.dayMonth(second.live),
          next: d.long(s.nextUpdate),
        })}
      </p>

      <figure className={styles.quote}>
        <p className={styles.eyebrow}>{c.quoteLabel}</p>
        <blockquote>
          <p>{format(c.quote, { keywords: n(s.dayOne.keywords), planned: n(s.dayOne.plannedArticles) })}</p>
        </blockquote>
        <figcaption>{format(c.quoteBy, { name: s.owner })}</figcaption>
      </figure>

      {reported ? null : (
        <div data-part="next">
          <h4>{c.nextTitle}</h4>
          <ul className={styles.bullets}>
            {c.next.map((item) => (
              <li key={item}>{format(item, { scheduled: n(scheduled), next: d.long(s.nextUpdate) })}</li>
            ))}
          </ul>
        </div>
      )}

      <h4>{c.sourcesTitle}</h4>
      <ul className={styles.bullets}>
        {c.sources.map((source) => (
          <li key={source}>{format(source, { from: d.dayMonth(s.dataFrom), to: d.long(s.dataTo), date: d.long(s.updated) })}</li>
        ))}
      </ul>
      <p>
        <a href={s.site} target="_blank" rel="noopener">
          imagestudio.com
          <Arrow />
          <span className="sr-only"> {newTab}</span>
        </a>
      </p>
    </div>
  );
}
