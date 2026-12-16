"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";

import { followProfileAction } from "@/lib/club/actions";
import { toggleSaveAction } from "@/lib/club/engage-actions";
import { meetPath, profilePath } from "@/lib/club/links";
import { moreToMeetAction } from "@/lib/club/meet-actions";
import { MEET_AHEAD, meetNeighbour, readSkipped, type MeetBusiness } from "@/lib/club/meet-rules";
import type { ListingType } from "@/lib/club/profile-look";
import type { Locale } from "@/lib/i18n/config";
import type { NetworkMeetCopy } from "@/lib/i18n/dec17-network-meet";
import { format, formatNumber } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { UpvoteProfileButton } from "./buttons";
import { announceFollow } from "./follow-sync";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { RankButton } from "./rank-button";
import type { RankCopy } from "./rank-copy";
import { CoverPicture } from "./remote-picture";
import { askToJoin } from "./shell-events";
import { WebsiteLink } from "./website-link";

import "./network-meet.css";

/**
 * Meet Businesses (16 Dec 2026 design #meet-deck): one business at a time -
 * its cover or the dark passport, logo, details, links and counts - with
 * Previous, Message, Follow, Save, Skip and Next under it, and the left and
 * right arrow keys. Going round at the ends. "Skip" leaves a business out
 * for this visit (the browser tab's session storage). The next businesses
 * are read before the last one is reached (lib/club/meet-actions.ts).
 */

export type MeetWords = NetworkMeetCopy & {
  follow: string;
  following: string;
  visitWebsite: string;
  followers: string;
  typeBusiness: string;
  typeWebsite: string;
  upvote: string;
  upvotes: string;
  views: string;
  comment: string;
  comments: string;
  upvoteAria: string;
  removeUpvoteAria: string;
  upvoted: string;
  upvoteRemoved: string;
  followingToast: string;
  unfollowedToast: string;
  spotlight: { paidTitle: string; badgeTitle: string; sponsored: string };
};

const SKIP_KEY = "rgn-meet-skipped";
const SKIP_EVENT = "rgn-meet-skipped";

function skippedRaw(): string {
  try {
    return window.sessionStorage.getItem(SKIP_KEY) ?? "";
  } catch {
    return "";
  }
}
function writeSkipped(ids: string[]): void {
  try {
    window.sessionStorage.setItem(SKIP_KEY, JSON.stringify(ids));
  } catch {
    // Private mode without storage: the business is skipped until the page is left (it is simply passed).
  }
  window.dispatchEvent(new Event(SKIP_EVENT));
}
function onSkipped(listen: () => void): () => void {
  window.addEventListener(SKIP_EVENT, listen);
  return () => window.removeEventListener(SKIP_EVENT, listen);
}

