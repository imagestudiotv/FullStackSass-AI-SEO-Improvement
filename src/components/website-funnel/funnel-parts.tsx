"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";

import { authClient } from "@/lib/auth-client";
import { format } from "@/lib/i18n/format";
import type { FunnelCopy } from "@/lib/marketing/website-funnel/copy";
import { saveWebsiteDraft } from "@/lib/website-projects/draft-actions";
import type { WebsiteDraft } from "@/lib/website-projects/draft";
import { WEBSITE_PROJECTS_PATH } from "@/lib/website-projects/shared";

import { moduleSvg } from "./art";
import type { Cx, ModuleClasses } from "./classes";
import { Ico, type IconName } from "./icons";

/**
 * The parts both website funnels share (Dec 8 ticket, repget-website-creation-v7.html
 * and repget-website-improvements-v3.html): the pinned hero's motion, the
 * animated build screen (four steps, progress, pause and resume) and the
 * register panel. Each page passes its own CSS module (cx) and words.
 */

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The site's floating header: how far from the top a pinned element must stay. */
function headerOffset(): number {
  const header = document.querySelector<HTMLElement>("body header");
  if (!header) return 0;
  let sticky: HTMLElement | null = header;
  while (sticky && getComputedStyle(sticky).position !== "sticky" && getComputedStyle(sticky).position !== "fixed") sticky = sticky.parentElement;
  if (!sticky) return 0;
  return Math.round(header.getBoundingClientRect().height + (parseFloat(getComputedStyle(sticky).top) || 0));
}

/**
 * The hero's scroll scene (the mockups' updateHero): the hero pins under the
 * header, the tiles fly in around the composer, and the caption under it
 * changes in three beats. Pure presentation; nothing happens with reduced motion.
 */
