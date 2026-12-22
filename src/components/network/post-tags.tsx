import Link from "next/link";
import { Fragment } from "react";

import { profilePath } from "@/lib/club/links";
import { tagLayout, type PostTag } from "@/lib/club/tag-rules";
import type { Locale } from "@/lib/i18n/config";
import { DEC22_NETWORK_COPY } from "@/lib/i18n/dec22-network";
import { format } from "@/lib/i18n/format";

import "./network-dec22.css";

/**
 * The tagged businesses after the author's name in a post's head (22 Dec 2026, Daniel: "imagestudio &
 * dumitruculiuc like on other socials"): "Image Studio & Dumitru Culiuc", "A, B & C", "A, B, C & D"; with more
 * than 3 tagged, "A, B, C & 2 more", which opens the whole list. Each name links to its profile (`link` false:
 * plain names, for the post window's preview).
 */
export function TaggedNames({ tags, locale, link = true }: { tags: readonly PostTag[]; locale: Locale; link?: boolean }) {
  if (tags.length === 0) return null;
  const { shown, more } = tagLayout(tags.length);
  const name = (tag: PostTag) =>
    link ? (
      <Link href={profilePath(locale, tag.handle)} className="n22-tag-name">
        {tag.businessName}
      </Link>
    ) : (
      <span className="n22-tag-name">{tag.businessName}</span>
    );
  const items = tags.slice(0, shown);
  const parts = more ? items.length + 1 : items.length;
  return (
    <span className="n22-tagged">
      {items.map((tag, index) => (
        <Fragment key={tag.id}>
          {index === parts - 1 ? " & " : ", "}
          {name(tag)}
        </Fragment>
      ))}
      {more ? (
        <>
          {" & "}
          <details className="n22-tag-more">
            <summary>{format(DEC22_NETWORK_COPY[locale].tag.more, { n: more })}</summary>
            <span className="n22-tag-all">
              {tags.slice(shown).map((tag) => (
                <Fragment key={tag.id}>{name(tag)}</Fragment>
              ))}
            </span>
          </details>
        </>
      ) : null}
    </span>
  );
}
