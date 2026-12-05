import Link from "next/link";

import type { ChallengeStatus } from "@/lib/club/challenges";
import { CHALLENGES, type ChallengeId } from "@/lib/club/engage-config";
import { feedPath } from "@/lib/club/links";
import type { OwnedProfile } from "@/lib/club/ownership";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

import { AppFrame, ProfilePicker } from "./app-frame";
import { ChallengeButton } from "./engage-buttons";
import { EngageIcon } from "./engage-icon";

/**
 * /network/challenges (design challengesPage): three small growth
 * experiments; join, mark complete, then share the results in the feed
 * (the feed opens its composer for ?compose=1).
 * Progress is stored per profile (club_challenge_progress); no reputation.
 */
export function ChallengesView({ locale, owned, profile, progress }: { locale: Locale; owned: OwnedProfile[]; profile: OwnedProfile; progress: Partial<Record<ChallengeId, ChallengeStatus>> }) {
  const copy = ENGAGE_COPY[locale];
  const c = copy.challenges;
  const errors = { ...c.errors, generic: copy.common.generic, signin: copy.common.signin };
  return (
    <AppFrame eyebrow={`${NETWORK_COPY[locale].network} / ${c.title}`} title={c.title} subtitle={c.subtitle}>
      <ProfilePicker owned={owned} current={profile.id} label={NETWORK_COPY[locale].messages.as} />
      <div className="panel pad challenge-intro">
        <span className="eyebrow">{c.eyebrow}</span>
        <h2 style={{ margin: "8px 0" }}>{c.heroTitle}</h2>
        <p className="muted">{c.heroBody}</p>
      </div>
      <div className="challenge-grid">
        {CHALLENGES.map((challenge) => {
          const words = c.items[challenge.id];
          const status = progress[challenge.id];
          return (
            <div className="panel pad challenge-card" key={challenge.id}>
              <div className="row between">
                <span className="challenge-icon">
                  <EngageIcon name={challenge.icon} className="xl" />
                </span>
                <span className="chip neutral">{format(c.duration, { count: challenge.days })}</span>
              </div>
              <span className="eyebrow">{words.type}</span>
              <h3>{words.title}</h3>
              <p className="muted">{words.desc}</p>
              {status === "complete" ? (
                <>
                  <div className="row green">
                    <EngageIcon name="checkcircle" /> {c.completed}
                  </div>
                  <Link className="btn primary" href={feedPath(locale, { compose: 1 })}>
                    <EngageIcon name="message" /> {c.share}
                  </Link>
                </>
              ) : status === "joined" ? (
                <>
                  <span className="chip green">{c.inProgress}</span>
                  <ChallengeButton challengeId={challenge.id} profileId={profile.id} complete label={c.complete} icon="check" errors={errors} />
                </>
              ) : (
                <ChallengeButton challengeId={challenge.id} profileId={profile.id} complete={false} label={c.join} icon="plus" errors={errors} />
              )}
            </div>
          );
        })}
      </div>
      <p className="muted small" style={{ marginTop: 16 }}>
        {c.footnote}
      </p>
    </AppFrame>
  );
}
