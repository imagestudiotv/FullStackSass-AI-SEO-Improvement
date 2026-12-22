"use client";

import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { SITE_LANGUAGE_COOKIE, type Locale } from "@/lib/i18n/config";
import type { PlanFunnelCopy } from "@/lib/i18n/dec22-plan-funnel";
import { format } from "@/lib/i18n/format";
import { startSignUpHref } from "@/lib/start-funnel/state";

import type { StartPlanCard, StartPlans } from "../start/start-plans";
import {
  canShow,
  EMPTY_ANSWERS,
  firstOpen,
  plural,
  SAMPLE_NETWORKS,
  stepAddress,
  stepFromPathname,
  websiteHost,
  weeklyPieces,
  type PlanAnswers,
  type SampleCalendar,
} from "./plan-logic";

/** The case study's figures, already written in the visitor's language (plan-page.tsx). */
export type PlanFigure = { before: string; after: string; rise: string; share: number };

/** What the server hands over (plan-page.tsx). */
export type PlanContent = {
  locale: Locale;
  copy: PlanFunnelCopy;
  calendar: SampleCalendar;
  weekdays: string[];
  proof: { visits: PlanFigure; impressions: PlanFigure; fine: string; href: string; photo: { src: string; width: number; height: number } };
  plans: StartPlans;
  home: string;
};

const STORE_KEY = "repget.plan-funnel";

function readStored(): PlanAnswers {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "null") as Partial<PlanAnswers> | null;
    if (!raw) return EMPTY_ANSWERS;
    const picks = Array.isArray(raw.picks) ? raw.picks.slice(0, 4).map((n) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) < 4 ? (n as number) : undefined)) : [];
    const hours = Number.isInteger(raw.hours) && (raw.hours as number) >= 1 && (raw.hours as number) <= 10 ? (raw.hours as number) : 3;
    const domain = typeof raw.domain === "string" ? (websiteHost(raw.domain) ?? "") : "";
    return { picks, hours, domain };
  } catch {
    return EMPTY_ANSWERS;
  }
}

function store(answers: PlanAnswers) {
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(answers));
  } catch {
    // A browser that keeps nothing still moves through the screens.
  }
}

/**
 * The 30-day plan funnel (client, 22 Dec 2026: "one more engaging landing
 * funnel", design RepGet-Website-Funnel.html, ported as drawn): a month of
 * sample activity, four questions, the hours, the pace, the website, a real
 * customer's figures, the plans /pricing sells, then the visitor's plan to
 * print. The answers stay in this tab (sessionStorage); nothing is sent
 * until the visitor signs up on a plan.
 *
 * Moving writes the address with the browser's own history (plan-logic.ts),
 * so back and forward work and each screen is counted as a page view.
 */
