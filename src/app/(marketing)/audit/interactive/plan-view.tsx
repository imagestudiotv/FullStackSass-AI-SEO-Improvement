"use client";

import { ArrowRight, Lock } from "lucide-react";

import { PLAN_BUCKETS, type Band, type PlanBucket } from "@/lib/audit/interactive/plan";
import type { AuditCategory } from "@/lib/audit/interactive/types";
import type { Severity } from "@/lib/audit/rules";
import type { InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import type { AuditReportExtraCopy } from "@/lib/i18n/dec16-audit";
import { plural } from "@/lib/i18n/format";

import type { ViewFinding, ViewTeaser } from "./report-model";
import { BAND_STROKE, BAND_TEXT, SEVERITY_CHIP, SEVERITY_DOT } from "./report-colours";
import styles from "./report.module.css";

/** What the browser gets of the new words: not the teasers' list (report-page.tsx clientCopy). */
export type ExtraCopy = Omit<AuditReportExtraCopy, "counted">;
type Copy = InteractiveAuditCopy["report"];

/**
 * A score as a dial, with its words for screen readers. The estimate is drawn
 * dotted, so the two are told apart without their colours or their labels.
 */
export function ScoreDial({ score, band, label, outOf, bandLabel, estimate = false }: { score: number; band: Band; label: string; outOf: string; bandLabel: string; estimate?: boolean }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  // Three quarters of a circle: a dial, not a ring.
  const track = circumference * 0.75;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * track;
  return (
    <div className="relative flex size-32 shrink-0 items-center justify-center sm:size-36" role="img" aria-label={`${label} (${bandLabel})`} data-dial={estimate ? "estimate" : "now"}>
      <svg className="absolute size-full rotate-[135deg]" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={radius} className="fill-none stroke-muted" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${track} ${circumference}`} />
        <circle
          cx="60"
          cy="60"
          r={radius}
          className={`fill-none ${BAND_STROKE[band]} ${styles.dialArc} ${estimate ? "opacity-70" : ""}`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
        />
        {/* The estimate's arc is broken up by gaps in the card's own colour. */}
        {estimate ? <circle cx="60" cy="60" r={radius} className="fill-none stroke-card" strokeWidth="12" strokeDasharray="2.5 7" /> : null}
      </svg>
      <div className="text-center" aria-hidden="true">
        <div className={`text-3xl font-semibold tabular-nums sm:text-4xl ${BAND_TEXT[band]}`}>{score}</div>
        <div className="text-xs text-muted-foreground">{outOf}</div>
        <div className={`mt-0.5 text-xs font-semibold ${BAND_TEXT[band]}`}>{bandLabel}</div>
      </div>
    </div>
  );
}

/** The first fixes with a tick each: unticking one shows the score without it. */
export function FirstFixes({ fixes, skipped, onToggle, x, t }: { fixes: ViewFinding[]; skipped: ReadonlySet<string>; onToggle: (key: string) => void; x: ExtraCopy; t: Copy }) {
  return (
    <fieldset className="min-w-0" data-first-fixes={fixes.length}>
      <legend className="text-sm font-semibold">{x.dials.fixesTitle}</legend>
      <p className={`${styles.noPrint} mt-0.5 text-xs text-muted-foreground`}>{x.dials.fixesHint}</p>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {fixes.map((fix) => (
          <li key={fix.key}>
            <label className="flex h-full cursor-pointer items-start gap-2.5 rounded-lg border bg-card px-3 py-2 text-sm hover:border-primary/40">
              <input type="checkbox" checked={!skipped.has(fix.key)} onChange={() => onToggle(fix.key)} className="mt-0.5 size-4 shrink-0 accent-primary" />
              <span className="min-w-0">
                <span className="block font-medium">{fix.label}</span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span aria-hidden="true" className={`size-1.5 rounded-full ${SEVERITY_DOT[fix.severity]}`} />
                  {t.severity[fix.severity]} · {fix.effort}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** The fix-first plan: what is shown of the report, by when to do it; locked findings as a count. */
export function FixPlan({
  findings,
  locked,
  onOpen,
  onUnlock,
  x,
  t,
}: {
  findings: ViewFinding[];
  locked: Record<PlanBucket, number>;
  onOpen: (category: AuditCategory, key: string) => void;
  onUnlock: () => void;
  x: ExtraCopy;
  t: Copy;
}) {
  return (
    <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PLAN_BUCKETS.map((bucket, index) => {
        const own = findings.filter((finding) => finding.bucket === bucket);
        return (
          <li key={bucket} className={`${styles.card} flex flex-col rounded-2xl border bg-card p-4`} data-bucket={bucket}>
            <h4 className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs tabular-nums ${index === 0 ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary-strong"}`}>
                {index + 1}
              </span>
              {x.plan.buckets[bucket]}
            </h4>
            {own.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {own.map((finding) => (
                  <li key={finding.key}>
                    <button
                      type="button"
                      onClick={() => onOpen(finding.category, finding.key)}
                      aria-label={x.plan.open.replace("{name}", finding.label)}
                      className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                    >
                      <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${SEVERITY_DOT[finding.severity]}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block leading-snug font-medium">{finding.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t.severity[finding.severity]} · {finding.effort}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : locked[bucket] === 0 ? (
              <p className="mt-3 px-2 text-sm text-muted-foreground">{x.plan.empty}</p>
            ) : null}
            {/* Where little of a group is open, the shape of what waits there: bars, no text. */}
            {own.length < 2 && locked[bucket] > 0 ? (
              <div className={`${styles.noPrint} mt-3 space-y-4 px-2`} aria-hidden="true">
                {BARS.slice(0, Math.min(locked[bucket], 2 - own.length)).map(([title, text], bar) => (
                  <span key={bar} className={styles.lockedBars}>
                    <i style={{ width: `${title + 20}%` }} />
                    <i style={{ width: `${text}%` }} />
                  </span>
                ))}
              </div>
            ) : null}
            {locked[bucket] > 0 ? (
              <button type="button" onClick={onUnlock} className="mt-auto flex w-full items-center gap-2 rounded-lg px-2 pt-3 pb-1 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
                <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                {plural(x.plan.locked, locked[bucket])}
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The blurred rows' shapes, in percent: drawn from the row's place, never from the finding's text. */
const BARS = [
  [58, 90],
  [44, 76],
  [66, 84],
  [50, 94],
] as const;

/** One finding still locked: its area and severity in words, and bars in the shape of text. No text of the finding exists here. */
export function LockedRow({ severity, area, index, t }: { severity: Severity; area?: string; index: number; t: Copy }) {
  const [title, text] = BARS[index % BARS.length];
  return (
    <li className="flex items-start gap-3 px-4 py-3" data-locked="true">
      <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${SEVERITY_CHIP[severity]}`}>{t.severity[severity]}</span>
      <span className="min-w-0 flex-1">
        {area ? <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{area}</span> : null}
        <span className={styles.lockedBars} aria-hidden="true">
          <i style={{ width: `${title}%` }} />
          <i style={{ width: `${text}%` }} />
        </span>
        <span className="sr-only">{t.lockedFinding}</span>
      </span>
    </li>
  );
}

/** Everything still locked in the report: facts counted on the site, then blurred rows, one button for all of it. */
export function LockedOverview({
  total,
  teasers,
  rows,
  onUnlock,
  x,
  t,
}: {
  total: number;
  teasers: ViewTeaser[];
  rows: { key: string; severity: Severity; area: string }[];
  onUnlock: () => void;
  x: ExtraCopy;
  t: Copy;
}) {
  const shown = rows.slice(0, 3);
  return (
    <section className={`${styles.noPrint} grid overflow-hidden rounded-2xl border border-primary/30 bg-primary/[0.05] lg:grid-cols-2`} data-locked-total={total} aria-label={plural(x.locked.title, total)}>
      <div className="flex flex-col items-start p-5 sm:p-6">
        <h3 className="flex items-start gap-2 text-lg font-semibold tracking-tight">
          <Lock className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
          {plural(x.locked.title, total)}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{x.locked.body}</p>
        {teasers.length > 0 ? (
          <div className="mt-4 w-full">
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">{x.locked.counted}</p>
            <ul className="mt-2 space-y-1.5">
              {teasers.map((teaser) => (
                <li key={teaser.label} className="flex items-baseline gap-2.5" data-teaser="true">
                  <span className="min-w-8 text-right text-2xl font-semibold tabular-nums">{teaser.count}</span>
                  <span className="text-sm">{teaser.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <button type="button" onClick={onUnlock} className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
          {t.unlockAll}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="relative border-t border-primary/20 bg-card lg:border-t-0 lg:border-l">
        <ul className="divide-y">
          {shown.map((row, index) => (
            <LockedRow key={row.key} severity={row.severity} area={row.area} index={index} t={t} />
          ))}
        </ul>
        {total > shown.length ? <p className="border-t px-4 py-3 text-sm text-muted-foreground">{plural(x.locked.more, total - shown.length)}</p> : null}
      </div>
    </section>
  );
}
