import Link from "next/link";

import { REFERRAL_PROMO_CREDITS, REWARD_MILESTONES, REWARD_TASKS } from "@/lib/club/engage-config";
import type { RewardsSummary } from "@/lib/club/rewards";
import { format } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";

import { ClaimButton, CopyField } from "./engage-buttons";
import { EngageIcon } from "./engage-icon";

/**
 * Network Rewards (design networkRewardsPanel, streakStrip,
 * rewardMilestoneCards, dailyProgressPanel, inviteFriendsPanel): the streak
 * hero with its 7-day strip, today's three qualifying activities, the
 * one-time milestones with their claim buttons, and the invitation panel.
 * The design's demo buttons (simulate a day, preview referrals) are not
 * ported: activity here is real.
 */

export const REWARDS_ANCHOR = "networkRewards";

/** The 7-day strip (design streakStrip): days done in the current week of the streak; the 7th is the gift. */
export function StreakStrip({ current, copy }: { current: number; copy: EngageCopy }) {
  const step = current ? ((current - 1) % 7) + 1 : 0;
  return (
    <div className="reward-streak-days" aria-label={format(copy.rewards.bestDays, { count: current })}>
      {Array.from({ length: 7 }, (_, index) => (
        <div key={index} className={`streak-day ${index < step ? "complete" : ""} ${index === 6 ? "milestone" : ""}`.trim()}>
          <span>{index < step ? <EngageIcon name="check" className="sm" /> : index === 6 ? <EngageIcon name="gift" className="sm" /> : index + 1}</span>
          <small>{format(copy.rewards.dayLabel, { day: index + 1 })}</small>
        </div>
      ))}
    </div>
  );
}

