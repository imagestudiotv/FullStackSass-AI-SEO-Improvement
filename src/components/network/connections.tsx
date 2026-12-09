"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { profilePath } from "@/lib/club/links";
import type { Connection, ConnectionKind } from "@/lib/club/profile-data";
import { connectionsAction } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { FollowButton } from "./buttons";
import { useFollowChange } from "./follow-sync";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { RankButton, type RankCopy } from "./rank-button";

export type ConnectionsCopy = {
  followers: string;
  following: string;
  empty: string;
  viewFollowers: string;
  loading: string;
  close: string;
  follow: string;
  followingButton: string;
  yourProfile: string;
  followingToast: string;
  unfollowedToast: string;
  /** The stat line's words: "followers" / "following" (lowercase, after the number). */
  statFollowers: string;
  statFollowing: string;
};

type Member = { id: string; name: string; handle: string; logoUrl: string | null };

/**
 * The followers / following counts that open the connections modal (the
 * design's connectionButton + showConnectionsModal): the member, a
 * Followers | Following toggle, and each person with their rank, "@handle ·
 * category" and a Follow button ("Your profile" for one's own).
 */
export function ConnectionsButton({
  member,
  kind,
  counts,
  variant,
  locale,
  copy,
  rankCopy,
  signInHref,
}: {
  member: Member;
  kind: ConnectionKind;
  counts: { followers: number; following: number };
  /** "stat": the profile's stat line; "explore": the directory card's side button. */
  variant: "stat" | "explore";
  locale: Locale;
  copy: ConnectionsCopy;
  rankCopy: RankCopy;
  signInHref: string | null;
}) {
  const [open, setOpen] = useState<ConnectionKind | null>(null);
  const [people, setPeople] = useState<Connection[] | null>(null);
  const [pending, start] = useTransition();
  // A Follow button on the page changed this member's followers (follow-sync.ts): the count follows at once.
  const [followers, setFollowers] = useState(counts.followers);
  useFollowChange(member.id, (change) => setFollowers(change.followers));
  const shown = { ...counts, followers };
  const load = (which: ConnectionKind) => {
    setOpen(which);
    setPeople(null);
    start(async () => {
      const result = await connectionsAction(member.id, which).catch(() => null);
      setPeople(result?.ok ? result.people : []);
    });
  };
  const button =
    variant === "explore" ? (
      <button type="button" className="launch-vote explore-followers" title={copy.viewFollowers} onClick={() => load(kind)}>
        <Icon name="users" />
        <b>{formatNumber(shown.followers, locale)}</b>
        <span>{copy.followers}</span>
      </button>
    ) : (
      <button type="button" className="profile-stat-button" onClick={() => load(kind)}>
        <b>{formatNumber(kind === "followers" ? shown.followers : shown.following, locale)}</b> {kind === "followers" ? copy.statFollowers : copy.statFollowing}
      </button>
    );
  return (
    <>
      {button}
      {open ? (
        <Modal title={open === "following" ? copy.following : copy.followers} size="wide" closeLabel={copy.close} onClose={() => setOpen(null)}>
          <div className="row" style={{ marginBottom: 14 }}>
            <Avatar name={member.name} handle={member.handle} logoUrl={member.logoUrl} />
            <div>
              <b>{member.name}</b>
              <div className="muted small">@{member.handle}</div>
            </div>
          </div>
          <div className="connection-toggle">
            {(["followers", "following"] as const).map((which) => (
              <button key={which} type="button" className={which === open ? "active" : ""} onClick={() => which !== open && load(which)}>
                {which === "followers" ? copy.followers : copy.following} <b>{formatNumber(shown[which], locale)}</b>
              </button>
            ))}
          </div>
          {people === null || pending ? (
            <p className="muted small" style={{ padding: "16px 0" }}>
              {copy.loading}
            </p>
          ) : people.length === 0 ? (
            <p className="muted small" style={{ padding: "16px 0" }}>
              {copy.empty}
            </p>
          ) : (
            people.map((person) => {
              const href = profilePath(locale, person.handle);
              return (
                <div className="connection-person" key={person.id}>
                  <Link className="connection-avatar" href={href} aria-label={person.businessName}>
                    <Avatar name={person.businessName} handle={person.handle} logoUrl={person.logoUrl} size="large" />
                  </Link>
                  <div className="grow">
                    <div className="row flexwrap" style={{ gap: 5 }}>
                      <Link className="person-name" href={href}>
                        {person.businessName}
                      </Link>
                      <RankButton name={person.businessName} handle={person.handle} logoUrl={person.logoUrl} total={person.rp} locale={locale} copy={rankCopy} />
                    </div>
                    <div className="muted small">
                      @{person.handle}
                      {person.category ? ` · ${person.category}` : ""}
                    </div>
                  </div>
                  {person.own ? (
                    <Link className="btn sm" href={href}>
                      <Icon name="user" /> {copy.yourProfile}
                    </Link>
                  ) : (
                    <FollowButton
                      profileId={person.id}
                      initialOn={person.following}
                      labels={{ follow: copy.follow, following: copy.followingButton }}
                      signInHref={signInHref}
                      toasts={{ on: copy.followingToast, off: copy.unfollowedToast, name: person.businessName }}
                    />
                  )}
                </div>
              );
            })
          )}
        </Modal>
      ) : null}
    </>
  );
}