export function useHeroScene(
  cx: Cx,
  sceneRef: RefObject<HTMLDivElement | null>,
  heroRef: RefObject<HTMLElement | null>,
  ctaRef: RefObject<HTMLElement | null>,
  setBeat: (beat: 1 | 2 | 3) => void,
  active: boolean,
) {
  useEffect(() => {
    if (!active) return;
    const reduce = reducedMotion();
    let raf = 0;
    const update = () => {
      raf = 0;
      const hero = heroRef.current;
      const scene = sceneRef.current;
      const cta = ctaRef.current;
      if (!hero || !scene || !cta) return;
      const navH = headerOffset();
      const vh = window.innerHeight;
      const narrow = window.innerWidth <= 700;
      const heroH = hero.offsetHeight;
      const canPin = !reduce && heroH <= vh - navH + 55;
      const travel = Math.max(100, Math.min(190, vh * 0.21));
      const hold = Math.max(720, Math.min(1250, vh * 1.35));
      scene.classList.toggle(cx("pinnable"), canPin);
      scene.style.setProperty("--pin-top", `${navH}px`);
      scene.style.setProperty("--hold-distance", canPin ? `${travel + hold}px` : "0px");
      const rect = hero.getBoundingClientRect();
      const sc = scene.getBoundingClientRect();
      const distance = Math.max(0, navH - sc.top);
      const pinned = canPin && distance >= travel && distance < travel + hold;
      const p = reduce ? 0 : canPin ? Math.min(1, distance / travel) : Math.min(1, Math.max(0, (-rect.top + navH) / Math.max(100, rect.height * 0.5)));
      hero.classList.toggle(cx("is-focus"), pinned);
      const final = pinned && distance > travel + hold * 0.62;
      hero.classList.toggle(cx("focus-final"), final);
      setBeat(pinned ? (final ? 3 : 2) : 1);
      const focus = cta.getBoundingClientRect();
      const f = p * p * (3 - 2 * p);
      hero.querySelectorAll<HTMLElement>(`.${cx("hero-tile")}`).forEach((el, i) => {
        const size = el.offsetWidth;
        if (!size) return;
        const x = rect.left + el.offsetLeft + size / 2;
        const y = rect.top + el.offsetTop + size / 2;
        const side = i % 2 === 0 ? -1 : 1;
        const dockSize = size * (1 - 0.65);
        const targetX = focus.left + focus.width / 2 + side * (focus.width / 2 + Math.min(70, Math.max(38, (rect.width - focus.width) / 4)));
        const targetY = focus.top + focus.height / 2 + (Math.floor(i / 2) - 1) * Math.min(95, focus.height * 0.35);
        const mx = Math.max(rect.left + dockSize / 2 + 5, Math.min(rect.right - dockSize / 2 - 5, targetX));
        const ty = narrow ? (i < 2 ? focus.top - 30 : focus.bottom + 27) : targetY;
        el.style.setProperty("--dx", `${(mx - x) * f}px`);
        el.style.setProperty("--dy", `${(ty - y) * f}px`);
        el.style.setProperty("--scale", String(1 - 0.65 * f));
        el.style.opacity = String(1 - 0.12 * f);
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (heroRef.current) observer?.observe(heroRef.current);
    update();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [cx, sceneRef, heroRef, ctaRef, setBeat, active]);
}

export function scrollToId(id: string, block: ScrollLogicalPosition = "start") {
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? "instant" : "smooth", block });
}

/* ------------------------------------------------------------ build screen */

export type BuildCopy = {
  back: string;
  eyebrow: string;
  title: string;
  titleBr: string;
  subtitle: string;
  reminder: string;
  labels: [string, string, string, string];
  titles: [string, string, string, string];
  heads: [string, string, string, string];
  desc: [string, string, string, string];
  logs: [string, string, string, string];
  results: [string, string, string];
  complete: string;
  status: string;
  ready: string;
  statusReady: string;
  save: string;
};

export type BuildState = { tick: number; max: number; pct: number; done: boolean };

/**
 * The build screen: four steps, a meter, the results filling in, the page's
 * own board (the concept preview, or the review checklist), and Pause/Resume
 * and Continue. It finishes on its own and hands over to the register panel.
 */
export function BuildScreen({
  cx,
  f,
  copy,
  icons,
  initialLabel,
  reminder,
  max,
  endDelay,
  results,
  board,
  onBack,
  registered,
  onRegister,
  registerHead,
  register,
}: {
  cx: Cx;
  f: FunnelCopy;
  copy: BuildCopy;
  icons: [IconName, IconName, IconName, IconName];
  initialLabel: string;
  reminder: string;
  max: number;
  endDelay: number;
  results: (state: BuildState) => [string | null, string | null, string | null];
  board: (state: BuildState) => ReactNode;
  onBack: () => void;
  registered: boolean;
  onRegister: () => void;
  registerHead: { title: string; subtitle: string };
  register: ReactNode;
}) {
  const reduce = reducedMotion();
  const limit = reduce ? 12 : max;
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const done = tick >= limit;
  const pct = Math.round((tick / limit) * 100);
  const phase = Math.min(3, Math.floor((tick / limit) * 4));

  useEffect(() => {
    if (registered || paused) return;
    const timer = window.setTimeout(
      () => (done ? onRegister() : setTick((value) => Math.min(limit, value + 1))),
      done ? (reduce ? 40 : endDelay) : reduce ? 35 : 85,
    );
    return () => window.clearTimeout(timer);
  }, [tick, paused, done, registered, limit, endDelay, reduce, onRegister]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [registered]);

  const state: BuildState = { tick, max: limit, pct, done };
  const values = results(state);

  function advance() {
    setPaused(false);
    if (done) return onRegister();
    setTick((value) => Math.min(limit - 1, Math.max(value, Math.ceil(((phase + 1) * limit) / 4) - 1)) + 1);
  }

  return (
    <div className={cx("shell funnel-shell")}>
      <button type="button" className={cx("build-back")} onClick={onBack}>
        <Ico name="back" className={cx("ico")} /> {copy.back}
      </button>
      <div className={cx("build-head")}>
        <span className={cx("eyebrow")}>
          <i className={cx("live-dot")} /> {copy.eyebrow}
        </span>
        {registered ? (
          <>
            <h1>{registerHead.title}</h1>
            <p>{registerHead.subtitle}</p>
          </>
        ) : (
          <>
            <h1>
              {copy.title}
              <br />
              {copy.titleBr}
            </h1>
            <p>{copy.subtitle}</p>
          </>
        )}
      </div>
      {registered ? (
        register
      ) : (
        <div className={cx("build-grid")}>
          <aside className={cx("funnel-sidebar")}>
            <div className={cx("build-steps")}>
              {copy.labels.map((label, i) => {
                const complete = pct === 100 || i < phase;
                return (
                  <div key={label} className={cx("build-step", complete ? "done" : i === phase && "active")}>
                    <span className={cx("num")}>{complete ? <Ico name="check" className={cx("ico")} /> : i + 1}</span>
                    <div>
                      <b>{label}</b>
                      <small>{complete ? copy.complete : i === phase ? f.working : f.upNext}</small>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className={cx("brief-reminder")}>
              <Ico name="spark" className={cx("ico")} />
              <div>
                <b>{copy.reminder}</b>
                <p>{reminder}</p>
              </div>
            </div>
          </aside>
          <div className={cx("build-panel")}>
            <div className={cx("build-panel-head")}>
              <div>
                <small>{format(f.stepCounter, { n: phase + 1 })}</small>
                <b>{copy.titles[phase]}</b>
              </div>
              <span className={cx("pill")}>{done ? copy.ready : initialLabel}</span>
            </div>
            <div className={cx("build-meter")}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className={cx("analysis-intro")}>
              <span className={cx("analysis-icon")}>
                <Ico name={icons[phase]} className={cx("ico")} />
              </span>
              <div>
                <h3>{copy.heads[phase]}</h3>
                <p>{copy.desc[phase]}</p>
              </div>
            </div>
            <div className={cx("result-mini")}>
              {copy.results.map((label, i) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{values[i] ?? f.preparing}</strong>
                </div>
              ))}
            </div>
            {board(state)}
            <div className={cx("build-log")}>
              <Ico name="spark" className={cx("ico")} />
              <span aria-live="polite">{copy.logs[phase]}</span>
              <span className={cx("progress-num")}>{pct}%</span>
            </div>
            <div className={cx("analysis-footer")}>
              <span>
                <i className={cx("live-dot")} /> <span>{done ? copy.statusReady : paused ? f.paused : copy.status}</span>
              </span>
              <div className={cx("row")}>
                <button
                  type="button"
                  className={cx("btn outline")}
                  onClick={() => {
                    if (done) return onRegister();
                    setPaused((value) => !value);
                  }}
                >
                  {paused ? f.resume : f.pause}
                </button>
                <button type="button" className={cx("btn")} onClick={advance}>
                  {done ? (
                    `${copy.save} →`
                  ) : (
                    <>
                      {f.continue} <Ico name="arrow" className={cx("ico")} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** The code pane's typing: decorative, the template's own source appearing as the build runs. */
export function TypedCode({ cx, text, state }: { cx: Cx; text: string; state: BuildState }) {
  const ref = useRef<HTMLPreElement>(null);
  const shown = text.slice(0, Math.ceil((text.length * state.tick) / state.max));
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [shown]);
  return (
    <>
      <pre ref={ref} aria-hidden="true">
        {shown}
      </pre>
      {state.done ? null : <span className={cx("caret")} />}
    </>
  );
}

/* --------------------------------------------------------- register panel */

type RegisterCopy = { ready: string; formTitle: string; formBody: string; projectName: string; projectPlaceholder: string; trust: string };

/**
 * "Make it yours": Google, or name and email with a one-time code (the app's
 * email OTP, which creates the account). The draft is saved on the server
 * first (draft-actions.ts) so it survives the Google round trip, and the
 * workspace turns it into the project. Someone already signed in only
 * confirms.
 */
export function RegisterForm({
  cx,
  f,
  copy,
  logo,
  draft,
  initialName,
  initialEmail = "",
  signInPath,
}: {
  cx: Cx;
  f: FunnelCopy;
  copy: RegisterCopy;
  logo: ReactNode;
  /** The draft without the project name, which this form adds. */
  draft: Omit<WebsiteDraft, "name">;
  initialName: string;
  /** An address typed into the page's closing form. */
  initialEmail?: string;
  signInPath: string;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [projectName, setProjectName] = useState(initialName);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"form" | "code">("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let live = true;
    authClient
      .getSession()
      .then((result) => {
        if (live && result.data?.user?.email) setSignedIn(result.data.user.email);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function save(): Promise<boolean> {
    const result = await saveWebsiteDraft({ ...draft, name: projectName.trim() }).catch(() => ({ ok: false }));
    if (!result.ok) setError(f.saveFailed);
    return result.ok;
  }

  function failure(err: { status?: number; message?: string } | null | undefined, fallback: string) {
    setError(err?.status === 429 ? f.tooManyAttempts : fallback);
  }

  const enter = () => window.location.assign(WEBSITE_PROJECTS_PATH);

  async function google() {
    setError(null);
    setBusy(true);
    try {
      if (!(await save())) return;
      const { error: err } = await authClient.signIn.social({ provider: "google", callbackURL: WEBSITE_PROJECTS_PATH, errorCallbackURL: window.location.pathname });
      if (err) failure(err, f.connection);
    } catch {
      setError(f.connection);
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    if (!fullName.trim()) return setError(f.nameRequired);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(f.emailInvalid);
    setBusy(true);
    try {
      if (!(await save())) return;
      const { error: err } = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" });
      if (err) return failure(err, f.codeNotSent);
      setCode("");
      setStep("code");
    } catch {
      setError(f.connection);
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { error: err } = await authClient.signIn.emailOtp({ email: email.trim(), otp: code.trim(), name: fullName.trim() });
      if (err) return failure(err, f.codeInvalid);
      enter();
    } catch {
      setError(f.connection);
    } finally {
      setBusy(false);
    }
  }

  async function continueSignedIn() {
    setError(null);
    setBusy(true);
    try {
      if (await save()) enter();
    } finally {
      setBusy(false);
    }
  }

  async function signInInstead(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (await save()) router.push(`${signInPath}?next=${encodeURIComponent(WEBSITE_PROJECTS_PATH)}`);
  }

  const head = (
    <>
      <div className={cx("reg-brand")}>
        {logo}
        <span className={cx("reg-ready")}>
          <Ico name="check" className={cx("ico")} /> {copy.ready}
        </span>
      </div>
      <h2>{step === "code" ? f.codeTitle : copy.formTitle}</h2>
      <p>{step === "code" ? format(f.codeSent, { email: email.trim() }) : signedIn ? format(f.signedInAs, { email: signedIn }) : copy.formBody}</p>
    </>
  );
  const errorLine = error ? (
    <p role="alert" className={cx("demo-auth-note")} style={{ color: "#c2410c" }}>
      {error}
    </p>
  ) : null;

  if (signedIn) {
    return (
      <div className={cx("register-side")}>
        <form
          className={cx("finish")}
          onSubmit={(event) => {
            event.preventDefault();
            void continueSignedIn();
          }}
        >
          {head}
          <div className={cx("field optional-project")}>
            <label htmlFor="wf-project">
              {copy.projectName} <small>{f.optional}</small>
            </label>
            <input id="wf-project" maxLength={70} placeholder={copy.projectPlaceholder} value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </div>
          <button className={cx("btn open-btn")} type="submit" disabled={busy}>
            {busy ? f.redirecting : f.openWorkspace} <Ico name="arrow" className={cx("ico")} />
          </button>
          <div className={cx("reg-trust")}>
            <Ico name="lock" className={cx("ico")} /> {copy.trust}
          </div>
          {errorLine}
        </form>
      </div>
    );
  }

  return (
    <div className={cx("register-side")}>
      {step === "code" ? (
        <form className={cx("finish")} onSubmit={verify}>
          {head}
          <div className={cx("field")}>
            <label htmlFor="wf-code">{f.codeLabel}</label>
            <input
              id="wf-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              placeholder={f.codePlaceholder}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          </div>
          <button className={cx("btn open-btn")} type="submit" disabled={busy || code.length !== 6}>
            {busy ? f.redirecting : f.verify} <Ico name="arrow" className={cx("ico")} />
          </button>
          <div className={cx("row wrap")} style={{ justifyContent: "space-between", marginTop: 12 }}>
            <button type="button" className={cx("btn text")} onClick={() => void sendCode()} disabled={busy}>
              {f.resend}
            </button>
            <button type="button" className={cx("btn text")} onClick={() => setStep("form")} disabled={busy}>
              {f.changeEmail}
            </button>
          </div>
          {errorLine}
        </form>
      ) : (
        <form className={cx("finish")} onSubmit={sendCode} noValidate>
          {head}
          <button className={cx("google-continue")} type="button" onClick={() => void google()} disabled={busy}>
            <GoogleG /> {f.google}
          </button>
          <div className={cx("or-divider")}>{f.orEmail}</div>
          <div className={cx("field")}>
            <label htmlFor="wf-name">{f.fullName}</label>
            <input id="wf-name" autoComplete="name" placeholder={f.fullNamePlaceholder} maxLength={80} required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className={cx("field")}>
            <label htmlFor="wf-email">{f.email}</label>
            <input
              id="wf-email"
              autoComplete="email"
              type="email"
              placeholder={f.emailPlaceholder}
              maxLength={160}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className={cx("field optional-project")}>
            <label htmlFor="wf-project">
              {copy.projectName} <small>{f.optional}</small>
            </label>
            <input id="wf-project" maxLength={70} placeholder={copy.projectPlaceholder} value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </div>
          <button className={cx("btn open-btn")} type="submit" disabled={busy}>
            {f.submit} <Ico name="arrow" className={cx("ico")} />
          </button>
          <div className={cx("reg-trust")}>
            <Ico name="lock" className={cx("ico")} /> {copy.trust}
          </div>
          <p className={cx("demo-auth-note")}>
            {f.haveAccount}{" "}
            <a href={signInPath} onClick={signInInstead} style={{ textDecoration: "underline" }}>
              {f.signIn}
            </a>
          </p>
          {errorLine}
        </form>
      )}
    </div>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true">
      <path fill="#4285f4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.7-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9z" />
      <path fill="#34a853" d="M24 44c5.5 0 10.1-1.8 13.5-4.6l-6.6-5.1c-1.8 1.2-4.2 1.9-6.9 1.9-5.3 0-9.9-3.6-11.5-8.5H5.7V33C9.1 39.5 16 44 24 44z" />
      <path fill="#fbbc05" d="M12.5 27.7c-.4-1.2-.7-2.4-.7-3.7s.2-2.5.7-3.7V15H5.7C4.6 17.7 4 20.8 4 24s.6 6.3 1.7 9z" />
      <path fill="#ea4335" d="M24 11.8c3 0 5.7 1 7.8 3l5.8-5.8C34.1 5.7 29.5 4 24 4 16 4 9.1 8.5 5.7 15l6.8 5.3c1.6-4.9 6.2-8.5 11.5-8.5z" />
    </svg>
  );
}

/** The register panel's left side: the project reveal with its artwork. */
export function ProjectReveal({
  cx,
  styles,
  art,
  copy,
  values,
}: {
  cx: Cx;
  styles: ModuleClasses;
  art: string;
  copy: { kicker: string; label: string; title: ReactNode; body: string; artLabel: string; artLeft: string; artRight: string; labels: [string, string]; note: string };
  values: [string, string];
}) {
  return (
    <div className={cx("project-reveal")}>
      <div className={cx("reveal-top")}>
        <span className={cx("reveal-kicker")}>
          <i className={cx("live-dot")} /> {copy.kicker}
        </span>
        <span className={cx("reveal-label")}>{copy.label}</span>
      </div>
      <h2>{copy.title}</h2>
      <p>{copy.body}</p>
      <div className={cx("project-art")} role="img" aria-label={copy.artLabel}>
        <svg viewBox="0 0 570 262" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: moduleSvg(art, styles) }} />
        <div className={cx("art-label art-label-left")}>
          <span className={cx("art-indicator")} /> {copy.artLeft}
        </div>
        <div className={cx("art-label art-label-right")}>
          <Ico name="lock" className={cx("ico")} /> {copy.artRight}
        </div>
      </div>
      <div className={cx("reveal-bottom")}>
        <div>
          <small>{copy.labels[0]}</small>
          <b>{values[0]}</b>
        </div>
        <div>
          <small>{copy.labels[1]}</small>
          <b>{values[1]}</b>
        </div>
      </div>
      <div className={cx("reveal-note")}>
        <Ico name="check" className={cx("ico")} /> {copy.note}
      </div>
    </div>
  );
}

/** The RepGet logo in both themes, as the mockups draw it (img.logo). */
export function FunnelLogo({ cx }: { cx: Cx }) {
  return (
    <>
      <Image className={cx("logo logo-light")} src="/images/repget-logo.png" alt="RepGet" width={92} height={23} />
      <Image className={cx("logo logo-dark")} src="/images/repget-logo-light.png" alt="" aria-hidden="true" width={92} height={23} />
    </>
  );
}
