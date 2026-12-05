"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";

import { HASHTAG, previewCut, topicPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";

/**
 * A post's text as the design shows it (postCopy): cut at 245 characters
 * or the 4th line break with "See more" / "See less" (whole on the
 * discussion page), #hashtags linked to the Trending page (linkPostText).
 * Plain text only - nothing in a post is ever HTML. LinkedText is the same
 * linking for comments.
 */

export function LinkedText({ text, locale }: { text: string; locale: Locale }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const match of text.matchAll(HASHTAG)) {
    const start = (match.index ?? 0) + match[1].length;
    out.push(<Fragment key={`t${at}`}>{text.slice(at, start)}</Fragment>);
    out.push(
      <Link key={`h${start}`} className="post-hashtag" href={topicPath(locale, match[2])}>
        #{match[2]}
      </Link>,
    );
    at = start + match[2].length + 1;
  }
  out.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return <>{out}</>;
}

export function PostText({ text, locale, full = false }: { text: string; locale: Locale; full?: boolean }) {
  const [open, setOpen] = useState(false);
  const copy = FEED_COPY[locale].card;
  const cut = full ? null : previewCut(text);
  const shown = cut === null || open ? text : `${text.slice(0, cut).trimEnd()}…`;
  return (
    <div className="post-copy" data-full={full}>
      <p className="post-text" style={{ whiteSpace: "pre-line" }}>
        <LinkedText text={shown} locale={locale} />
      </p>
      {cut !== null ? (
        <button type="button" className="post-expand" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? copy.seeLess : copy.seeMore}
        </button>
      ) : null}
    </div>
  );
}
