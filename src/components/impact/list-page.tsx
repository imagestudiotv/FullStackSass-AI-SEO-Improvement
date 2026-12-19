import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { NetworkShell } from "@/components/network/shell";
import { loadEngageSummary } from "@/lib/club/engage-data";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { IMPACT_LIST_PAGE_SIZE } from "@/lib/impact/config";
import { impactListPath, impactPath } from "@/lib/impact/links";
import { SAMPLE_SLUG } from "@/lib/impact/page-links";
import { listPublicImpact, type ImpactCard } from "@/lib/impact/report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import "./list.css";

/**
 * /network/impact: the public projects, in the Network's frame, each opening
 * its report at /impact/<project> (docs/impact.md). The numbers are the last
 * daily totals, so the page costs the same however many posts they have.
 */

export type ImpactListSearch = { page?: string | string[] };

export async function impactListMetadata(locale: Locale): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  if (!open) return { title: { absolute: "RepGet" }, robots: { index: false, follow: false } };
  const copy = IMPACT_COPY[locale].index;
  // Nothing to find here yet: an empty list, or only the sample.
  const thin = preview || !(await listPublicImpact()).cards.some((card) => !card.sample);
  return {
    title: { absolute: copy.metaTitle },
    description: copy.metaDescription,
    ...publicPageMetadata(impactListPath("en"), { locale }),
    ...(thin ? { robots: { index: false, follow: true } } : {}),
  };
}

function Card({ card, locale }: { card: ImpactCard; locale: Locale }) {
  const copy = IMPACT_COPY[locale];
  const { numbers } = card;
  const show = (value: number | null) => (value === null ? copy.na : formatNumber(value, locale));
  return (
    <Link className="panel impact-card" href={impactPath(locale, card.slug)}>
      <div className="impact-cover" style={card.coverUrl ? { backgroundImage: `linear-gradient(#251c2333, #251c23e6), url("${card.coverUrl}")` } : undefined}>
        {card.sample ? <span className="chip">{copy.index.sample}</span> : null}
        <h2>
          {card.name} {card.subtitle ? <em>{card.subtitle}</em> : null}
        </h2>
      </div>
      <div className="impact-body">
        <p className="muted small">{card.preparedBy}</p>
        {numbers ? (
          <dl>
            {(
              [
                [copy.cards.views, numbers.views],
                [copy.cards.interactions, numbers.interactions],
                [copy.strip.publications, numbers.posts + numbers.articles],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{show(value)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="muted small">{copy.index.waiting}</p>
        )}
        <div className="impact-foot">
          <span className="muted small">{numbers ? format(copy.index.updated, { date: formatDate(`${numbers.day}T00:00:00Z`, locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) }) : null}</span>
          <span className="textlink">{copy.index.open} ↗</span>
        </div>
      </div>
    </Link>
  );
}

export async function ImpactListPage({ locale, search }: { locale: Locale; search: ImpactListSearch }) {
  const { preview } = await requireImpact();
  const copy = IMPACT_COPY[locale];
  const page = Math.max(1, Math.trunc(Number(search.page)) || 1);
  const viewer = await loadViewer();
  const [{ cards, total }, engage] = await Promise.all([listPublicImpact(page), loadEngageSummary(viewer)]);
  const pages = Math.max(1, Math.ceil(total / IMPACT_LIST_PAGE_SIZE));
  if (page > pages) notFound();
  return (
    <NetworkShell locale={locale} viewer={viewer} active="impact" here={impactListPath(locale, page)} topics={[]} engage={engage}>
      <div className="page-head n17-head">
        <div>
          <div className="eyebrow">{copy.index.eyebrow}</div>
          <h1>{copy.index.title}</h1>
          <p>{copy.index.text}</p>
        </div>
      </div>
      {preview ? (
        <p className="panel pad small" role="status">
          {copy.preview}
        </p>
      ) : null}
      {cards.length ? (
        <div className="impact-grid">
          {cards.map((card) => (
            <Card key={card.slug} card={card} locale={locale} />
          ))}
        </div>
      ) : (
        <div className="panel empty">
          <h3>{copy.index.emptyTitle}</h3>
          <p>{copy.index.emptyText}</p>
          <Link className="btn" href={impactPath(locale, SAMPLE_SLUG)}>
            {IMPACT_PAGES_COPY[locale].landing.sample} ↗
          </Link>
        </div>
      )}
      {pages > 1 ? (
        <nav className="impact-pages" aria-label={copy.index.title}>
          {page > 1 ? (
            <Link className="btn" rel="prev" href={impactListPath(locale, page - 1)}>
              {copy.index.previous}
            </Link>
          ) : null}
          <span className="muted small">{format(copy.index.page, { page, pages })}</span>
          {page < pages ? (
            <Link className="btn" rel="next" href={impactListPath(locale, page + 1)}>
              {copy.index.next}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </NetworkShell>
  );
}
