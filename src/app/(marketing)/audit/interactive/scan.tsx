"use client";

import { AlertTriangle, ArrowRight, Check, Lightbulb, Loader2, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { trackAuditEvent } from "@/lib/audit/interactive/track";
import { SCAN_STEPS, type ScanEvent, type ScanStep } from "@/lib/audit/interactive/types";
import type { AuditLandingCopy } from "@/lib/i18n/audit-landing";
import type { InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import type { AuditScanExtraCopy } from "@/lib/i18n/dec16-audit";

import { AuditStartForm } from "../audit-start-form";
import landing from "../audit-landing.module.css";

type StepState = "waiting" | "running" | "done";
type ErrorKind = Extract<ScanEvent, { type: "error" }>["kind"];

/**
 * Smoothing only: events that arrive in the same instant (the computed
 * steps, a cached result) are drawn one after another this far apart, so the
 * eye can follow them. Nothing advances without a real event from the scan.
 */
const SMOOTH_MS = 260;

export type ScanState = {
  steps: Record<ScanStep, StepState>;
  crawled: number;
  max: number;
  cached: boolean;
  reportId: string | null;
  error: ErrorKind | null;
};

export const INITIAL_SCAN: ScanState = {
  steps: Object.fromEntries(SCAN_STEPS.map((step) => [step, "waiting"])) as Record<ScanStep, StepState>,
  crawled: 0,
  max: 5,
  cached: false,
  reportId: null,
  error: null,
};

/** Applies one event of the scan's stream. Pure, for the tests. */
export function applyScanEvent(state: ScanState, event: ScanEvent): ScanState {
  switch (event.type) {
    case "step":
      return { ...state, steps: { ...state.steps, [event.step]: event.status } };
    case "pages":
      return { ...state, crawled: event.crawled, max: event.max };
    case "cached":
      return { ...state, cached: true };
    case "done":
      return { ...state, reportId: event.reportId };
    case "error":
      return { ...state, error: event.kind };
  }
}

/** How far along, 0-100, from finished steps; the page-reading step counts its pages. */
export function scanPercent(state: ScanState): number {
  let done = 0;
  for (const step of SCAN_STEPS) {
    if (state.steps[step] === "done") done += 1;
    else if (step === "pages" && state.steps.pages === "running") done += Math.min(state.crawled / Math.max(state.max, 1), 0.95);
  }
  return Math.round((done / SCAN_STEPS.length) * 100);
}

/** How long a tip stays before the next one. */
export const TIP_MS = 9000;

/**
 * Short advice beside the real progress (16 Dec ticket). It says nothing
 * about this website and nothing about the progress. It moves on by itself
 * until the reader points at it, tabs to it or asks for the next one, and
 * never by itself when motion is reduced.
 */
export function ScanTips({ copy }: { copy: AuditScanExtraCopy }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const count = copy.tips.length;

  useEffect(() => {
    if (held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), TIP_MS);
    return () => window.clearInterval(timer);
  }, [held, count]);

  return (
    <aside
      className="mt-4 flex items-start gap-3 rounded-xl bg-muted/50 p-3 sm:p-4"
      aria-label={copy.title}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      data-tip={index}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Lightbulb className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">{copy.title}</p>
        {/* Every tip takes its place in one cell, so the box keeps the longest one's height and nothing below it jumps. */}
        <div className="mt-1 grid text-sm">
          {copy.tips.map((tip, position) => (
            <p key={tip} className={`col-start-1 row-start-1 transition-opacity duration-300 motion-reduce:transition-none ${position === index ? "" : "invisible opacity-0"}`} aria-hidden={position === index ? undefined : true}>
              {tip}
            </p>
          ))}
        </div>
        <button type="button" onClick={() => setIndex((index + 1) % count)} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          {copy.next}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

/**
 * The interactive audit's live scan (Dec 12 ticket; the interaction pattern
 * of the reference the client sent: visible steps, a timer, a percentage).
 * Draws the real events streamed by /api/audit/interactive, then opens the
 * report's own page, whose address is the share link.
 */
export function InteractiveScan({
  domain,
  locale,
  copy,
  tips,
  form,
  formAction,
  reportBase,
}: {
  domain: string;
  locale: string;
  copy: InteractiveAuditCopy["scan"];
  tips: AuditScanExtraCopy;
  form: AuditLandingCopy["form"];
  formAction: string;
  /** "/audit/report" or "/es/audit/report". */
  reportBase: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<ScanState>(INITIAL_SCAN);
  const [attempt, setAttempt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const queue = useRef<ScanEvent[]>([]);

  // The stream, read line by line into a queue.
  useEffect(() => {
    const controller = new AbortController();
    queue.current = [];
    trackAuditEvent("audit_scan_start", { domain });

    void (async () => {
      try {
        const response = await fetch("/api/audit/interactive", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ domain, locale }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          queue.current.push({ type: "error", kind: response.status === 404 ? "disabled" : "failed", message: "" });
          return;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finished = false;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const event = JSON.parse(line) as ScanEvent;
              if (event.type === "done" || event.type === "error") finished = true;
              queue.current.push(event);
            } catch {
              // A broken line is skipped; the stream's end decides the outcome.
            }
          }
        }
        if (!finished) queue.current.push({ type: "error", kind: "failed", message: "" });
      } catch {
        if (!controller.signal.aborted) queue.current.push({ type: "error", kind: "failed", message: "" });
      }
    })();

    return () => controller.abort();
  }, [domain, locale, attempt]);

  // The queue, drawn one event per tick (pages counts at once: they are one row).
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = queue.current.shift();
      if (!next) return;
      setState((current) => applyScanEvent(current, next));
      while (queue.current[0]?.type === "pages") {
        const pages = queue.current.shift()!;
        setState((current) => applyScanEvent(current, pages));
      }
    }, SMOOTH_MS);
    return () => window.clearInterval(timer);
  }, [attempt]);

  // The real time it has taken so far.
  const running = !state.reportId && !state.error;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running, attempt]);

  // Finished: open the report (its address is the share link).
  useEffect(() => {
    if (!state.reportId) return;
    trackAuditEvent("audit_scan_complete", { domain, cached: state.cached ? 1 : 0 });
    const timer = window.setTimeout(() => router.replace(`${reportBase}/${state.reportId}`), 500);
    return () => window.clearTimeout(timer);
  }, [state.reportId, state.cached, domain, reportBase, router]);

  useEffect(() => {
    if (state.error) trackAuditEvent("audit_scan_error", { domain, kind: state.error });
  }, [state.error, domain]);

  const percent = state.reportId ? 100 : scanPercent(state);
  const current = SCAN_STEPS.find((step) => state.steps[step] === "running") ?? SCAN_STEPS.find((step) => state.steps[step] === "waiting") ?? "report";
  const stepsDone = SCAN_STEPS.filter((step) => state.steps[step] === "done").length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="text-center">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{copy.eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance break-words sm:text-4xl">{copy.title.replace("{domain}", domain)}</h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground">{copy.intro}</p>
      </div>

      <noscript>
        <p className="mt-6 rounded-lg border px-4 py-3 text-center text-sm">{copy.noscript}</p>
      </noscript>

      {state.error ? (
        <div className="mt-8 space-y-5">
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-4 text-sm" role="alert">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4 text-destructive" aria-hidden="true" />
              {copy.errorTitle}
            </p>
            <p className="mt-1 text-muted-foreground">{copy.errors[state.error]}</p>
            {state.error !== "invalid_url" && state.error !== "disabled" ? (
              <button
                type="button"
                onClick={() => {
                  setState(INITIAL_SCAN);
                  setSeconds(0);
                  setAttempt((value) => value + 1);
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              >
                <RotateCw className="size-3.5" aria-hidden="true" />
                {copy.retry}
              </button>
            ) : null}
          </div>
          <div className={landing.retry}>
            <AuditStartForm strings={form} action={formAction} placeholder={form.placeholder} initialValue={domain} />
          </div>
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border bg-card p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.25)] sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-medium" aria-live="polite">
              {state.reportId ? copy.opening : copy.steps[current]}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {copy.elapsed.replace("{seconds}", String(seconds))} · {percent}%
            </span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={copy.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}% · ${stepsDone}/${SCAN_STEPS.length}`}
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${percent}%` }} />
          </div>

          {/* Beside the real progress. A reused check opens its report at once: nothing to wait for. */}
          {state.cached ? null : <ScanTips copy={tips} />}

          {state.cached ? <p className="mt-4 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{copy.cached}</p> : null}

          <ol className="mt-5 space-y-2">
            {SCAN_STEPS.map((step, index) => {
              const status = state.steps[step];
              return (
                <li
                  key={step}
                  data-step={step}
                  data-status={status}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${status === "running" ? "border-primary/40 bg-primary/[0.04]" : ""}`}
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
                      status === "done"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : status === "running"
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground/60"
                    }`}
                  >
                    {status === "done" ? (
                      <Check className="size-3.5" aria-hidden="true" />
                    ) : status === "running" ? (
                      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <span className="text-[0.7rem] font-semibold tabular-nums">{index + 1}</span>
                    )}
                  </span>
                  <span className={`min-w-0 flex-1 text-sm font-medium ${status === "waiting" ? "text-muted-foreground/70" : ""}`}>
                    {copy.steps[step]}
                    {/* A reused result says how many pages that check read (run.ts); without that count, none rather than "0 of 5". */}
                    {step === "pages" && status !== "waiting" && !(state.cached && state.crawled === 0) ? (
                      <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                        {copy.pagesProgress.replace("{crawled}", String(state.crawled)).replace("{max}", String(state.max))}
                      </span>
                    ) : null}
                  </span>
                  <span className="sr-only">{status === "done" ? copy.done : status === "running" ? copy.running : copy.waiting}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
