"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

/**
 * A post's text as the design shows it (.post-copy): the first ~245
 * characters with "See more", #hashtags linked to the feed filtered by them.
 * Plain text only - nothing in a post is ever HTML.
 */

const PREVIEW = 245;
const HASHTAG = /(^|[^\p{L}\p{N}_])#([\p{L}\p{N}_-]{1,30})/gu;

function withTags(text: string, topicHref: (topic: string) => string) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const match of text.matchAll(HASHTAG)) {
    const start = (match.index ?? 0) + match[1].length;
    out.push(<Fragment key={`t${at}`}>{text.slice(at, start)}</Fragment>);
    out.push(
      <Link key={`h${start}`} className="post-hashtag" href={topicHref(match[2])}>
        #{match[2]}
      </Link>,
    );
    at = start + match[2].length + 1;
  }
  out.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return out;
}

export function PostText({ text, seeMore, topicBase }: { text: string; seeMore: string; topicBase: string }) {
  const [full, setFull] = useState(false);
  const long = text.length > PREVIEW + 40;
  const shown = full || !long ? text : `${text.slice(0, PREVIEW).trimEnd()}…`;
  const topicHref = (topic: string) => `${topicBase}?topic=${encodeURIComponent(topic)}`;
  return (
    <div className="post-copy" data-full={full}>
      <p className="post-text" style={{ whiteSpace: "pre-line" }}>
        {withTags(shown, topicHref)}
      </p>
      {long && !full ? (
        <button type="button" className="post-expand" aria-expanded={false} onClick={() => setFull(true)}>
          {seeMore}
        </button>
      ) : null}
    </div>
  );
}
