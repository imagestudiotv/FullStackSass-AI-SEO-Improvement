import Image from "next/image";

import { articleShowcaseCopy, type ArticleShowcaseCopy } from "@/lib/i18n/home/article-showcase";
import { showcaseArticles, type ShowcaseArticle } from "@/lib/marketing/article-showcase";

import type { SectionProps } from "../types";

import { ArticleTabs } from "./article-tabs";
import styles from "./article-showcase.module.css";

/** The design draws each picture at most 662px wide, and as wide as its card on a phone. */
const PICTURE_SIZES = "(max-width: 850px) calc(90vw - 38px), (max-width: 1200px) 60vw, 662px";

function Logo({ article }: { article: ShowcaseArticle }) {
  const { src, width, height, shape } = article.logo;
  return (
    <span className={`${styles.logo} ${styles[shape]}`}>
      {/* Beside the business's name, which says it: decoration for a screen reader. Already small files. */}
      <Image src={src} alt="" width={width} height={height} loading="lazy" unoptimized />
    </span>
  );
}

function Pills({ words }: { words: string[] }) {
  return (
    <div className={styles.pills}>
      {words.map((word) => (
        <span key={word}>{word}</span>
      ))}
    </div>
  );
}

function Panel({ article, t }: { article: ShowcaseArticle; t: ArticleShowcaseCopy }) {
  const words = t.examples[article.id];
  return (
    <>
      <article className={styles.card}>
        <div className={styles.meta}>
          <strong>{words.type}</strong> · {t.languages[article.lang]} · {t.minRead.replace("{n}", String(article.minutes))}
          <span>
            <i aria-hidden="true">●</i> {t.published}
          </span>
        </div>
        <h3 lang={article.lang}>{article.title}</h3>
        <Image className={styles.picture} src={article.image.src} alt={words.imageAlt} width={article.image.width} height={article.image.height} sizes={PICTURE_SIZES} loading="lazy" />
        <p lang={article.lang}>{article.summary}</p>
        <footer>
          <a href={article.href} target="_blank" rel="noopener">
            {t.read}
            <span aria-hidden="true">↗</span>
            <span className={styles.srOnly}> {t.opensInNewTab}</span>
          </a>
          {article.domain}
        </footer>
      </article>

      <aside className={styles.card} aria-label={`${t.profile}: ${article.business}`}>
        <small>{t.profile}</small>
        <h4 className={styles.site}>
          <Logo article={article} />
          {article.domain}
        </h4>
        <div className={styles.label}>{t.palette}</div>
        <div className={styles.colors}>
          {article.palette.map((color) => (
            <span key={color} role="img" title={color} aria-label={color} style={{ background: color }} />
          ))}
        </div>
        <div className={styles.label}>{t.voice}</div>
        <Pills words={words.tones} />
        <div className={styles.label}>{t.topics}</div>
        <Pills words={words.topics} />
        <div className={styles.label}>{t.audience}</div>
        {words.audience}
      </aside>

      <div className={`${styles.card} ${styles.reason}`}>
        <small>{t.keyword}</small>
        <h4 lang={article.lang}>{article.keyword}</h4>
        <h5>{t.whyKeyword}</h5>
        <p>{words.why}</p>
        <div className={styles.intent}>
          <span>{t.question}</span>
          <div lang={article.lang}>{article.question}</div>
        </div>
        <div className={styles.checks}>
          {words.checks.map((check) => (
            <span key={check}>{check}</span>
          ))}
        </div>
        <div className={styles.metrics}>
          <div>
            {t.readingTime}
            <b>{t.minutes.replace("{n}", String(article.minutes))}</b>
          </div>
          <div>
            {t.tables}
            <b>{article.tables}</b>
          </div>
          <div>
            {t.faqs}
            <b>{article.faqs}</b>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * "Written in your voice. Built for search." (client's design
 * RepGet-Article-Showcase-v3.html, 2026-12-19), after the three steps: real
 * published articles, each with its brand's profile and the keyword behind
 * it. Which businesses are shown: lib/marketing/article-showcase.ts, one line
 * each; the words: lib/i18n/home/article-showcase.ts.
 *
 * Drawn on the server, every panel in the first HTML; only the buttons are
 * client code (article-tabs.tsx). A hidden panel's picture is not fetched
 * until it is shown.
 */
export function ArticleShowcase({ locale, articles = showcaseArticles() }: Pick<SectionProps, "locale"> & { articles?: ShowcaseArticle[] }) {
  if (articles.length === 0) return null;
  const t = articleShowcaseCopy(locale);

  return (
    <section id="repget-examples" className={styles.section} aria-labelledby="repget-examples-title">
      <div className={styles.wrap}>
        <header className={styles.head}>
          <small>{t.kicker}</small>
          <h2 id="repget-examples-title">
            {t.title} <em>{t.titleAccent}</em>
          </h2>
          <p>{t.intro[Math.min(articles.length, t.intro.length) - 1]}</p>
        </header>
        <div className={styles.layout}>
          <ArticleTabs
            label={t.choose}
            className={`${styles.card} ${styles.tabs}`}
            panelClassName={styles.panel}
            items={articles.map((article) => ({
              id: `repget-example-${article.id}`,
              tab: (
                <>
                  <span className={styles.brand}>
                    <Logo article={article} />
                    {article.business}
                    <b aria-hidden="true">→</b>
                  </span>
                  <span className={styles.mini} lang={article.lang}>
                    {article.title}
                  </span>
                </>
              ),
              panel: <Panel article={article} t={t} />,
            }))}
          />
        </div>
      </div>
    </section>
  );
}
