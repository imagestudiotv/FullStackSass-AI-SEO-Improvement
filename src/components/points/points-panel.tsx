"use client";

import { ArrowRight, Check, Copy, Flag, UserPlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { INVITE_POINTS, REWARDS, TASK_POINTS, VISIT_POINTS, type RewardId } from "@/lib/points/config";
import type { PointsLinks } from "@/lib/points/links";
import { rewardProgress } from "@/lib/points/rules";
import type { PointsSummary } from "@/lib/points/summary";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber, plural } from "@/lib/i18n/format";
import type { PointsCopy } from "@/lib/i18n/network-points";
import { cn } from "@/lib/utils";

import { ConfirmEmail } from "./confirm-email";
import { openBenefits } from "./open-benefits";
import styles from "./points.module.css";
import { readPoints, usePoints } from "./points-store";
import { RedeemDialog } from "./redeem-dialog";
import { lessMotion, useCountUp } from "./use-count-up";

/** Where the tasks open, in the reader's language (lib/points/links.ts). */
export type { PointsLinks };

/**
 * The points box (19 December 2026 ticket; docs/points.md): the balance and
 * the way to the next reward, the seven days, today's three tasks, the
 * invitation, and spending points on Grow. Everything it says comes from the
 * server (lib/points/summary.ts); nothing here adds or spends by itself.
 */
