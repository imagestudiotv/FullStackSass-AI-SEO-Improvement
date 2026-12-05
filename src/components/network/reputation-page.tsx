import Link from "next/link";

import { COLLAB_PATH, ENGAGE_PATHS, RP_AWARDS, type RpReason } from "@/lib/club/engage-config";
import type { Achievement } from "@/lib/club/engage-rules";
import { rpLevel } from "@/lib/club/engage-rules";
import { EDIT_PROFILE_PATH, explorePath, feedPath } from "@/lib/club/links";
import type { OwnedProfile } from "@/lib/club/ownership";
import type { RpActivity } from "@/lib/club/reputation";
import type { RewardsSummary } from "@/lib/club/rewards";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { CREDITS_PATH } from "@/lib/club/pay-config";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

import { AchievementGrid } from "./achievements";
import { AppFrame, ProfilePicker } from "./app-frame";
import { EngageIcon, type EngageIconName } from "./engage-icon";
import { RankEmblem, RpLevelTrack, RpProgress } from "./rank";
import { InviteFriendsPanel, NetworkRewardsPanel } from "./rewards-panel";

/**
 * /network/reputation (design reputationPage): the member's reputation
 * hero (score, level, progress, this month, achievements), the Network
 * Rewards panel (streak, today's activities, milestones), how to earn
 * reputation, the achievements, the activity list; on the side the level
 * track, the invitation panel and "Fair by design"; beside the Reputation
 * balance, the Credits wallet card (the separate promo-credit wallet,
 * /network/credits). "Invite" opens the invitation dialog (?invite=1, the
 * Network shell) and "Create post" the feed's composer (?compose=1). The
 * design's demo lab is not here.
 */

export type ReputationData = {
  profile: { id: string; handle: string; businessName: string; logoUrl: string | null };
  owned: OwnedProfile[];
  total: number;
  month: number;
  activity: RpActivity[];
  rewards: RewardsSummary;
  achievements: Achievement[];
  /** One-time awards already earned ("profile_complete", "domain_verified", "first_post"). */
  done: string[];
  referrals: { validated: number; pending: number };
  inviteLink: string;
  /** The promo-credit wallet's balance (the Credits card). */
  credits: number;
  /** Collaboration requests waiting for this profile's confirmation. */
  collabWaiting: number;
};

/** This page with the invitation dialog open (handled by the Network shell). */
const INVITE_HREF = `${ENGAGE_PATHS.reputation}?invite=1`;

const TASK_ORDER: { reason: RpReason; icon: EngageIconName; href: (locale: Locale) => string }[] = [
  { reason: "profile_complete", icon: "edit", href: () => EDIT_PROFILE_PATH },
  { reason: "domain_verified", icon: "shield", href: () => ENGAGE_PATHS.verify },
  { reason: "first_post", icon: "plus", href: (locale) => feedPath(locale, { compose: 1 }) },
  { reason: "post_upvote", icon: "message", href: (locale) => feedPath(locale) },
  { reason: "helpful", icon: "message", href: (locale) => feedPath(locale) },
  { reason: "referral", icon: "users", href: () => INVITE_HREF },
  { reason: "collaboration", icon: "handshake", href: (locale) => explorePath(locale) },
  { reason: "weekly", icon: "message", href: (locale) => feedPath(locale) },
];

const ONE_TIME = new Set<RpReason>(["profile_complete", "domain_verified", "first_post"]);

