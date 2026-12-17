"use client";

import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock, ExternalLink, FileText, Globe, HelpCircle, Map as MapIcon, MapPin, PenLine, Search, Sparkles, UserX, Users, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, type ReactNode, type Ref } from "react";

import { Button } from "@/components/ui/button";
import { SITE_LANGUAGE_COOKIE, type Locale } from "@/lib/i18n/config";
import type { StartFunnelCopy } from "@/lib/i18n/dec18-website";
import { format } from "@/lib/i18n/format";
import {
  canShow,
  firstOpen,
  nextStep,
  previousStep,
  START_GOALS,
  START_REACH,
  START_WRITERS,
  startSignUpHref,
  stepAddress,
  stepFromPathname,
  stepsFor,
  websiteCreationHref,
  type StartAnswers,
  type StartGoal,
  type StartReach,
  type StartStep,
  type StartWriter,
} from "@/lib/start-funnel/state";
import { readAnswers, saveAnswers, subscribeAnswers } from "@/lib/start-funnel/store";
import { cn } from "@/lib/utils";

import { WebsiteField, type WebsiteFieldWords } from "./website-field";

/** One measure of the case study, already written in the visitor's language. */
export type StartFigure = { before: string; after: string; /** The bar before, in percent of the longer one. */ beforeShare: number; afterShare: number; /** "+134%", only when it grew. */ growth: string | null };

export type StartResult = {
  clicks: StartFigure;
  impressions: StartFigure;
  source: string;
  /** Image Studio and RepGet share an owner, and what the figures do not prove: the case study's own words. */
  ownership: string;
  banner: { src: string; alt: string };
  href: string;
};

export type StartPlan = {
  /** The plan onboarding opens with: Free, or Grow (its free trial) when every Free place is taken. */
  tier: string;
  cta: string;
  note: string;
  includedLabel: string;
  /** The Free card's own list (lib/plans/free-plan.ts), `**bold**` marked. */
  features: string[];
};

const GOAL_ICONS: Record<StartGoal, LucideIcon> = { google: Search, ai: Sparkles, content: FileText, unsure: HelpCircle };
const WRITER_ICONS: Record<StartWriter, LucideIcon> = { nobody: UserX, me: PenLine, team: Users };
const REACH_ICONS: Record<StartReach, LucideIcon> = { local: MapPin, country: MapIcon, world: Globe };

/** What the server hands over (start-page.tsx). */
export type StartContent = { locale: Locale; copy: StartFunnelCopy; field: WebsiteFieldWords; result: StartResult; plan: StartPlan };

/** The server, and the browser's first pass: the answers are not read yet. */
const notReadYet = () => null;

/**
 * The start funnel: one question on each screen, a customer's real figures
 * between them, then what RepGet does for these answers and the free
 * sign-up (client, 2026-12-17). lib/start-funnel/state.ts holds the order,
 * the addresses and what is carried on; this draws it and moves through it.
 *
 * Moving writes the address with the browser's own history (Next keeps its
 * router in step), so nothing is loaded between two questions, and back and
 * forward work. Nothing here waits, counts down or counts people.
 */
