"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { EngageIcon } from "./engage-icon";
import { loadFeedAction } from "./feed-load";

/**
 * The feed's stream and its foot (design feedPage / feedFooter /
 * setupFeedObserver / loadFeedBatch): the server's first posts, then 5 more
 * each time the sentinel comes within 220px of the screen, with the
 * spinner "Loading more posts…" and a skeleton meanwhile; "Load more posts"
 * (a link to ?limit= without JavaScript) stays as the sentinel's button;
 * "You're all caught up." at the end.
 */
export function FeedStream({
  locale,
  sort,
  topic,
  filter = "all",
  skip = null,
  offset,
  more: initialMore,
  fallbackHref,
  children,
}: {
  locale: Locale;
  sort: string;
  topic: string;
  /** The feed's button (lib/club/post-kinds.ts FEED_FILTERS). */
  filter?: string;
  /** The post shown above the stream as sponsored: the next batches leave it out too. */
  skip?: string | null;
  /** How many posts the server rendered. */
  offset: number;
  more: boolean;
  /** "Load more posts" without JavaScript: the page with a larger ?limit=. */
  fallbackHref: string;
  children: ReactNode;
}) {
  const copy = FEED_COPY[locale].feed;
  const [batches, setBatches] = useState<{ key: number; nodes: ReactNode }[]>([]);
  const [next, setNext] = useState({ offset, more: initialMore });
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (busy.current || !next.more) return;
    busy.current = true;
    setLoading(true);
    try {
      const batch = await loadFeedAction({ locale, sort, topic, filter, skip, offset: next.offset });
      setBatches((list) => [...list, { key: next.offset, nodes: batch.nodes }]);
      setNext({ offset: next.offset + batch.count, more: batch.more && batch.count > 0 });
    } catch {
      // A failed batch leaves the button to try again.
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [locale, sort, topic, filter, skip, next]);

  useEffect(() => {
    const target = sentinel.current;
    if (!target || !next.more || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load();
      },
      { rootMargin: "220px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [load, next.more]);

  return (
    <>
      <div id="feedStream" className="paged-feed">
        {children}
        {batches.map((batch) => (
          <Fragment key={batch.key}>{batch.nodes}</Fragment>
        ))}
      </div>
      <div className="feed-pagination" id="feedPagination" aria-live="polite">
        {loading ? (
          <>
            <div className="feed-loading" role="status">
              <span className="feed-spinner" />
              <span>{copy.loading}</span>
            </div>
            <div className="feed-loading-skeleton">
              <span />
              <i />
              <i />
            </div>
          </>
        ) : next.more ? (
          <div id="feedSentinel" ref={sentinel}>
            <a
              className="btn feed-load-button"
              href={fallbackHref}
              onClick={(event) => {
                event.preventDefault();
                void load();
              }}
            >
              <EngageIcon name="refresh" className="sm" /> {copy.loadMore}
            </a>
          </div>
        ) : next.offset > 0 ? (
          <div className="feed-end">
            <EngageIcon name="checkcircle" />
            <b>{copy.endTitle}</b>
            <small>{copy.endBody}</small>
          </div>
        ) : null}
      </div>
    </>
  );
}
