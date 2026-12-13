import { RP_LEVELS } from "@/lib/club/engage-config";
import { rpLevel } from "@/lib/club/engage-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";

/**
 * Reputation levels as the design draws them (rankEmblem, rpTag,
 * rpProgress, rpLevelTrack): the shield / diamond / crown emblem in the
 * level's colours, the tag, the progress bar with its caption and the
 * five-step track. Server-safe (no state).
 */

type Level = (typeof RP_LEVELS)[number];

const MARKS: Record<Level["mark"], (level: Level) => string> = {
  sprout: () => '<path d="M16 23V13M16 16C9 16 8 11 8 8c5 0 8 2 8 7M16 18c0-6 4-9 9-9 0 6-4 9-9 9" fill="none" stroke="white" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  bolt: () => '<path d="M17.5 6 9 18h6l-1 8 9-13h-6Z" fill="white"/>',
  star: () => '<path d="m16 6 3.2 6.5 7.2 1-5.2 5.1 1.2 7.1-6.4-3.4-6.4 3.4 1.2-7.1-5.2-5.1 7.2-1Z" fill="white"/>',
  diamond: (level) =>
    `<path d="M7 12l5-6h8l5 6-9 14Z" fill="white"/><path d="m7 12 9 14-4-14 4-6 4 6-4 14 9-14M7 12h18" stroke="${level.dark}" stroke-opacity=".54" stroke-width="1" fill="none"/>`,
  crown: () => '<path d="m6 11 5.5 5L16 7l4.5 9 5.5-5-2.6 12H8.6Z" fill="white"/><path d="M9 26h14" stroke="white" stroke-width="2" stroke-linecap="round"/>',
};

function frameOf(level: Level): string {
  if (level.mark === "diamond") return "M16 1.5 29.5 9v14L16 30.5 2.5 23V9Z";
  if (level.mark === "crown") return "M16 1 21 4 27 5 28 11 31 16 28 21 27 27 21 28 16 31 11 28 5 27 4 21 1 16 4 11 5 5 11 4Z";
  return "M16 1.6 28 6.8v10.8c0 6.6-5.7 10.1-12 13-6.3-2.9-12-6.4-12-13V6.8Z";
}

/** The level's emblem (design rankEmblem): static markup built from the level constants only. */
export function RankEmblem({ level }: { level: Level }) {
  const frame = frameOf(level);
  const markup = `<path d="${frame}" fill="${level.dark}" stroke="${level.light}" stroke-width="1.1"/><path d="${frame}" transform="translate(2.4 2.4) scale(.85)" fill="${level.color}" stroke="${level.light}" stroke-width=".6"/><path d="M7 8 16 4l9 4" fill="none" stroke="${level.light}" stroke-width=".9" opacity=".8"/>${MARKS[level.mark](level)}`;
  return <svg className="rank-emblem-svg" viewBox="0 0 32 32" aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
}

/**
 * The plain outline shield of Daniel's profile design (repget-network-sidebar-redesign-v3.html,
 * 12 Dec 2026): beside the name and before the level on the public profile header.
 */
export function ShieldCheck({ size = 19 }: { size?: number }) {
  return (
    <svg className="rank-shield-outline" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

/** "Contributor" tag with its emblem (design rpTag); `outline`: the profile header's plain shield instead. */
export function RankTag({ total, copy, outline = false }: { total: number; copy: EngageCopy; outline?: boolean }) {
  const state = rpLevel(total);
  const name = copy.levels[state.level.key].name;
  return (
    <span className="rp-tag rank-label" style={{ ["--rank" as string]: state.level.color }} title={name}>
      {outline ? <ShieldCheck size={17} /> : <RankEmblem level={state.level} />}
      <span>{name}</span>
    </span>
  );
}

/** The progress bar and its caption (design rpProgress). */
export function RpProgress({ total, locale, copy }: { total: number; locale: Locale; copy: EngageCopy }) {
  const state = rpLevel(total);
  const pct = Math.round(state.progress);
  return (
    <>
      <div className="rp-progress" role="progressbar" aria-label={copy.rp.trackTitle} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${state.progress}%` }} />
      </div>
      <div className="row between rp-progress-caption">
        <span>{state.next ? format(copy.rp.progressOf, { total: formatNumber(state.total, locale), next: formatNumber(state.next.min, locale) }) : copy.rp.highest}</span>
        <b>{state.next ? format(copy.rp.toNext, { amount: formatNumber(state.toNext, locale), name: copy.levels[state.next.key].name }) : copy.levels.elite.name}</b>
      </div>
    </>
  );
}

/** The five levels, the current one marked (design rpLevelTrack). */
export function RpLevelTrack({ total, locale, copy }: { total: number; locale: Locale; copy: EngageCopy }) {
  const current = rpLevel(total).index;
  return (
    <div className="rp-track">
      {RP_LEVELS.map((level, index) => (
        <div key={level.key} className={`rp-step ${index === current ? "current" : index < current ? "past" : ""}`.trim()} style={{ ["--rank" as string]: level.color }}>
          <span className="rp-step-icon">
            <RankEmblem level={level} />
          </span>
          <div>
            <b>
              {index + 1}. {copy.levels[level.key].name}
            </b>
            <small>{format(copy.rp.levelMin, { amount: formatNumber(level.min, locale) })}</small>
          </div>
          {index === current ? <span className="chip purple">{copy.rp.current}</span> : index < current ? <span className="muted small">{copy.rp.unlocked}</span> : null}
        </div>
      ))}
    </div>
  );
}