export function StartFlow(content: StartContent) {
  const { locale } = content;
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const stored = useSyncExternalStore<StartAnswers | null>(subscribeAnswers, readAnswers, notReadYet);
  const asked = stepFromPathname(pathname);
  const answers = stored ?? {};
  // A later screen opened on its own (a shared link, a new tab) starts at the first question still open.
  const misplaced = stored !== null && !canShow(asked, stored);
  const step = misplaced ? firstOpen(answers) : asked;
  // Until the browser has read the answers, a later screen would be a guess.
  const ready = stored !== null || step === "site";
  const shown = ready ? (step === "website" && answers.hasWebsite === "no" ? "no-website" : step) : null;

  const heading = useRef<HTMLHeadingElement>(null);
  /** The screens passed through on this page, to go back to one rather than add it again. */
  const trail = useRef<StartStep[]>([]);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (misplaced) window.history.replaceState(null, "", stepAddress(locale, step, window.location.search));
  }, [misplaced, step, locale]);

  // For sign-up, whose address cannot say which language this visitor reads (as components/marketing-nav.tsx).
  useEffect(() => {
    document.cookie = `${SITE_LANGUAGE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
  }, [locale]);

  // The tab's title names the question, before the page view is reported; from the second screen on, the heading is read out.
  useEffect(() => {
    if (!shown || misplaced) return;
    const name = heading.current?.textContent;
    if (name) document.title = `${name} | RepGet`;
    if (last.current === shown) return;
    const first = last.current === null;
    last.current = shown;
    const passed = trail.current;
    if (passed.at(-2) === step) passed.pop();
    else if (passed.at(-1) !== step) passed.push(step);
    if (first) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step, shown, misplaced]);

  function open(target: StartStep) {
    window.history.pushState(null, "", stepAddress(locale, target, window.location.search));
  }

  function answer(changes: StartAnswers) {
    const next = { ...answers, ...changes };
    saveAnswers(next);
    const target = nextStep(step, next);
    if (target) open(target);
  }

  function back() {
    const previous = previousStep(step, answers);
    if (!previous) return;
    if (trail.current.at(-2) === previous) window.history.back();
    else open(previous);
  }

  /** The other half of the website screen: with an address, or without a website. */
  function changeWebsite(hasWebsite: "yes" | "no") {
    const next: StartAnswers = { ...answers, hasWebsite };
    saveAnswers(next);
    const target = firstOpen(next);
    // With a website there may be one more question first: who writes for it.
    if (hasWebsite === "yes" && !canShow(step, next)) open(target);
  }

  return (
    <StartView {...content} step={step} ready={ready} answers={answers} search={search} headingRef={heading} onAnswer={answer} onBack={back} onWebsite={changeWebsite} />
  );
}

/** One screen, drawn from its props alone. */
export function StartView({
  locale,
  copy,
  field,
  result,
  plan,
  step,
  ready,
  answers,
  search,
  headingRef,
  onAnswer,
  onBack,
  onWebsite,
}: StartContent & {
  step: StartStep;
  /** False until the browser has read the answers: the frame without a question. */
  ready: boolean;
  answers: StartAnswers;
  /** The address's query, for its campaign tags. */
  search: string;
  headingRef?: Ref<HTMLHeadingElement>;
  /** An answer (or none, on a screen without a question): saves it and goes on. */
  onAnswer: (changes: StartAnswers) => void;
  onBack: () => void;
  onWebsite: (hasWebsite: "yes" | "no") => void;
}) {
  const steps = stepsFor(answers);
  const position = steps.indexOf(step) + 1;
  const previous = previousStep(step, answers);
  const progress = format(copy.progress, { step: position, total: steps.length });
  const title = (text: string, id?: string) => (
    <h1 ref={headingRef} id={id} tabIndex={-1} className="text-[1.75rem] leading-tight font-bold tracking-tight text-balance break-words outline-none sm:text-4xl">
      {text}
    </h1>
  );
  const lead = (text: string) => <p className="mt-3 text-base leading-relaxed text-muted-foreground">{text}</p>;

  let screen: ReactNode = null;
  if (ready) {
    switch (step) {
      case "site":
        screen = (
          <>
            {title(copy.site.title)}
            {lead(copy.site.lead)}
            <Answers
              options={[
                { value: "yes", icon: Globe, ...copy.site.yes },
                { value: "no", icon: Clock, ...copy.site.no },
              ]}
              chosen={answers.hasWebsite}
              onChoose={(hasWebsite) => onAnswer({ hasWebsite })}
            />
          </>
        );
        break;
      case "goal":
        screen = (
          <>
            {title(copy.goal.title)}
            {lead(copy.goal.lead)}
            <Answers options={START_GOALS.map((value) => ({ value, icon: GOAL_ICONS[value], ...copy.goal.options[value] }))} chosen={answers.goal} onChoose={(goal) => onAnswer({ goal })} />
          </>
        );
        break;
      case "writer":
        screen = (
          <>
            {title(copy.writer.title)}
            {lead(copy.writer.lead)}
            <Answers options={START_WRITERS.map((value) => ({ value, icon: WRITER_ICONS[value], ...copy.writer.options[value] }))} chosen={answers.writer} onChoose={(writer) => onAnswer({ writer })} />
          </>
        );
        break;
      case "reach":
        screen = (
          <>
            {title(copy.reach.title)}
            {lead(copy.reach.lead)}
            <Answers options={START_REACH.map((value) => ({ value, icon: REACH_ICONS[value], ...copy.reach.options[value] }))} chosen={answers.reach} onChoose={(reach) => onAnswer({ reach })} />
          </>
        );
        break;
      case "result":
        screen = (
          <>
            <p className="mb-2 text-sm font-semibold text-primary-strong">{copy.result.eyebrow}</p>
            {title(copy.result.title)}
            <Image src={result.banner.src} alt={result.banner.alt} width={640} height={427} sizes="(max-width: 640px) 100vw, 560px" className="mt-5 aspect-[16/8] w-full rounded-2xl object-cover" />
            <div className="mt-4 grid gap-3">
              <Figure label={copy.result.clicks} before={copy.result.before} after={copy.result.after} figure={result.clicks} />
              <Figure label={copy.result.impressions} before={copy.result.before} after={copy.result.after} figure={result.impressions} />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {result.source} {result.ownership}{" "}
              <a href={result.href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2">
                {copy.result.story}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </p>
            <Button type="button" onClick={() => onAnswer({})} className="mt-6 h-13 w-full rounded-2xl text-base font-semibold">
              {copy.continue}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </>
        );
        break;
      case "website":
        screen =
          answers.hasWebsite === "no" ? (
            <>
              {title(copy.noWebsite.title)}
              {lead(copy.noWebsite.lead)}
              <ul className="mt-6 grid gap-3">
                {copy.noWebsite.points.map((point) => (
                  <Point key={point}>{point}</Point>
                ))}
              </ul>
              <Button asChild className="mt-7 h-13 w-full rounded-2xl text-base font-semibold">
                <Link prefetch={false} href={websiteCreationHref(locale, search)}>
                  {copy.noWebsite.cta}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <TextButton onClick={() => onWebsite("yes")}>{copy.noWebsite.have}</TextButton>
            </>
          ) : (
            <>
              {title(copy.website.title, "start-website")}
              {lead(copy.website.lead)}
              <WebsiteField id="start-website" initial={answers.domain ?? ""} words={field} submit={copy.continue} onWebsite={(domain) => onAnswer({ domain })} />
              {/* The same address, now without a website: that screen's other half. */}
              <TextButton onClick={() => onWebsite("no")}>{copy.website.none}</TextButton>
            </>
          );
        break;
      case "plan":
        screen = (
          <>
            <p className="mb-2 text-sm font-semibold text-primary-strong">{copy.plan.eyebrow}</p>
            {title(format(copy.plan.title, { domain: shownDomain(answers.domain ?? "") }))}
            <ul className="mt-6 grid gap-3.5">
              {answers.goal ? <Point>{copy.plan.goal[answers.goal]}</Point> : null}
              {answers.writer ? <Point>{copy.plan.writer[answers.writer]}</Point> : null}
              {answers.reach ? <Point>{copy.plan.reach[answers.reach]}</Point> : null}
            </ul>
            <Button asChild className="mt-7 h-13 w-full rounded-2xl text-base font-semibold">
              <Link prefetch={false} href={startSignUpHref(locale, answers.domain ?? "", plan.tier, search)}>
                {plan.cta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <p className="mt-3 text-center text-sm text-muted-foreground">{plan.note}</p>
            {plan.features.length > 0 ? (
              <section className="mt-7 rounded-2xl border bg-card p-5">
                <h2 className="text-sm font-bold">{plan.includedLabel}</h2>
                <ul className="mt-3 grid gap-2.5 text-sm text-muted-foreground">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                      <span>{bold(feature)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <TextButton onClick={onBack}>{copy.plan.edit}</TextButton>
          </>
        );
        break;
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-5 pt-4 pb-10 sm:pt-8">
      <div className="flex min-h-11 items-center gap-3">
        {previous ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={copy.back}
            className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-primary/40"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
        ) : null}
        <div role="progressbar" aria-label={progress} aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={position} aria-valuetext={progress} className="flex flex-1 gap-1.5">
          {steps.map((name, index) => (
            <span key={name} className={cn("h-1.5 flex-1 rounded-full", index < position ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <span aria-hidden="true" className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
          {position}/{steps.length}
        </span>
      </div>
      <div className="mt-7 min-h-[60svh] sm:mt-10">{screen}</div>
    </div>
  );
}

/** "https://www.example.com/shop" -> "example.com": what the visitor calls their website. */
function shownDomain(domain: string): string {
  return domain
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0];
}

/** `**words**` in bold, as the plan cards write them. */
function bold(text: string): ReactNode {
  return text.split("**").map((part, index) => (index % 2 ? <strong key={index} className="font-semibold text-foreground">{part}</strong> : part));
}

/** The answers: plain buttons, so one press (or Enter) answers and moves on. The one given before is marked. */
function Answers<T extends string>({
  options,
  chosen,
  onChoose,
}: {
  options: { value: T; icon: LucideIcon; label: string; note: string }[];
  chosen: T | undefined;
  onChoose: (value: T) => void;
}) {
  return (
    <ul className="mt-7 grid gap-3">
      {options.map(({ value, icon: Icon, label, note }) => (
        <li key={value}>
          <button
            type="button"
            aria-pressed={chosen === value}
            onClick={() => onChoose(value)}
            className="group flex min-h-[4.75rem] w-full items-center gap-4 rounded-2xl border bg-card p-4 text-left text-card-foreground transition-colors outline-none hover:border-primary focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30 aria-pressed:border-primary aria-pressed:bg-primary/5"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-strong">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base leading-snug font-semibold">{label}</span>
              <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{note}</span>
            </span>
            {chosen === value ? (
              <Check className="size-5 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Point({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-base leading-snug">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-strong">
        <Check className="size-3.5" aria-hidden="true" />
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mx-auto mt-3 flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-primary/40"
    >
      {children}
    </button>
  );
}

function Figure({ label, before, after, figure }: { label: string; before: string; after: string; figure: StartFigure }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="flex items-baseline justify-between gap-3 text-sm font-semibold">
        {label}
        {figure.growth ? <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success tabular-nums">{figure.growth}</span> : null}
      </p>
      <dl className="mt-3 grid gap-2.5 text-sm">
        <Bar name={before} value={figure.before} share={figure.beforeShare} className="bg-muted-foreground/40" />
        <Bar name={after} value={figure.after} share={figure.afterShare} className="bg-primary" />
      </dl>
    </div>
  );
}

function Bar({ name, value, share, className }: { name: string; value: string; share: number; className: string }) {
  return (
    <div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">{name}</dt>
        <dd className="font-semibold tabular-nums">{value}</dd>
      </div>
      <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", className)} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}