export function ReputationView({ locale, data }: { locale: Locale; data: ReputationData }) {
  const copy = ENGAGE_COPY[locale];
  const rp = copy.rp;
  const state = rpLevel(data.total);
  const levelName = copy.levels[state.level.key].name;
  const earned = data.achievements.filter((item) => item.earned).length;
  const done = new Set(data.done);
  const g = GROWTH_COPY[locale].rp;
  return (
    <AppFrame eyebrow={NETWORK_COPY[locale].network} title={rp.title} subtitle={rp.subtitle}>
      <ProfilePicker owned={data.owned} current={data.profile.id} label={NETWORK_COPY[locale].messages.as} />
      <div className="rp-hero">
        <div className="rp-hero-content">
          <div className="rp-kicker">
            <EngageIcon name="award" /> {rp.kicker}
          </div>
          <div className="row flexwrap" style={{ gap: 17 }}>
            <span className="rp-hero-emblem">
              <RankEmblem level={state.level} />
            </span>
            <div>
              <div className="rp-hero-score">{formatNumber(state.total, locale)}</div>
              <h2>{format(rp.levelLine, { level: state.index + 1, name: levelName })}</h2>
            </div>
          </div>
          <p>{rp.heroBody}</p>
          <RpProgress total={data.total} locale={locale} copy={copy} />
        </div>
        <div className="rp-hero-side">
          <div>
            <small>{rp.thisMonth}</small>
            <b>{format(rp.plusRp, { amount: formatNumber(data.month, locale) })}</b>
          </div>
          <div>
            <small>{rp.currentLevel}</small>
            <b>{levelName}</b>
          </div>
          <div>
            <small>{rp.achievements}</small>
            <b>
              {earned} / {data.achievements.length}
            </b>
          </div>
        </div>
      </div>
      <div className="rp-dual">
        <div className="panel rp-balance">
          <span className="rp-small-icon">
            <EngageIcon name="award" className="lg" />
          </span>
          <div className="grow">
            <b>{rp.balanceTitle}</b>
            <div className="muted small">{rp.balanceSub}</div>
          </div>
          <strong>{formatNumber(state.total, locale)}</strong>
        </div>
        <div className="panel rp-balance">
          <span className="rp-small-icon credit">
            <EngageIcon name="wallet" className="lg" />
          </span>
          <div className="grow">
            <b>{g.walletTitle}</b>
            <div className="muted small">{g.walletSub}</div>
          </div>
          <strong>{formatNumber(data.credits, locale)}</strong>
          <Link className="textlink" href={`${CREDITS_PATH}?id=${data.profile.id}`}>
            {g.wallet}
          </Link>
        </div>
      </div>
      <div className="rp-layout">
        <section className="stack">
          <NetworkRewardsPanel summary={data.rewards} profileId={data.profile.id} copy={copy} inviteHref={INVITE_HREF} />
          <div className="panel pad">
            <div className="section-head">
              <h3>{rp.earnTitle}</h3>
              <span className="muted small">{rp.earnSub}</span>
            </div>
            <div className="rp-tasks">
              {TASK_ORDER.map((task) => {
                const isDone = ONE_TIME.has(task.reason) && done.has(task.reason);
                const words = rp.tasks[task.reason];
                return (
                  <div className="rp-task" key={task.reason}>
                    <span className={`rp-small-icon ${isDone ? "done" : ""}`.trim()}>
                      <EngageIcon name={isDone ? "checkcircle" : "target"} />
                    </span>
                    <div className="grow">
                      <b>{words.name}</b>
                      <div className="muted small">{words.desc}</div>
                      {task.reason === "collaboration" ? (
                        <Link className="textlink small" href={COLLAB_PATH}>
                          {g.collabManage}
                          {data.collabWaiting > 0 ? ` · ${format(g.collabWaiting, { count: data.collabWaiting })}` : ""}
                        </Link>
                      ) : null}
                    </div>
                    <span className="rp-reward">{format(rp.plusRp, { amount: RP_AWARDS[task.reason].amount })}</span>
                    {isDone ? (
                      <span className="rp-done">{rp.completed}</span>
                    ) : (
                      <Link className="btn sm" href={task.href(locale)}>
                        <EngageIcon name={task.icon} /> {words.action}
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="panel pad">
            <div className="section-head">
              <h3>{rp.yourAchievements}</h3>
            </div>
            <AchievementGrid
              owner={{ name: data.profile.businessName, handle: data.profile.handle, logoUrl: data.profile.logoUrl }}
              items={data.achievements}
              copy={{ ...copy.achievements, close: copy.common.close }}
              locale={locale}
              showOpener
            />
          </div>
          <div className="panel pad">
            <div className="section-head">
              <h3>{rp.activityTitle}</h3>
              <span className="chip neutral">{rp.activityChip}</span>
            </div>
            {data.activity.length ? (
              <div className="rp-history">
                {data.activity.map((event) => (
                  <div className="rp-history-row" key={event.id}>
                    <span className="rp-small-icon">
                      <EngageIcon name="award" />
                    </span>
                    <div className="grow">
                      <b>{event.source ? format(rp.from, { reason: rp.reasons[event.reason] ?? event.reason, name: event.source.businessName }) : (rp.reasons[event.reason] ?? event.reason)}</b>
                      <div className="muted small">{formatDate(event.createdAt, locale, { day: "numeric", month: "short", year: "numeric" })}</div>
                    </div>
                    <strong className="green">{format(rp.plusRp, { amount: formatNumber(event.amount, locale) })}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">{rp.activityEmpty}</p>
            )}
          </div>
        </section>
        <aside className="stack">
          <div className="panel pad">
            <div className="section-head">
              <h3>{rp.trackTitle}</h3>
              <span className="chip purple">{rp.trackChip}</span>
            </div>
            <RpLevelTrack total={data.total} locale={locale} copy={copy} />
          </div>
          <InviteFriendsPanel id="invite-friends" link={data.inviteLink} counts={data.referrals} copy={copy} />
          <div className="panel pad">
            <h3>{rp.fairTitle}</h3>
            <p className="sub small" style={{ marginTop: 8 }}>
              {rp.fairBody}
            </p>
          </div>
        </aside>
      </div>
    </AppFrame>
  );
}
