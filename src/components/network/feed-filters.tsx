import Link from "next/link";

import { feedPath, opportunitiesPath } from "@/lib/club/links";
import { FEED_FILTERS, type FeedFilter } from "@/lib/club/post-kinds";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";

import { ComposeLink } from "./compose-open";
import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";

import "./network-feed17.css";

/**
 * "Community feed" and its five buttons (16 Dec 2026 design
 * .community-controls). Each is a link (?filter=), so a filtered feed can be
 * shared and works before the page's scripts have loaded; the sort and the
 * topic stay, except on "Explore businesses", which has neither.
 */
export function FeedFilters({ locale, current, sort, topic }: { locale: Locale; current: FeedFilter; sort: string | undefined; topic: string | undefined }) {
  const copy = DEC17_FEED_COPY[locale].filters;
  return (
    <div className="n17-feed-controls">
      <h2 id="community-heading">{copy.heading}</h2>
      <nav className="n17-filters n17-feed-filters" aria-label={copy.label}>
        {FEED_FILTERS.map((filter) => (
          <Link
            key={filter}
            className="n17-filter"
            href={feedPath(locale, { sort, topic: filter === "businesses" ? undefined : topic, filter: filter === "all" ? undefined : filter })}
            aria-current={filter === current ? "true" : undefined}
            scroll={false}
          >
            {copy[filter]}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Above the "Opportunities" posts (design .opp-feed-intro). */
export function OpportunitiesPanel({ locale }: { locale: Locale }) {
  const copy = DEC17_FEED_COPY[locale].panel;
  return (
    <section className="panel n17-opportunities-panel" aria-labelledby="opportunities-panel">
      <span className="n17-opportunities-icon" aria-hidden="true">
        <EngageIcon name="handshake" />
      </span>
      <div className="n17-opportunities-copy">
        <h3 id="opportunities-panel">{copy.title}</h3>
        <p>{copy.text}</p>
      </div>
      <Link className="btn" href={opportunitiesPath(locale)}>
        {copy.browse} <Icon name="arrow" className="sm" />
      </Link>
      <ComposeLink className="btn n17-dark" format="opportunity" href={feedPath(locale, { filter: "opportunity", compose: "opportunity" })}>
        {copy.post}
      </ComposeLink>
    </section>
  );
}