export function PlanFlow(content: PlanContent) {
  const { locale } = content;
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [answers, setAnswers] = useState<PlanAnswers>(EMPTY_ANSWERS);
  const [loaded, setLoaded] = useState(false);
  const asked = stepFromPathname(pathname);
  const misplaced = loaded && !canShow(asked, answers);
  const step = misplaced ? firstOpen(answers) : asked;
  // Until the browser has read the answers, a later screen would be a guess.
  const ready = loaded || asked === 0;

  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const trail = useRef<number[]>([]);
  const last = useRef<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab's answers can only be read in the browser
    setAnswers(readStored());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (misplaced) window.history.replaceState(null, "", stepAddress(locale, step, window.location.search));
  }, [misplaced, step, locale]);

  // For sign-up, whose address cannot say which language this visitor reads (as the start funnel).
  useEffect(() => {
    document.cookie = `${SITE_LANGUAGE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
  }, [locale]);

  // A new screen: the tab names it, the page starts at the top and, from the second screen on, its heading is read out.
  useEffect(() => {
    if (!ready || misplaced) return;
    const name = heading.current?.textContent;
    if (name) document.title = `${name} | RepGet`;
    if (last.current === step) return;
    const first = last.current === null;
    last.current = step;
    const passed = trail.current;
    if (passed.at(-2) === step) passed.pop();
    else if (passed.at(-1) !== step) passed.push(step);
    if (first) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step, ready, misplaced]);

  const save = useCallback((next: PlanAnswers) => {
    setAnswers(next);
    store(next);
  }, []);

  const go = useCallback(
    (target: number) => {
      window.history.pushState(null, "", stepAddress(locale, target, window.location.search));
    },
    [locale],
  );

  function back() {
    if (step <= 0) return;
    if (trail.current.at(-2) === step - 1) window.history.back();
    else go(step - 1);
  }

  function restart() {
    save(EMPTY_ANSWERS);
    trail.current = [];
    go(0);
  }

  if (!ready) return <main className="rgf" ref={root} data-page={asked} />;

  return <PlanView content={content} step={step} answers={answers} save={save} go={go} back={back} restart={restart} search={search} heading={heading} root={root} />;
}

/** One screen with the design's header and progress, drawn from the answers (kept apart from the browser's state so every screen can be rendered in tests). */
export function PlanView(props: {
  content: PlanContent;
  step: number;
  answers: PlanAnswers;
  save: (next: PlanAnswers) => void;
  go: (step: number) => void;
  back: () => void;
  restart: () => void;
  search: string;
  heading?: React.RefObject<HTMLHeadingElement | null>;
  root?: React.RefObject<HTMLElement | null>;
}) {
  const { content, step } = props;
  const { copy } = content;
  const fallbackHeading = useRef<HTMLHeadingElement>(null);
  const fallbackRoot = useRef<HTMLElement>(null);
  const heading = props.heading ?? fallbackHeading;
  const root = props.root ?? fallbackRoot;
  const label = step < 6 ? format(copy.stepOf, { n: step }) : copy.stepNames[(["pace", "website", "results", "plans", "plan"] as const)[step - 6]];

  return (
    <main className="rgf" ref={root} data-page={step}>
      {step === 0 ? (
        <header>
          <Orbit ids={[2, 4, 3, 7, 5, 6]} />
          <Brand />
          <Orbit ids={[6, 5, 7, 3, 4, 2]} />
        </header>
      ) : (
        <>
          <header>
            <button type="button" className="plain" style={{ margin: 0 }} onClick={props.back}>
              ← {copy.back}
            </button>
            <Brand />
            <small style={{ margin: 0 }}>{label}</small>
          </header>
          <div className="progress" role="progressbar" aria-label={copy.progress} aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.min(step, 5)}>
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} className={i < step ? "done" : ""} />
            ))}
          </div>
        </>
      )}
      <section key={step}>
        <Screen content={content} step={step} answers={props.answers} save={props.save} go={props.go} restart={props.restart} search={props.search} heading={heading} root={root} />
      </section>
    </main>
  );
}

function Brand() {
  return (
    <div className="brand">
      <Image src="/images/repget-mark.png" alt="" width={28} height={31} priority style={{ width: 28, height: 31 }} />
      RepGet
    </div>
  );
}

function Screen(props: {
  content: PlanContent;
  step: number;
  answers: PlanAnswers;
  save: (next: PlanAnswers) => void;
  go: (step: number) => void;
  restart: () => void;
  search: string;
  heading: React.RefObject<HTMLHeadingElement | null>;
  root: React.RefObject<HTMLElement | null>;
}) {
  const { content, step, answers, save, go, heading } = props;
  const { copy, locale } = content;
  const next = () => go(step + 1);
  const cta = (text: string, onClick: () => void = next) => (
    <button type="button" className="cta" onClick={onClick}>
      {text}
    </button>
  );

  if (step === 0) {
    return (
      <>
        <h1 ref={heading} tabIndex={-1}>
          {copy.hero.title}
          <br />
          <em>{copy.hero.highlight}</em>
        </h1>
        <p>{copy.hero.lede}</p>
        <Calendar content={content} root={props.root} />
        {cta(copy.hero.cta)}
        <small>{copy.hero.note}</small>
      </>
    );
  }

  if (step <= 4) {
    const question = copy.questions[step - 1];
    return (
      <div className="quiz">
        <h1 ref={heading} tabIndex={-1}>
          {question.title}
        </h1>
        <p className="why">{question.why}</p>
        {question.options.map((option, i) => (
          <button
            key={option}
            type="button"
            className="opt"
            aria-pressed={answers.picks[step - 1] === i}
            onClick={() => {
              const picks = [...answers.picks];
              picks[step - 1] = i;
              save({ ...answers, picks });
              next();
            }}
          >
            <Illustration step={step} i={i} />
            <span>{option}</span>
          </button>
        ))}
        <small className="hint">
          {copy.pick} <b aria-hidden="true">→</b>
        </small>
      </div>
    );
  }

  if (step === 5) {
    return (
      <div className="quiz">
        <h1 ref={heading} tabIndex={-1}>
          {copy.time.title}
        </h1>
        <p>{copy.time.lede}</p>
        <div className="card">
          <div className="metric" aria-hidden="true">
            {format(copy.time.amount, { n: answers.hours })}
          </div>
          <input
            aria-label={copy.time.label}
            aria-valuetext={format(copy.time.amount, { n: answers.hours })}
            type="range"
            min={1}
            max={10}
            value={answers.hours}
            onChange={(event) => save({ ...answers, hours: Number(event.target.value) })}
          />
          <div className="row">
            {copy.time.min}
            <span>{copy.time.max}</span>
          </div>
        </div>
        {cta(copy.time.cta)}
      </div>
    );
  }

  const [business = 0, goal = 0, blocker = 0, cadence = 0] = answers.picks;
  const n = weeklyPieces(answers);
  const total = n * 4;
  const focus = copy.focus[goal];

  if (step === 6) {
    return (
      <>
        <h1 ref={heading} tabIndex={-1}>
          {copy.pace.title} <em>{copy.pace.highlight}</em>
        </h1>
        <p>{plural(copy.pace.sub, answers.hours, locale, { focus })}</p>
        <div className="card">
          <strong style={{ fontSize: 24 }}>{plural(copy.pace.total, total, locale)}</strong>
          <small style={{ textAlign: "left" }}>{copy.pace.chart}</small>
          <PaceChart n={n} week={copy.pace.week} />
          <p>
            {plural(copy.pace.each, n, locale)} {copy.pace.cadence[cadence === 0 ? 0 : cadence === 1 ? 1 : 2]}
          </p>
        </div>
        {cta(copy.pace.cta)}
      </>
    );
  }

  if (step === 7) return <WebsiteStep copy={copy} answers={answers} save={save} onDone={next} heading={heading} />;

  if (step === 8) {
    const { proof } = content;
    return (
      <div className="story">
        <b className="eyebrow">{copy.proof.eyebrow}</b>
        <h1 ref={heading} tabIndex={-1}>
          {copy.proof.title}
        </h1>
        <div className="photo">
          <Image src={proof.photo.src} alt={copy.proof.photoAlt} width={proof.photo.width} height={proof.photo.height} sizes="(max-width: 600px) 126vw, 700px" loading="eager" />
        </div>
        {(
          [
            [copy.proof.visits, proof.visits],
            [copy.proof.shown, proof.impressions],
          ] as const
        ).map(([name, figure]) => (
          <div className="stat" key={name}>
            <div className="row">
              <b>{name}</b>
              <span className="pill">{figure.rise}</span>
            </div>
            <div className="row">
              {copy.proof.before}
              <b>{figure.before}</b>
            </div>
            <div className="track" style={{ width: `${figure.share}%` }} />
            <div className="row">
              {copy.proof.latest}
              <b>{figure.after}</b>
            </div>
            <div className="track orange" />
          </div>
        ))}
        <p className="fine">
          {proof.fine}{" "}
          <a target="_blank" rel="noopener" href={proof.href}>
            {copy.proof.read} →
          </a>
        </p>
        {cta(copy.proof.cta)}
      </div>
    );
  }

  if (step === 9) return <PlansStep content={content} answers={answers} go={go} search={props.search} heading={heading} />;

  // The plan.
  const t = copy.plan;
  const weeks = [
    `${format(t.first[goal], { topic: t.topics[business] })} ${cadence < 2 ? t.fresh : t.refresh}`,
    t.publish[goal],
    t.habit[blocker],
    format(t.review, { metric: t.metric[goal] }),
  ];
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        {t.title} <em>{t.highlight}</em>
        {t.titleEnd ? ` ${t.titleEnd}` : ""}
      </h1>
      <p>
        {copy.questions[0].options[business]} · {focus}
      </p>
      <div className="card">
        <div className="row">
          <strong>{plural(t.planned, total, locale)}</strong>
          <span className="pill">{format(t.hours, { n: answers.hours })}</span>
        </div>
        {weeks.map((text, i) => (
          <div className="week" key={i}>
            <b>{format(t.week, { n: i + 1, pieces: plural(t.pieces, n, locale) })}</b>
            {text}
          </div>
        ))}
        <small>
          {n > 1 ? plural(t.adapt, n - 1, locale) : t.single} {t.tail}
        </small>
      </div>
      {cta(t.print, () => window.print())}
      <a href={content.home} style={{ display: "block", textAlign: "center", color: "#c94200", padding: 12 }}>
        {t.explore} →
      </a>
      <button type="button" className="plain" onClick={props.restart}>
        {t.again}
      </button>
    </>
  );
}

function WebsiteStep({ copy, answers, save, onDone, heading }: { copy: PlanFunnelCopy; answers: PlanAnswers; save: (next: PlanAnswers) => void; onDone: () => void; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const [value, setValue] = useState(answers.domain);
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  function submit(event: FormEvent) {
    event.preventDefault();
    const host = websiteHost(value);
    if (!host) {
      setError(copy.website.error);
      field.current?.focus();
      return;
    }
    save({ ...answers, domain: host });
    onDone();
  }
  return (
    <div className="quiz">
      <div className="globe" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="20" cy="20" r="16" />
          <ellipse cx="20" cy="20" rx="7" ry="16" />
          <path d="M4 20h32M7 11Q20 16 33 11M7 29Q20 24 33 29" />
        </svg>
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {copy.website.title} <em>{copy.website.highlight}</em>
      </h1>
      <p>{copy.website.lede}</p>
      <form className="card" onSubmit={submit} noValidate>
        <label htmlFor="website">
          <b>{copy.website.label}</b>
        </label>
        <input
          ref={field}
          id="website"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={copy.website.placeholder}
          required
          aria-describedby="err"
          aria-invalid={error ? true : undefined}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div role="alert" id="err">
          {error}
        </div>
        <button type="submit" className="cta">
          {copy.website.cta}
        </button>
        <small>{copy.website.note}</small>
      </form>
    </div>
  );
}

function PlansStep({ content, answers, go, search, heading }: { content: PlanContent; answers: PlanAnswers; go: (step: number) => void; search: string; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const { copy, plans, locale } = content;
  const [yearly, setYearly] = useState(false);
  const [business = 0, goal = 0] = answers.picks;
  const period = yearly && plans.billing ? "yearly" : "monthly";
  // The design's classes: t1 the highlighted plan (Grow), t3 the wide bundle.
  const cls = (card: StartPlanCard, i: number) => (card.wide ? "t3" : card.primary ? "t1" : i === 0 ? "t0" : "t2");
  return (
    <>
      <div className="summary">
        <b className="eyebrow">{copy.summary.eyebrow}</b>
        <h1 ref={heading} tabIndex={-1}>
          {copy.summary.title}
          <br />
          {copy.summary.forSite} <em>{answers.domain}</em>
        </h1>
        <ul>
          <li>{copy.summary.goals[goal]}</li>
          <li>{copy.summary.drafts}</li>
          <li>{copy.summary.business[business]}</li>
        </ul>
        <button type="button" className="plain" onClick={() => go(10)}>
          {copy.summary.view} →
        </button>
      </div>
      {plans.billing ? (
        <div className="period">
          <div role="group" aria-label={plans.billing.label}>
            {[plans.billing.monthly, plans.billing.yearly].map((name, i) => (
              <button key={name} type="button" aria-pressed={yearly === Boolean(i)} onClick={() => setYearly(Boolean(i))}>
                {name}
              </button>
            ))}
          </div>
          <b>{plans.billing.saving}</b>
        </div>
      ) : null}
      <div className="offers">
        {plans.cards.map((card, i) => (
          <article key={card.tier} className={`tier ${cls(card, i)}`}>
            <div>
              {card.tag ? <b className="tag">{card.tag}</b> : null}
              <h2>{card.name}</h2>
              <p>{card.desc}</p>
              {card.badge ? <div className="deal">{card.badge}</div> : null}
              <div className="money">
                {card.price[period]}
                <span> {card.perMonth}</span>
              </div>
              {card.caption ? <div className="fine">{card.caption[period]}</div> : null}
              <a className="purchase" href={startSignUpHref(locale, answers.domain, card.tier, search)} aria-label={card.ctaLabel ?? undefined}>
                {card.cta} →
              </a>
              {card.note ? (
                <div className="fine">
                  <Marked text={card.note} />
                </div>
              ) : null}
            </div>
            <div className="benefits">
              <b>{card.includedLabel}</b>
              <ul>
                {card.features.map((feature) => (
                  <li key={feature}>
                    <Marked text={feature} />
                  </li>
                ))}
                {card.perks.map((perk) => (
                  <li key={perk.strong}>
                    {perk.strong}
                    {perk.small ? ` · ${perk.small}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
      <div className="foot">
        <small>{copy.summary.confirm}</small>
        <a target="_blank" rel="noopener" href={plans.compare.href}>
          {plans.compare.label} →
        </a>
        <button type="button" className="plain" onClick={() => go(7)}>
          {copy.summary.change}
        </button>
      </div>
    </>
  );
}