export function MeetDeck({
  locale,
  type,
  initial,
  total: initialTotal,
  copy,
  rankCopy,
  signInHref,
}: {
  locale: Locale;
  type: ListingType;
  initial: MeetBusiness[];
  total: number;
  copy: MeetWords;
  rankCopy: RankCopy;
  /** Null when signed in. */
  signInHref: string | null;
}) {
  const router = useRouter();
  const [all, setAll] = useState(initial);
  const [total, setTotal] = useState(initialTotal);
  const [currentId, setCurrentId] = useState<string | null>(initial[0]?.id ?? null);
  const [notice, setNotice] = useState("");
  const [pending, start] = useTransition();
  const loading = useRef(false);
  const raw = useSyncExternalStore(onSkipped, skippedRaw, () => "");
  const skipped = new Set(readSkipped(raw));
  const items = all.filter((item) => !skipped.has(item.id));
  const at = Math.max(0, items.findIndex((item) => item.id === currentId));
  const business = items[at] ?? null;

  const readMore = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    const result = await moreToMeetAction(locale, type, all.length).catch(() => null);
    loading.current = false;
    if (!result?.ok) return;
    setTotal(result.businesses.length ? result.total : all.length);
    setAll((before) => {
      const known = new Set(before.map((item) => item.id));
      return [...before, ...result.businesses.filter((item) => !known.has(item.id))];
    });
  }, [all.length, locale, type]);

  const move = (step: 1 | -1) => {
    const next = meetNeighbour(items, business?.id ?? null, step);
    setNotice("");
    setCurrentId(next);
    if (all.length < total && items.length - items.findIndex((item) => item.id === next) <= MEET_AHEAD) void readMore();
  };
  const latestMove = useRef(move);
  useEffect(() => {
    latestMove.current = move;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key !== "ArrowRight" && event.key !== "ArrowLeft") || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      // Typing, or a window open over the page: the keys are theirs.
      if (target?.closest("input, select, textarea, [contenteditable='true']") || document.querySelector(".rgn .overlay, dialog[open], .mobile-shade.open")) return;
      event.preventDefault();
      latestMove.current(event.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (!business) {
    const hidden = all.length > 0;
    return (
      <div className="panel n17-empty">
        <Icon name="search" />
        <h3>{copy.empty}</h3>
        <div className="n17-actions">
          {hidden ? (
            <button type="button" className="btn" onClick={() => writeSkipped([])}>
              {copy.showSkipped}
            </button>
          ) : null}
          {type !== "all" ? (
            <Link className="btn n17-dark" href={meetPath(locale)}>
              {copy.showAll}
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const patch = (change: Partial<MeetBusiness>) => setAll((before) => before.map((item) => (item.id === business.id ? { ...item, ...change } : item)));
  const named = (text: string) => format(text, { name: business.name });

  const follow = () => {
    if (signInHref) return askToJoin(signInHref);
    start(async () => {
      const result = await followProfileAction(business.id).catch(() => null);
      if (result?.ok) {
        patch({ following: result.on, followers: result.followers });
        announceFollow({ profileId: business.id, on: result.on, followers: result.followers });
        setNotice(named(result.on ? copy.followingToast : copy.unfollowedToast));
      } else if (result?.error === "signin") router.push("/sign-in");
      else setNotice(copy.failed);
    });
  };
  const save = () => {
    if (signInHref) return askToJoin(signInHref);
    start(async () => {
      const result = await toggleSaveAction("profile", business.id).catch(() => null);
      if (result?.ok) {
        patch({ saved: result.on });
        setNotice(named(result.on ? copy.savedNotice : copy.unsavedNotice));
      } else if (result?.error === "signin") router.push("/sign-in");
      else setNotice(copy.failed);
    });
  };
  const skip = () => {
    const name = business.name;
    const next = items.length > 1 ? meetNeighbour(items, business.id, 1) : null;
    move(1);
    setCurrentId(next);
    writeSkipped([...skipped, business.id]);
    setNotice(format(copy.skipNotice, { name }));
  };

  const href = profilePath(locale, business.handle);
  return (
    <section className="n17-meet" aria-label={named(copy.actions)}>
      <article className="panel n17-meet-card" key={business.id}>
        <div className={`n17-meet-cover${business.coverUrl ? " has-cover" : ""}`}>
          {business.coverUrl ? <CoverPicture key={business.coverUrl} src={business.coverUrl} alt="" className="n17-meet-picture" /> : null}
          <small>{business.business ? copy.passport : copy.listing}</small>
          <div className="n17-meet-brand">
            <Avatar name={business.name} handle={business.handle} logoUrl={business.logoUrl} size="xlarge" />
          </div>
        </div>
        <div className="n17-meet-body">
          <div className="n17-meet-identity">
            <div>
              <div className="n17-meet-name">
                <h2>
                  <Link href={href}>{business.name}</Link>
                </h2>
                <RankButton name={business.name} handle={business.handle} logoUrl={business.logoUrl} total={business.rp} locale={locale} copy={rankCopy} />
                <span className={`n17-kind${business.business ? " member" : ""}`}>{business.business ? copy.typeBusiness : copy.typeWebsite}</span>
              </div>
              <div className="n17-meet-meta">
                <span>@{business.handle}</span>
                <span>
                  <Icon name="pin" className="sm" /> {business.country}
                </span>
                {business.category ? <span className="n17-kind">{business.category}</span> : null}
              </div>
            </div>
            <div className="n17-followers">
              <Icon name="users" />
              <strong>{formatNumber(business.followers, locale)}</strong>
              <small>{copy.followers}</small>
            </div>
          </div>
          <p>{business.description || copy.noDescription}</p>
          <div className="n17-meet-links">
            <Link className="btn sm n17-dark" href={href}>
              <Icon name="user" /> {business.business ? copy.viewProfile : copy.viewListing}
            </Link>
            {business.websiteUrl ? (
              <WebsiteLink href={business.websiteUrl} label={copy.visitWebsite} className="btn sm" rel={business.rel ?? undefined} profileId={business.id} spotlight={business.spotlight} copy={copy.spotlight} />
            ) : null}
            <MessageButton key={`card-${business.id}`} handle={business.handle} name={business.name} logoUrl={business.logoUrl} locale={locale} className="btn sm" />
            <button type="button" className={`iconbtn${business.saved ? " on" : ""}`} aria-pressed={business.saved} aria-label={`${copy.save}: ${business.name}`} title={business.saved ? copy.saved : copy.save} disabled={pending} onClick={save}>
              <Icon name="bookmark" />
            </button>
          </div>
          <div className="member-engagement n17-meet-counts">
            <UpvoteProfileButton
              key={business.id}
              profileId={business.id}
              initialOn={business.upvoted}
              initialCount={business.upvotes}
              word={copy.upvotes}
              wordOne={copy.upvote}
              ariaLabel={named(copy.upvoteAria)}
              ariaLabelOn={named(copy.removeUpvoteAria)}
              toasts={{ on: copy.upvoted, off: copy.upvoteRemoved }}
              signInHref={signInHref}
            />
            <span className="profile-view-count">
              <Icon name="eye" className="sm" />
              <b>{formatNumber(business.views, locale)}</b>
              <span>{copy.views}</span>
            </span>
            <Link className="profile-feedback-link" href={`${href}?tab=feedback#profileFeedbackPanel`}>
              <Icon name="message" className="sm" />
              <b>{formatNumber(business.comments, locale)}</b>
              <span>{business.comments === 1 ? copy.comment : copy.comments}</span>
            </Link>
          </div>
        </div>
      </article>
      <div className="panel n17-meet-bar" role="group" aria-label={copy.actions} title={copy.keys}>
        <button type="button" onClick={() => move(-1)}>
          <Icon name="arrowleft" /> <span>{copy.previous}</span>
        </button>
        <MessageButton key={`bar-${business.id}`} handle={business.handle} name={business.name} logoUrl={business.logoUrl} locale={locale} className="n17-meet-act" />
        <button type="button" className={business.following ? "chosen" : "accent"} aria-pressed={business.following} disabled={pending} onClick={follow}>
          <Icon name={business.following ? "check" : "plus"} /> <span>{business.following ? copy.following : copy.follow}</span>
        </button>
        <button type="button" className={business.saved ? "chosen" : ""} aria-pressed={business.saved} disabled={pending} onClick={save}>
          <Icon name="bookmark" /> <span>{business.saved ? copy.saved : copy.save}</span>
        </button>
        <button type="button" onClick={skip}>
          <span className="icon n17-meet-skip" aria-hidden="true">
            »
          </span>{" "}
          <span>{copy.skip}</span>
        </button>
        <button type="button" onClick={() => move(1)}>
          <Icon name="arrow" /> <span>{copy.next}</span>
        </button>
      </div>
      <p className="n17-meet-status" role="status">
        {notice}
        <span className="n17-sr">{format(copy.position, { name: business.name, n: at + 1, total: Math.max(items.length, total - skipped.size) })}</span>
      </p>
      <p className="n17-meet-keys">{copy.keys}</p>
    </section>
  );
}
