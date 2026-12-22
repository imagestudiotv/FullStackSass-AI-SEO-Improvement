"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";

import { POST_TEXT_LINK_REL, textPieces } from "@/lib/club/linkify";
import { hiddenTopics, previewCut, topicPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import "./network-dec22.css";

/**
 * A post's text as the design shows it (postCopy): cut at 245 characters
 * or the 4th line break with "See more" / "See less" (whole on the
 * discussion page), #hashtags linked to the Trending page (linkPostText)
 * and web addresses made clickable (12 Dec 2026, lib/club/linkify.ts: new
 * tab, rel "nofollow ugc noopener noreferrer"); "See more" never cuts a
 * link. While the text is cut, the hashtags it hides are small links below
 * it (hiddenTopics); opened, they are in the text only. Plain text only - nothing in a post is ever HTML. LinkedText is the
 * same linking for comments. @mentions (22 Dec 2026, lib/club/mention-rules.ts) are links to the business.
 */

/** Where an @mention leads: /network/m/<id>, which sends the reader to the business's current /@handle. */
export function mentionHref(id: string, locale: Locale): string {
  return `/network/m/${encodeURIComponent(id)}${locale === "en" ? "" : `?l=${locale}`}`;
}

export function LinkedText({ text, locale }: { text: string; locale: Locale }) {
  const out: ReactNode[] = textPieces(text).map((piece, index) =>
    piece.kind === "link" ? (
      <a key={index} className="post-link" href={piece.href} target="_blank" rel={POST_TEXT_LINK_REL}>
        {piece.text}
      </a>
    ) : piece.kind === "mention" ? (
      // An @mention (22 Dec 2026): the profile by its id, wherever its address is now (/network/m/<id>).
      <a key={index} className="post-mention" href={mentionHref(piece.id, locale)}>
        {piece.text}
      </a>
    ) : piece.kind === "tag" ? (
      <Link key={index} className="post-hashtag" href={topicPath(locale, piece.topic)}>
        {piece.text}
      </Link>
    ) : (
      <Fragment key={index}>{piece.text}</Fragment>
    ),
  );
  return <>{out}</>;
}

export function PostText({ text, locale, full = false }: { text: string; locale: Locale; full?: boolean }) {
  const [open, setOpen] = useState(false);
  const copy = FEED_COPY[locale].card;
  const cut = full ? null : previewCut(text);
  const chips = open ? [] : hiddenTopics(text, cut);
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
      {chips.length > 0 ? (
        <div className="post-tags">
          {chips.map((topic) => (
            <Link key={topic} className="post-hashtag" href={topicPath(locale, topic)}>
              #{topic}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