/** `**bold**` in /pricing's words. */
function Marked({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
  return <>{parts}</>;
}

// ------------------------------------------------------------------ the calendar

const BADGE_ART = [
  '<path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4" stroke="white" fill="none" stroke-width="1.7"/>',
  '<text x="12" y="17" font-size="17">@</text>',
  '<rect x="4" y="4" width="16" height="16" rx="5" stroke="white" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="4" stroke="white" stroke-width="2" fill="none"/><circle cx="17" cy="7" r="1.2"/>',
  '<text x="12" y="18" font-size="17">in</text>',
  '<text x="12" y="23" font-size="25">f</text>',
  '<text x="12" y="19" font-size="19" font-style="italic">P</text>',
  '<path d="M9 6L19 12L9 18Z"/>',
  '<path d="M5 5L17 19H20L9 5ZM5 19L19 5" stroke="white" fill="none" stroke-width="1.5"/>',
];
const BADGE_BG = ["#ff5715", "#13865f", "linear-gradient(25deg,#ffb009,#ff196d,#8437ee)", "#0866bc", "#1864f6", "#df0020", "#ff1020", "#121214"];

function Badge({ i }: { i: number }) {
  return (
    <span className="network" style={{ background: BADGE_BG[i] }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="white" textAnchor="middle" fontWeight="bold" dangerouslySetInnerHTML={{ __html: BADGE_ART[i] }} />
    </span>
  );
}

function Orbit({ ids }: { ids: number[] }) {
  return (
    <div className="orbit" aria-hidden="true">
      <div>
        {ids.concat(ids).map((id, i) => (
          <Badge key={i} i={id} />
        ))}
      </div>
    </div>
  );
}

function noteTitle(kind: number, copy: PlanFunnelCopy): string {
  if (kind === 0) return copy.calendar.article;
  if (kind === 1) return copy.calendar.mention;
  return format(copy.calendar.post, { network: SAMPLE_NETWORKS[kind] });
}

function Calendar({ content, root }: { content: PlanContent; root: React.RefObject<HTMLElement | null> }) {
  const { calendar, copy, locale, weekdays } = content;
  const c = copy.calendar;
  const box = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(1);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const tour = useRef(0);
  const days = calendar.days.length;
  const kindOf = (day: number) => calendar.days[day - 1]?.kind ?? -1;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's motion setting is only known in the browser
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // The notice walks through the month every 2.3 s (design advance()), while the tab is in view and nobody paused it.
  useEffect(() => {
    if (still || paused || calendar.tour.length === 0) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      tour.current = (tour.current + 1) % calendar.tour.length;
      setShown(calendar.tour[tour.current]);
    }, 2300);
    return () => window.clearInterval(timer);
  }, [still, paused, calendar.tour]);

  // The day's badge flies from the notice to its day, and the day lifts (design advance()).
  useEffect(() => {
    if (shown === 1 && tour.current === 0) return;
    const holder = notice.current;
    const tile = box.current?.querySelector<HTMLElement>(`[data-day="${shown}"]`);
    const badge = tile?.querySelector<HTMLElement>(".network");
    const from = holder?.firstElementChild as HTMLElement | null;
    const into = root.current;
    if (!holder || !tile || !badge || !from || !into || typeof holder.animate !== "function") return;
    holder.animate([{ opacity: 0, transform: "translateY(9px)" }, { opacity: 1, transform: "none" }], { duration: 380 });
    const dest = badge.getBoundingClientRect();
    const src = from.getBoundingClientRect();
    const dx = src.left + src.width / 2 - dest.left - dest.width / 2;
    const dy = src.top + src.height / 2 - dest.top - dest.height / 2;
    const logo = badge.cloneNode(true) as HTMLElement;
    into.append(logo);
    Object.assign(logo.style, { position: "fixed", left: `${dest.left}px`, top: `${dest.top}px`, width: `${dest.width}px`, height: `${dest.height}px`, zIndex: "12", pointerEvents: "none", right: "auto", bottom: "auto" });
    logo.animate(
      [{ transform: `translate(${dx}px,${dy}px) scale(1.6)` }, { transform: `translate(${dx * 0.45 + 24}px,${dy * 0.32}px) scale(2.15) rotate(12deg)`, offset: 0.52 }, { transform: "scale(1)" }],
      { duration: 690, easing: "ease-in-out" },
    ).onfinish = () => logo.remove();
    tile.style.zIndex = "5";
    tile.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.19) rotate(-4deg)", boxShadow: "0 0 0 2px white,0 0 0 4px #ff692e,0 6px 16px #38110036", offset: 0.27 },
        { transform: "scale(1.1)", offset: 0.8 },
        { transform: "scale(1)" },
      ],
      { delay: 580, duration: 1320 },
    ).onfinish = () => {
      tile.style.zIndex = "";
    };
    return () => logo.remove();
  }, [shown, root]);

  function toggle() {
    const next = !paused;
    setPaused(next);
    root.current?.getAnimations({ subtree: true }).forEach((animation) => (next ? animation.pause() : animation.play()));
  }

  const shownKind = kindOf(shown);
  return (
    <div className="calendar card" ref={box} role="group" aria-label={format(c.label, { month: calendar.month })}>
      <div className="row">
        <strong>{calendar.month}</strong>
        <span className="pill">{plural(c.active, calendar.counts.active, locale)}</span>
      </div>
      <div className="grid">
        {weekdays.map((name) => (
          <div key={name} aria-hidden="true">
            {name}
          </div>
        ))}
        {Array.from({ length: calendar.lead }, (_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {calendar.days.map((day, j) =>
          day.kind < 0 ? (
            <div key={day.day} className="date">
              {day.day}
            </div>
          ) : (
            <div
              key={day.day}
              data-day={day.day}
              aria-label={`${day.day}: ${noteTitle(day.kind, copy)}`}
              role="img"
              className={`event ${day.design}`}
              style={{ ["--delay" as string]: `${j * 0.042}s`, ["--tilt" as string]: `${[-4, 3, -2, 4, -3][j % 5]}deg` }}
            >
              <small>{day.day}</small>
              {day.kind === 0 ? (
                <>
                  <i />
                  <b />
                </>
              ) : (
                <strong>{day.label}</strong>
              )}
              <Badge i={day.kind} />
            </div>
          ),
        )}
      </div>
      <div className="legend">
        <span>{plural(c.articles, calendar.counts.articles, locale)}</span>
        <span>{plural(c.posts, calendar.counts.posts, locale)}</span>
        <span>{plural(c.mentions, calendar.counts.mentions, locale)}</span>
      </div>
      <div className="activity">
        <div id="notice" ref={notice}>
          {shownKind >= 0 ? <Badge i={shownKind} /> : null}
          <div>
            <strong>{shownKind >= 0 ? noteTitle(shownKind, copy) : ""}</strong>
            <div>{format(c.day, { day: shown, days })}</div>
          </div>
        </div>
        <button id="pause" type="button" hidden={still} data-paused={paused ? "" : undefined} aria-label={paused ? c.resume : c.pause} onClick={toggle}>
          Ⅱ
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ drawings

const SHAPES = [
  '<rect x="5" y="12" width="22" height="17" rx="3" fill="#9760eb"/><path d="M4 13L7 5H25L29 13Q26 20 21 14Q16 20 11 14Q5 20 4 13" fill="#ff7326"/><path fill="#ffde88" d="M11 5H15L14 14Q12 17 9 14ZM19 5H22L24 14Q22 17 19 14Z"/><rect x="9" y="19" width="6" height="10" rx="1" fill="#fff"/><rect x="18" y="19" width="6" height="5" rx="1" fill="#ffe895"/>',
  '<rect x="11" y="5" width="10" height="8" rx="3" fill="none" stroke="#286bbd" stroke-width="3"/><rect x="3" y="10" width="26" height="18" rx="4" fill="#345edd"/><path d="M3 14Q16 23 29 14V12Q29 9 25 9H7Q3 9 3 12" fill="#789dff"/><rect x="13" y="16" width="6" height="5" rx="1" fill="#ffda54"/>',
  '<path d="M6 10H26L29 28H3Z" fill="#ff5788"/><path d="M11 13V9a5 5 0 0 1 10 0V13" stroke="#7024b4" stroke-width="3" fill="none"/><path d="M11 18Q16 26 21 18" stroke="white" fill="none" stroke-width="2.4"/>',
  '<rect x="2" y="5" width="28" height="22" rx="5" fill="#6353d8"/><path d="M2 12V9Q2 5 7 5H25Q30 5 30 9V12" fill="#a397ff"/><circle cx="7" cy="8.5" r="1.5" fill="#ffdb6b"/><path d="M12 16L8 19L12 22M20 16L24 19L20 22" fill="none" stroke="white" stroke-width="2.5"/>',
  '<path d="M19 19L27 27" stroke="#ff7825" stroke-width="6"/><circle cx="13" cy="13" r="10" fill="white" stroke="#4a78ee" stroke-width="4"/><path d="M8 16L13 11L17 14M13 11V19" stroke="#38bc81" stroke-width="2.5" fill="none"/>',
  '<path d="M14 3Q15 15 27 16Q15 17 14 29Q12 17 2 16Q13 15 14 3" fill="#9253f3"/><path d="M25 1L27 6L32 8L27 10L25 15L23 10L18 8L23 6Z" fill="#ff9026"/>',
  '<circle cx="8" cy="11" r="5" fill="#ffae32"/><circle cx="24" cy="11" r="5" fill="#ffae32"/><rect x="1" y="17" width="30" height="9" rx="4" fill="#ff8f2a"/><circle cx="16" cy="13" r="6" fill="#8863f5"/><path d="M7 29Q7 19 16 19Q25 19 25 29" fill="#6340d5"/>',
  '<path d="M8 4H24Q30 4 30 10V18Q30 24 24 24H14L6 30V23Q2 22 2 17V10Q2 4 8 4" fill="#12af83"/><path d="M10 14L14 18L22 10" stroke="white" stroke-width="3" fill="none"/>',
  '<circle cx="16" cy="16" r="13" fill="#ff7836"/><circle cx="16" cy="16" r="10" fill="#fff6de"/><path d="M16 9V16L22 19" fill="none" stroke="#6847be" stroke-width="3"/>',
  '<path d="M4 28L7 19L22 4Q25 1 29 7L28 10L13 26Z" fill="#ffb626"/><path d="M19 7L25 13L29 9Q31 5 25 3L22 4Z" fill="#fd5b8d"/><path d="M4 28L7 19L13 26Z" fill="#7351dd"/>',
  '<g transform="rotate(-42 16 16)" stroke-width="4" fill="none"><rect x="1" y="10" width="17" height="12" rx="6" stroke="#704be9"/><rect x="14" y="10" width="17" height="12" rx="6" stroke="#139fbe"/></g>',
  '<rect x="3" y="17" width="7" height="11" rx="2" fill="#ff9940"/><rect x="13" y="11" width="7" height="17" rx="2" fill="#9062f4"/><rect x="23" y="4" width="7" height="24" rx="2" fill="#16bd92"/>',
];
const TINTS = ["#eee4ff", "#deedff", "#ffe6f0", "#d3f6e8", "#e0efff", "#f0e2ff", "#ffebce", "#d3f6e8", "#ffe7da", "#e0efff", "#eee4ff", "#d3f6e8", "#eee4ff", "#ffe9db", "#dcecff", "#d3f6e8"];

/** The option's drawing (design illustration()): the posting question draws a calendar filling up. */
function shapeFor(step: number, i: number): string {
  const ix = (step - 1) * 4 + i;
  const known = SHAPES[ix];
  if (known) return known;
  const top = ["#a38bcf", "#ff7640", "#3878ee", "#10ad82"][i];
  const filled = [0, 1, 3, 6][i];
  const dots = Array.from({ length: 6 }, (_, n) => `<circle cx="${10 + (n % 3) * 6}" cy="${17 + Math.floor(n / 3) * 6}" r="2.1" fill="${n < filled ? "#ff6826" : "#dfdbea"}"/>`).join("");
  return `<rect x="3" y="5" width="26" height="24" rx="5" fill="white"/><path d="M3 12V9Q3 5 7 5H25Q29 5 29 9V12Z" fill="${top}"/><path d="M10 4V8M22 4V8" stroke="#474365" stroke-width="3"/>${dots}`;
}

function Illustration({ step, i }: { step: number; i: number }) {
  return (
    <div aria-hidden="true" className="icon" style={{ ["--tint" as string]: TINTS[(step - 1) * 4 + i] }}>
      <svg viewBox="0 0 32 32" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: shapeFor(step, i) }} />
    </div>
  );
}

/** The cumulative pace (design step 6): four weeks rising to the month's total. */
function PaceChart({ n, week }: { n: number; week: string }) {
  const curve = "M6 140 C42 140 41 113 85 113 S125 86 165 86 S205 59 245 59 S285 32 323 32";
  return (
    <svg viewBox="0 0 340 177" aria-hidden="true">
      <defs>
        <linearGradient id="wash" x2="0" y2="1">
          <stop stopColor="#ff681f" stopOpacity=".32" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      {[32, 68, 104, 140].map((y) => (
        <path key={y} stroke="#eee" d={`M5 ${y}h326`} />
      ))}
      <path fill="url(#wash)" d={`${curve}V140Z`} />
      <path className="line" stroke="#ff5515" strokeWidth="4" fill="none" d={curve} />
      {[1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(${5 + 79 * i} ${140 - 27 * i})`}>
          <circle r="5" fill="#ff5515" />
          <text textAnchor="middle" y="-12" fontWeight="bold">
            {i * n}
          </text>
          <text textAnchor="middle" y={165 - 140 + 27 * i} fontSize="12">
            {format(week, { n: i })}
          </text>
        </g>
      ))}
    </svg>
  );
}
