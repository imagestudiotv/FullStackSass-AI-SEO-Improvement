import Link from "next/link";

import type { Completion } from "@/lib/club/completion-rules";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import type { Achievement } from "@/lib/club/engage-rules";
import { rpLevel } from "@/lib/club/engage-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { AchievementGrid } from "./achievements";
import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";
import { RankEmblem, RpProgress } from "./rank";
import { RankButton, type RankCopy } from "./rank-button";

/**
 * Server-rendered parts of the profile page (the design's rpSummary(p,true),
 * profileCompletionPanel(p,true) and the Insights tab).
 */

type Member = { name: string; handle: string; logoUrl: string | null };

/** The right column's reputation card: emblem, total, "Level n · name", progress, achievements and up to six medals. */
export function ProfileRpSummary({
  member,
  total,
  achievements,
  owner,
  locale,
  copy,
  engage,
  rankCopy,
}: {
  member: Member;
  total: number;
  achievements: Achievement[];
  owner: boolean;
  locale: Locale;
  copy: ProfileCopy["rp"];
  engage: EngageCopy;
  rankCopy: RankCopy;
}) {
  const state = rpLevel(total);
  return (
    <div className="panel rightcard rp-summary">
      <div className="section-head">
        <h3>{owner ? copy.yours : copy.theirs}</h3>
        {owner ? (
          <Link className="textlink" href={ENGAGE_PATHS.reputation}>
            {copy.viewProgress}
          </Link>
        ) : (
          <span className="rp-summary-level-link">
            <RankButton name={member.name} handle={member.handle} logoUrl={member.logoUrl} total={total} locale={locale} copy={rankCopy} label={copy.viewLevel} />
          </span>
        )}
      </div>
      <div className="rp-summary-main">
        <span className="rp-emblem" style={{ ["--rank" as string]: state.level.color }}>
          <RankEmblem level={state.level} />
        </span>
        <div className="grow">
          <div className="rp-number">{formatNumber(state.total, locale)}</div>
          <div className="rp-level-name">{format(copy.level, { number: state.index + 1, name: engage.levels[state.level.key].name })}</div>
        </div>
      </div>
      <RpProgress total={total} locale={locale} copy={engage} />
      <div className="divider" />
      <AchievementGrid
        owner={member}
        items={achievements}
        copy={{ ...engage.achievements, openCollection: copy.achievements, close: engage.common.close }}
        locale={locale}
        showOpener
        mini
      />
    </div>
  );
}

/** "Complete your profile" (owner, Overview): the ten checks, the score and the +50 reward line. */
export function CompletionPanel({ completion, rewardEarned, editHref, copy }: { completion: Completion; rewardEarned: boolean; editHref: string; copy: ProfileCopy["completion"] }) {
  return (
    <div className="panel profile-completion-panel">
      <div className="row between">
        <div className="grow">
          <h3>{copy.title}</h3>
          <span className="muted small">{format(copy.count, { done: completion.done, total: completion.total })}</span>
        </div>
        <b className="completion-score">{completion.percent}%</b>
      </div>
      <div className="reward-track" role="progressbar" aria-label={copy.aria} aria-valuenow={completion.percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${completion.percent}%` }} />
      </div>
      <div className="completion-checks">
        {completion.checks.map((check) => (
          <div key={check.key} className={check.done ? "done" : ""}>
            <EngageIcon name={check.done ? "checkcircle" : "circle"} className="sm" />
            <span>{copy.checks[check.key]}</span>
          </div>
        ))}
      </div>
      <div className="row between completion-foot">
        <span className="muted small">{rewardEarned ? copy.earned : copy.reward}</span>
        <Link className="textlink" href={editHref}>
          <Icon name="edit" className="sm" /> {copy.edit}
        </Link>
      </div>
    </div>
  );
}

/** The owner's Insights tab: profile views, website clicks, followers, profile upvotes (all time). */
export function InsightsPanel({ values, analyticsHref, locale, copy }: { values: { views: number; clicks: number; followers: number; upvotes: number }; analyticsHref: string; locale: Locale; copy: ProfileCopy["insights"] }) {
  const cards: [string, number][] = [
    [copy.views, values.views],
    [copy.clicks, values.clicks],
    [copy.followers, values.followers],
    [copy.upvotes, values.upvotes],
  ];
  return (
    <div className="panel pad">
      <div className="section-head">
        <h3>{copy.title}</h3>
        <Link className="textlink" href={analyticsHref}>
          {copy.full}
        </Link>
      </div>
      <div className="cards3">
        {cards.map(([label, value]) => (
          <div className="statcard panel" key={label}>
            <div className="muted small">{label}</div>
            <div className="metric">{formatNumber(value, locale)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