export function PointsPanel({ copy, locale, links, heading = true, className, onLeave }: { copy: PointsCopy; locale: Locale; links: PointsLinks; /** Off inside the phone's sheet, which has its own title. */ heading?: boolean; className?: string; /** Before something else opens over the page: the sheet closes itself. */ onLeave?: () => void }) {
  const { status, summary, earned } = usePoints();
  const [reward, setReward] = useState<RewardId | null>(null);
  if (status === "off") return null;
  return (
    <section className={cn(styles.box, className)} aria-label={copy.title} aria-busy={status === "loading"} data-points-box>
      {summary ? (
        <Loaded summary={summary} earned={earned} copy={copy} locale={locale} links={links} heading={heading} onUse={setReward} onLeave={onLeave} />
      ) : status === "error" ? (
        <div className={styles.failed}>
          <p>{copy.error}</p>
          <button type="button" className={styles.quiet} onClick={() => void readPoints()}>
            {copy.retry}
          </button>
        </div>
      ) : (
        <div className={styles.waiting} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      {summary && reward ? <RedeemDialog reward={reward} summary={summary} copy={copy} locale={locale} onClose={() => setReward(null)} /> : null}
    </section>
  );
}

function Loaded({ summary, earned, copy, locale, links, heading, onUse, onLeave }: { summary: PointsSummary; earned: number; copy: PointsCopy; locale: Locale; links: PointsLinks; heading: boolean; onUse: (reward: RewardId) => void; onLeave?: () => void }) {
  const number = (value: number) => formatNumber(value, locale);
  const day = (iso: string) => formatDate(new Date(iso), locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const { week, tasks } = summary;
  const today = week.days.find((entry) => entry.state === "today");
  const tomorrow = today ? VISIT_POINTS[today.day % VISIT_POINTS.length] : VISIT_POINTS[0];
  const open = summary.websites.filter((site) => site.block === null);
  // Why points cannot be used now, said before anybody presses: the first website's reason.
  const blocked = summary.websites.length > 0 && open.length === 0 ? summary.websites[0] : null;
  const closed = !REWARDS.some((entry) => summary.month.open[entry.id]);
  const proGives = () => {
    onLeave?.();
    // After the sheet has let go of the page.
    setTimeout(openBenefits, onLeave ? 60 : 0);
  };

  return (
    <>
      <div className={styles.top}>
        {heading ? <h2>{copy.title}</h2> : null}
        <Balance value={summary.balance} copy={copy} locale={locale} />
        <Trail balance={summary.balance} />
        <p className={styles.next}>{nextReward(summary.balance, copy, locale)}</p>
        <Celebration balance={summary.balance} copy={copy} />
      </div>

      {summary.confirmed ? null : <ConfirmEmail email={summary.email} copy={copy.email} />}

      <div className={styles.parts}>
        <div className={styles.part}>
          <h3>{copy.week.title}</h3>
          <ol className={styles.week}>
            {week.days.map((entry) => {
              const done = entry.state === "done" || (entry.state === "today" && week.todayDone);
              return (
                <li key={entry.day} data-state={entry.state} data-done={done || undefined} aria-current={entry.state === "today" ? "date" : undefined}>
                  <span aria-hidden="true">{done ? <Check /> : `+${entry.points}`}</span>
                  <small aria-hidden="true">{entry.state === "today" ? copy.week.today : entry.day}</small>
                  <span className="sr-only">
                    {format(copy.week.day, { n: entry.day })}: +{entry.points}
                    {done ? `, ${copy.week.done}` : ""}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className={styles.note}>
            {earned > 0 ? <b>{format(copy.week.earned, { points: earned })}. </b> : null}
            {week.todayDone ? format(copy.week.tomorrow, { points: tomorrow }) : copy.week.restart}
          </p>
        </div>

        <div className={styles.part}>
          <h3>{copy.tasks.title}</h3>
          <ul className={styles.tasks}>
            <Task done={tasks.support.done} points={TASK_POINTS.support} label={format(copy.tasks.support, { target: tasks.support.target })} doneLabel={copy.tasks.doneLabel} href={links.support} hint={tasks.support.done ? null : format(copy.tasks.supportCount, { count: tasks.support.count, target: tasks.support.target })} />
            <Task done={tasks.contribute.done} points={TASK_POINTS.contribute} label={copy.tasks.contribute} doneLabel={copy.tasks.doneLabel} href={links.compose} />
            <Task
              done={tasks.share.done}
              points={TASK_POINTS.share}
              label={copy.tasks.share}
              doneLabel={copy.tasks.doneLabel}
              action={summary.profile?.visible ? <CopyLink link={summary.profile.link} label={copy.tasks.shareHint} copied={copy.invite.copied} /> : null}
            />
          </ul>
          <p className={styles.note}>{copy.tasks.note}</p>
        </div>

        <div className={styles.part}>
          <h3 className={styles.inviteTitle}>
            <UserPlus aria-hidden="true" /> {copy.invite.title} <b className={styles.plus}>+{INVITE_POINTS}</b>
          </h3>
          <p className={styles.text}>{summary.profile?.visible ? format(copy.invite.body, { points: INVITE_POINTS }) : copy.invite.noProfile}</p>
          {summary.profile?.visible ? <CopyLink link={summary.profile.link} label={copy.invite.copy} copied={copy.invite.copied} button /> : null}
        </div>

        <div className={styles.part}>
          <h3>{copy.rewards.title}</h3>
          <ul className={styles.rewards}>
            {REWARDS.map((entry) => {
              const enough = summary.balance >= entry.points;
              return (
                <li key={entry.id} data-enough={enough || undefined}>
                  <div>
                    <b>{copy.rewards.names[entry.id]}</b>
                    <small>{format(copy.rewards.cost, { points: number(entry.points) })}</small>
                  </div>
                  {enough ? (
                    <button type="button" className={styles.main} onClick={() => onUse(entry.id)} data-use-points={entry.id}>
                      {copy.rewards.use}
                    </button>
                  ) : (
                    <span className={styles.missing}>{format(copy.rewards.missing, { count: number(entry.points - summary.balance) })}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {blocked || closed ? (
            <p className={styles.note} data-points-note>
              {blocked?.block === "running" && blocked.endsAt
                ? format(copy.rewards.running, { domain: blocked.domain, date: day(blocked.endsAt) })
                : blocked?.block
                  ? format(copy.redeem.errors[blocked.block], { domain: blocked.domain })
                  : format(copy.redeem.errors.month, { date: day(summary.month.nextOpens) })}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.bottom}>
        <button type="button" onClick={proGives} data-pro-gives>
          {copy.proGives} <ArrowRight aria-hidden="true" />
        </button>
        <p>{copy.apart}</p>
      </div>
    </>
  );
}

/** "64 more for 1 week of Grow", or that there is enough. */
export function nextReward(balance: number, copy: PointsCopy, locale: Locale): string {
  const { missing, target } = rewardProgress(balance);
  const reward = copy.rewards.names[target];
  return missing > 0 ? format(copy.next, { missing: formatNumber(missing, locale), reward }) : format(copy.ready, { reward });
}

function Balance({ value, copy, locale }: { value: number; copy: PointsCopy; locale: Locale }) {
  const shown = useCountUp(value);
  // "{count} points": the number large, the word beside it, in the language's own order.
  const [before, after] = plural(copy.count, value, {}).split(String(value));
  return (
    <p className={styles.balance} data-points-balance={value}>
      <span className="sr-only">{plural(copy.count, value)}</span>
      <span aria-hidden="true">
        {before}
        <strong>{formatNumber(shown, locale)}</strong>
        {after}
      </span>
    </p>
  );
}

/** Where a balance stands on the trail: the week's flag at 40%, the month's at the end. */
export function trailPercent(balance: number): number {
  const [week, month] = [REWARDS[0].points, REWARDS[1].points];
  const at = balance <= week ? (balance / week) * 40 : 40 + ((balance - week) / (month - week)) * 60;
  return Math.max(0, Math.min(100, at));
}

/** The gecko walks from zero to the two rewards. */
export function Trail({ balance, small = false }: { balance: number; small?: boolean }) {
  const at = trailPercent(balance);
  return (
    <div className={cn(styles.trail, small && styles.trailSmall)} style={{ ["--at" as string]: `${at}%` }} aria-hidden="true">
      <i />
      {REWARDS.map((entry, index) => (
        <span key={entry.id} className={styles.flag} style={{ left: index === 0 ? "40%" : "100%" }} data-reached={balance >= entry.points || undefined}>
          <Flag />
          {small ? null : entry.points}
        </span>
      ))}
      <Image src="/images/network/gecko.webp" alt="" width={40} height={40} className={styles.gecko} />
    </div>
  );
}

function Task({ done, points, label, doneLabel, href, hint, action }: { done: boolean; points: number; label: string; doneLabel: string; href?: string; hint?: string | null; action?: React.ReactNode }) {
  const words = (
    <span className={styles.taskWords}>
      {label}
      {hint ? <small>{hint}</small> : null}
    </span>
  );
  return (
    <li data-done={done || undefined}>
      <span className={styles.tick} aria-hidden="true">
        {done ? <Check /> : null}
      </span>
      {href && !done ? <Link href={href}>{words}</Link> : words}
      {done ? <span className="sr-only">{doneLabel}</span> : (action ?? null)}
      <b className={styles.plus}>+{points}</b>
    </li>
  );
}

function CopyLink({ link, label, copied, button = false }: { link: string; label: string; copied: string; button?: boolean }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 2200);
    return () => clearTimeout(timer);
  }, [done]);
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setDone(true),
      () => window.prompt(label, link),
    );
  return (
    <button type="button" className={button ? styles.second : styles.icon} onClick={() => void copy()} aria-label={button ? undefined : label} title={button ? undefined : label}>
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {button ? (done ? copied : label) : null}
      <span className="sr-only" role="status">
        {done ? copied : ""}
      </span>
    </button>
  );
}

const SEEN = "repget.points.reached";

/** Once per reward reached on this browser: a short shower of paper and one sentence. Nothing moves for someone who asked for less motion. */
function Celebration({ balance, copy }: { balance: number; copy: PointsCopy }) {
  const [shown, setShown] = useState<RewardId | null>(null);
  useEffect(() => {
    const reached = REWARDS.filter((entry) => balance >= entry.points).at(-1) ?? null;
    const points = reached?.points ?? 0;
    let seen = 0;
    try {
      seen = Number(window.localStorage.getItem(SEEN)) || 0;
    } catch {
      // A private window: celebrated again next time, no harm.
    }
    // Remembered as the reward's price; spending the points lets the next time count again.
    const remember = () => {
      try {
        window.localStorage.setItem(SEEN, String(points));
      } catch {
        // As above.
      }
    };
    if (!reached || points <= seen) {
      if (points < seen) remember();
      return;
    }
    const begin = setTimeout(() => {
      remember();
      setShown(reached.id);
    }, 500);
    return () => clearTimeout(begin);
  }, [balance]);
  useEffect(() => {
    if (!shown) return;
    const end = setTimeout(() => setShown(null), 6000);
    return () => clearTimeout(end);
  }, [shown]);
  if (!shown) return null;
  return (
    <div className={styles.celebrate} role="status" data-points-celebrate>
      {lessMotion() ? null : (
        <span className={styles.paper} aria-hidden="true">
          {Array.from({ length: 16 }, (_, index) => (
            <i key={index} style={{ ["--n" as string]: index }} />
          ))}
        </span>
      )}
      <Image src="/images/network/owl.webp" alt="" width={46} height={46} />
      <p>
        <b>{copy.celebrate.title}</b> {format(copy.celebrate.body, { reward: copy.rewards.names[shown] })}
      </p>
    </div>
  );
}
