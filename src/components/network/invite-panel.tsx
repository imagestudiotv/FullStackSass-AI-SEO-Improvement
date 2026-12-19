import Link from "next/link";

import { REFERRAL_PROMO_CREDITS } from "@/lib/club/engage-config";
import { CREDITS_PATH } from "@/lib/club/pay-config";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { ENGAGE_COPY, type EngageCopy } from "@/lib/i18n/network-engage";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import { EngageIcon } from "./engage-icon";
import { InviteLinkRow, OpenModalButton } from "./shell-widgets";

/**
 * "Invite friends" (design inviteFriendsPanel): the profile's invitation
 * link with an icon copy button, the counts, the "Invite friends" button
 * (opens the invitation modal, shell-modals.tsx) and "View credits" (the
 * promo wallet, where referral credits land - Daniel: a separate wallet).
 */
export function InviteFriendsPanel({ link, counts, copy, id, locale }: { link: string; counts: { validated: number; pending: number }; copy: EngageCopy; id?: string; locale?: Locale }) {
  const c = copy.invite;
  const lang = locale ?? LOCALES.find((code) => ENGAGE_COPY[code] === copy) ?? "en";
  const shell = SHELL_COPY[lang].invite;
  return (
    <section className="panel rightcard invite-friends-panel" id={id}>
      <div className="section-head">
        <h3>
          <EngageIcon name="gift" className="sm" /> {c.title}
        </h3>
      </div>
      <p className="invite-lead">{c.lead}</p>
      <p className="muted small">{c.body}</p>
      <div className="invite-reward">
        <span className="invite-reward-icon">
          <EngageIcon name="gift" />
        </span>
        <div>
          <b>{c.reward}</b>
          <small>{c.rewardSub}</small>
        </div>
      </div>
      <div className="invite-stats">
        <span>
          <b>{counts.validated}</b>
          <small>{c.qualified}</small>
        </span>
        <span>
          <b>{counts.validated * REFERRAL_PROMO_CREDITS}</b>
          <small>{c.credits}</small>
        </span>
      </div>
      {counts.pending ? (
        <p className="muted small">
          {counts.pending} · {c.pending}
        </p>
      ) : null}
      <InviteLinkRow link={link} label={c.linkLabel} copyLabel={c.copyLink} copiedLabel={shell.copied} />
      <OpenModalButton modal="invite" className="btn invite-main-button full">
        <EngageIcon name="users" /> {shell.button}
      </OpenModalButton>
      <Link className="invite-credit-link" href={CREDITS_PATH}>
        {shell.viewCredits} <EngageIcon name="arrow" className="sm" />
      </Link>
    </section>
  );
}
