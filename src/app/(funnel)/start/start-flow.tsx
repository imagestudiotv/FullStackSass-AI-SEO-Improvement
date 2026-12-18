"use client";

import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock, ExternalLink, FileText, Globe, HelpCircle, Lock, Map as MapIcon, MapPin, PenLine, Search, Sparkles, UserX, Users, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";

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

import type { StartPlanCard, StartPlans } from "./start-plans";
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

const GOAL_ICONS: Record<StartGoal, LucideIcon> = { google: Search, ai: Sparkles, content: FileText, unsure: HelpCircle };
const WRITER_ICONS: Record<StartWriter, LucideIcon> = { nobody: UserX, me: PenLine, team: Users };
const REACH_ICONS: Record<StartReach, LucideIcon> = { local: MapPin, country: MapIcon, world: Globe };

/** What the server hands over (start-page.tsx). */
export type StartContent = { locale: Locale; copy: StartFunnelCopy; field: WebsiteFieldWords; result: StartResult; plans: StartPlans };

/** The server, and the browser's first pass: the answers are not read yet. */
const notReadYet = () => null;

/**
 * The start funnel: one question on each screen, a customer's real figures
 * between them, then what RepGet does for these answers and the free
 * sign-up on the plans /pricing shows (client, 2026-12-17 and 2026-12-18).
 * lib/start-funnel/state.ts holds the order,
 * the addresses and what is carried on; this draws it and moves through it.
 *
 * Moving writes the address with the browser's own history (Next keeps its
 * router in step), so nothing is loaded between two questions, and back and
 * forward work. Nothing here waits or counts down; the one count is the Free
 * plan's places taken, on its card, as /pricing shows it.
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
  plans,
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
            <div className="mx-auto max-w-xl">
              <p className="mb-2 text-sm font-semibold text-primary-strong">{copy.plan.eyebrow}</p>
              {title(format(copy.plan.title, { domain: shownDomain(answers.domain ?? "") }))}
              <ul className="mt-6 grid gap-3.5">
                {answers.goal ? <Point>{copy.plan.goal[answers.goal]}</Point> : null}
                {answers.writer ? <Point>{copy.plan.writer[answers.writer]}</Point> : null}
                {answers.reach ? <Point>{copy.plan.reach[answers.reach]}</Point> : null}
              </ul>
            </div>
            <PlanCards plans={plans} href={(tier) => startSignUpHref(locale, answers.domain ?? "", tier, search)} />
            <TextButton onClick={onBack}>{copy.plan.edit}</TextButton>
          </>
        );
        break;
    }
  }

  return (
    // The plans need the room /pricing gives them; every other screen keeps one narrow column.
    <div className={cn("mx-auto w-full px-5 pt-4 pb-10 sm:pt-8", ready && step === "plan" ? "max-w-6xl" : "max-w-xl")}>
      <div className="mx-auto flex min-h-11 max-w-xl items-center gap-3">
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

/**
 * /pricing's plans (start-plans.ts) in the funnel's look, in /pricing's order:
 * the bundle across the row, then the Monthly / Yearly switch over Free, Grow
 * and Scale. Each button signs up for its plan with the address given.
 * Stacked on a phone, one row from a laptop on.
 */
function PlanCards({ plans, href }: { plans: StartPlans; href: (tier: string) => string }) {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const billing = plans.billing;
  const card = (plan: StartPlanCard) => <PlanCard key={plan.tier} card={plan} period={period} href={href(plan.signUpTier)} />;
  return (
    <section aria-label={billing?.sectionLabel} className="mx-auto mt-9 grid max-w-xl gap-4 lg:max-w-none">
      {plans.cards.filter((plan) => plan.wide).map(card)}
      {billing ? (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <div role="group" aria-label={billing.label} className="inline-flex rounded-full border bg-card p-1">
            {(["monthly", "yearly"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className="min-h-10 rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-primary/40 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                {billing[value]}
              </button>
            ))}
          </div>
          <span className="text-center text-sm font-medium text-primary-strong">{billing.saving}</span>
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">{plans.cards.filter((plan) => !plan.wide).map(card)}</div>
      <a href={plans.compare.href} target="_blank" rel="noopener" className="mx-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline underline-offset-4">
        {plans.compare.label}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </section>
  );
}

/** One plan: its name, price (in the period chosen), button and what it includes. */
function PlanCard({ card, period, href }: { card: StartPlanCard; period: "monthly" | "yearly"; href: string }) {
  return (
    <article
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border bg-card p-5 text-card-foreground sm:p-6",
        card.popular && "border-primary ring-1 ring-primary",
        card.wide && "lg:grid lg:grid-cols-2 lg:gap-x-10",
      )}
    >
      <div className="flex min-w-0 flex-col">
        {card.popular || card.tag ? (
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {card.popular ? <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">{card.popular}</span> : null}
            {card.tag ? <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary-strong">{card.tag}</span> : null}
          </p>
        ) : null}
        <h2 className="mt-3 text-xl font-bold tracking-tight break-words first:mt-0">{card.name}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{card.desc}</p>
        <div className="mt-4">
          {card.badge || card.regular ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              {card.badge ? <span className="rounded-md bg-success-soft px-2 py-0.5 font-bold text-success">{card.badge}</span> : null}
              {card.regular ? (
                <>
                  <del className="text-sm text-muted-foreground tabular-nums">{card.regular[period]}</del>
                  <span className="text-muted-foreground">{card.regular.label}</span>
                </>
              ) : null}
            </p>
          ) : null}
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1">
            <strong className="text-4xl font-bold tracking-tight tabular-nums">{card.price[period]}</strong>
            <span className="text-sm text-muted-foreground">{card.perMonth}</span>
          </p>
          {card.caption ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{card.caption[period]}</p> : null}
        </div>
        <Button asChild variant={card.primary ? "default" : "outline"} className="mt-5 h-auto min-h-12 w-full rounded-2xl py-2 text-base font-semibold whitespace-normal">
          <Link prefetch={false} href={href} aria-label={card.ctaLabel ?? undefined}>
            {card.cta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        {card.counter ? (
          <div className="mt-3 text-xs text-muted-foreground">
            <p>{card.counter.text}</p>
            <div role="progressbar" aria-label={card.counter.label} aria-valuemin={0} aria-valuemax={card.counter.cap} aria-valuenow={card.counter.taken} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${card.counter.percent}%` }} />
            </div>
          </div>
        ) : null}
        {card.note ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{bold(card.note)}</p> : null}
      </div>
      <div className={cn("mt-5 min-w-0 border-t pt-5", card.wide && "lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10")}>
        <h3 className="text-sm font-bold">{card.includedLabel}</h3>
        <ul className="mt-3 grid gap-2.5 text-sm text-muted-foreground">
          {card.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5">
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <span className="min-w-0">{bold(feature)}</span>
            </li>
          ))}
          {card.locked.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 opacity-70">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{bold(feature)}</span>
            </li>
          ))}
        </ul>
        {card.perksTitle ? (
          <>
            <h3 className="mt-5 flex items-center gap-1.5 text-sm font-bold">
              <Sparkles className="size-4 text-primary-strong" aria-hidden="true" />
              {card.perksTitle}
            </h3>
            <ul className="mt-3 grid gap-2.5 text-sm">
              {card.perks.map((perk) => (
                <li key={perk.strong}>
                  <span className="block font-semibold">{perk.strong}</span>
                  <span className="block text-muted-foreground">{perk.small}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </article>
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