export function NetworkRewardsPanel({ summary, profileId, copy, inviteHref }: { summary: RewardsSummary; profileId: string; copy: EngageCopy; inviteHref: string }) {
  const r = copy.rewards;
  const done = new Set(summary.todayTasks);
  return (
    <section className="panel pad network-rewards" id={REWARDS_ANCHOR}>
      <div className="section-head">
        <div>
          <div className="reward-eyebrow">{r.eyebrow}</div>
          <h2>{r.title}</h2>
        </div>
        <span className="reward-top-icon">
          <EngageIcon name="gift" className="xl" />
        </span>
      </div>
      <p className="sub small">{r.intro}</p>
      <div className="rewards-streak-hero">
        <div className="row between">
          <div className="row">
            <span className="reward-flame">
              <EngageIcon name="flame" className="lg" />
            </span>
            <div>
              <h3>{r.streakTitle}</h3>
              <div className="reward-big-streak">
                {summary.streak.current} <span>{r.days}</span>
              </div>
            </div>
          </div>
          <div className="reward-best">
            <small>{r.personalBest}</small>
            <b>{format(r.bestDays, { count: summary.streak.best })}</b>
          </div>
        </div>
        <StreakStrip current={summary.streak.current} copy={copy} />
        <p className="muted small">
          {summary.streak.active ? r.todayDone : r.todayPending} {r.resets}
        </p>
      </div>
      <div className="section-head reward-section-title">
        <h3>{r.todayTitle}</h3>
        <b>{format(r.completeOf, { done: done.size })}</b>
      </div>
      <div className="reward-task-list">
        {REWARD_TASKS.map((task) => {
          const isDone = done.has(task.id);
          return (
            <div className="reward-task-row" key={task.id}>
              <span className={`reward-task-status ${isDone ? "done" : ""}`.trim()}>
                <EngageIcon name={isDone ? "checkcircle" : task.icon} />
              </span>
              <div className="grow">
                <b>{r.tasks[task.id].title}</b>
                <small>{r.tasks[task.id].desc}</small>
              </div>
              <span className={`${isDone ? "green" : "muted"} small`}>{isDone ? r.completed : r.pending}</span>
            </div>
          );
        })}
      </div>
      <div className="section-head reward-section-title">
        <h3>{r.milestonesTitle}</h3>
        <span className="muted small">{r.oneTime}</span>
      </div>
      <div className="reward-milestones">
        {REWARD_MILESTONES.map((milestone) => {
          const state = summary.milestones.find((m) => m.id === milestone.id)!;
          const words = r.milestones[milestone.id];
          return (
            <div className={`reward-milestone ${milestone.tone}`} key={milestone.id}>
              <div className="row">
                <span className="reward-milestone-icon">
                  <EngageIcon name={milestone.icon} />
                </span>
                <div className="grow">
                  <span className="reward-milestone-label">{words.title}</span>
                  <h4>{words.reward}</h4>
                </div>
                {state.claimed ? (
                  <span className="reward-claimed">
                    <EngageIcon name="checkcircle" className="sm" /> {r.claimed}
                  </span>
                ) : null}
              </div>
              <p>{words.desc}</p>
              <div className="reward-track">
                <span style={{ width: `${Math.min(100, (state.current / state.target) * 100)}%` }} />
              </div>
              <div className="row between small">
                <span className="muted">
                  {format(milestone.basis === "referrals" ? r.progressReferrals : r.progressDays, { current: Math.min(state.current, state.target), target: state.target })}
                </span>
                {state.claimed ? null : state.ready && !state.blocked ? (
                  <ClaimButton milestone={milestone.id} profileId={profileId} label={r.claim} doneLabel={r.claimed} errors={{ ...r.errors, generic: copy.common.generic, signin: copy.common.signin }} />
                ) : state.ready && state.blocked ? (
                  <span className="muted">{r.availableOnFree}</span>
                ) : (
                  <span className="muted">{format(r.toGo, { count: Math.max(0, state.target - state.current) })}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="reward-referral-link row between">
        <div>
          <b>{r.growTitle}</b>
          <div className="muted small">{r.growBody}</div>
        </div>
        <Link className="btn sm" href={inviteHref}>
          <EngageIcon name="users" /> {r.invite}
        </Link>
      </div>
    </section>
  );
}

/** "Your daily progress" in the rail (design dailyProgressPanel). */
export function DailyProgressPanel({ streak, copy, href }: { streak: { current: number; done: number; active: boolean }; copy: EngageCopy; href: string }) {
  const r = copy.rewards;
  return (
    <section className="panel rightcard daily-progress-panel">
      <div className="section-head">
        <h3>
          <EngageIcon name="flame" /> {r.dailyTitle}
        </h3>
      </div>
      <div className="daily-streak-count">
        {streak.current}
        <span> {streak.current === 1 ? r.dailyStreakOne : r.dailyStreakMany}</span>
      </div>
      <StreakStrip current={streak.current} copy={copy} />
      <div className="row between small">
        <span className="muted">{r.dailyToday}</span>
        <b>{streak.done}/3</b>
      </div>
      <div className="reward-track">
        <span style={{ width: `${(streak.done / 3) * 100}%` }} />
      </div>
      <p className="muted small">{streak.active ? r.dailyCounts : r.dailyKeep}</p>
      <Link className="btn soft full" href={href}>
        {r.dailyView} <EngageIcon name="arrow" />
      </Link>
    </section>
  );
}

const SHARE_CHANNELS = [
  { key: "linkedin", label: "LinkedIn", url: (link: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}` },
  { key: "x", label: "X", url: (link: string, text: string) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}` },
  { key: "facebook", label: "Facebook", url: (link: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}` },
  { key: "whatsapp", label: "WhatsApp", url: (link: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}` },
] as const;

/** "Invite friends" (design inviteFriendsPanel): the profile's link, counts, and share links. */
export function InviteFriendsPanel({ link, counts, copy, id }: { link: string; counts: { validated: number; pending: number }; copy: EngageCopy; id?: string }) {
  const c = copy.invite;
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
      <CopyField value={link} label={c.linkLabel} copyLabel={c.copyLink} copiedLabel={copy.common.copied} />
      <div className="row flexwrap" style={{ gap: 8, marginTop: 10 }}>
        {SHARE_CHANNELS.map((channel) => (
          <a key={channel.key} className="btn sm" href={channel.url(link, c.shareText)} target="_blank" rel="noopener noreferrer" aria-label={format(c.shareOn, { channel: channel.label })}>
            {channel.label}
          </a>
        ))}
      </div>
    </section>
  );
}
