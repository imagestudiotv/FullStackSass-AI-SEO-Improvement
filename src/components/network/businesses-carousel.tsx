"use client";

import Link from "next/link";
import { useRef } from "react";

import type { NetworkDec8Copy } from "@/lib/i18n/network-dec8";
import { smallest } from "@/lib/images/small-copy";

import { Avatar } from "./avatar";
import { FollowButton } from "./buttons";
import { Icon } from "./icon";
import { CoverPicture } from "./remote-picture";

/**
 * "Businesses you might like" (Daniel, 2026-12-08, his reference picture
 * after the feed's 5th post): a dark band with the title, "Explore all", and
 * a row of Business profiles - cover, logo, name, category, short
 * description, country and category chips, Follow and View profile - that
 * scrolls sideways (arrows on a wide screen, a swipe on a phone).
 * lib/club/businesses.ts picks them; components/network/feed-items.tsx
 * places the band (lib/club/post-rules.ts feedSlots).
 */

export type BusinessItem = {
  id: string;
  name: string;
  handle: string;
  href: string;
  description: string;
  logoUrl: string | null;
  coverUrl: string | null;
  /** cover0-cover7 when there is no uploaded cover (lib/club/profile-look.ts profileColor). */
  color: number;
  category: string | null;
  country: string;
};

export function BusinessesCarousel({
  items,
  exploreHref,
  copy,
  follow,
  signInHref,
}: {
  items: BusinessItem[];
  exploreHref: string;
  copy: NetworkDec8Copy["businesses"];
  follow: { follow: string; following: string; on: string; off: string };
  /** Null when signed in. */
  signInHref: string | null;
}) {
  const track = useRef<HTMLDivElement>(null);
  const move = (direction: 1 | -1) => {
    const box = track.current;
    if (!box) return;
    const card = box.querySelector<HTMLElement>(".biz-card");
    box.scrollBy({ left: direction * ((card?.offsetWidth ?? 220) + 12), behavior: "smooth" });
  };
  if (items.length === 0) return null;
  return (
    <section className="panel biz-band" aria-labelledby="bizBandTitle">
      <div className="biz-band-head">
        <span className="biz-band-icon" aria-hidden="true">
          <Icon name="users" />
        </span>
        <div className="grow">
          <h2 id="bizBandTitle">{copy.title}</h2>
          <p>{copy.body}</p>
        </div>
        <Link className="biz-band-all" href={exploreHref}>
          {copy.exploreAll} <Icon name="arrow" className="sm" />
        </Link>
      </div>
      <div className="biz-band-row">
        <button type="button" className="biz-band-nav prev" aria-label={copy.previous} onClick={() => move(-1)}>
          <Icon name="arrowleft" className="sm" />
        </button>
        <div className="biz-band-track" ref={track}>
          {items.map((item) => (
            <article className="biz-card" key={item.id}>
              <Link className={`biz-card-cover cover${item.color}`} href={item.href} tabIndex={-1} aria-hidden="true">
                {item.coverUrl ? (
                  // The cover's smaller copy; the card's colour shows when a website's own picture does not load.
                  <CoverPicture key={item.coverUrl} src={smallest(item.coverUrl)} alt="" lazy />
                ) : null}
              </Link>
              <div className="biz-card-body">
                <div className="biz-card-id">
                  <Link className="biz-card-logo" href={item.href} aria-label={item.name}>
                    <Avatar name={item.name} handle={item.handle} logoUrl={item.logoUrl} size="large" />
                  </Link>
                  <div className="biz-card-name">
                    <h3>
                      <Link href={item.href}>{item.name}</Link>
                    </h3>
                    {item.category ? <span>{item.category}</span> : null}
                  </div>
                </div>
                <p className="biz-card-text">{item.description}</p>
                <div className="biz-card-chips">
                  <span>
                    <Icon name="pin" className="sm" /> {item.country}
                  </span>
                  {item.category ? (
                    <span>
                      <Icon name="network" className="sm" /> {item.category}
                    </span>
                  ) : null}
                </div>
                <div className="biz-card-actions">
                  <FollowButton profileId={item.id} initialOn={false} labels={{ follow: follow.follow, following: follow.following }} signInHref={signInHref} toasts={{ on: follow.on, off: follow.off, name: item.name }} />
                  <Link className="btn sm" href={item.href}>
                    <Icon name="user" /> {copy.viewProfile}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
        <button type="button" className="biz-band-nav next" aria-label={copy.next} onClick={() => move(1)}>
          <Icon name="arrow" className="sm" />
        </button>
      </div>
    </section>
  );
}
