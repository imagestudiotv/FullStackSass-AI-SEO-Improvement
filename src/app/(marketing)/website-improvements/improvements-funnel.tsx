"use client";

import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { HERO_WIRES_SVG, IMPROVEMENT_TILES, moduleSvg, PROJECT_ART_IMPROVEMENTS_SVG } from "@/components/website-funnel/art";
import { classesFor } from "@/components/website-funnel/classes";
import { BuildScreen, FunnelLogo, ProjectReveal, RegisterForm, scrollToId, TypedCode, useHeroScene } from "@/components/website-funnel/funnel-parts";
import { Ico, type IconName } from "@/components/website-funnel/icons";
import { Faq, ShowChat } from "@/components/website-funnel/sections";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { WebsiteImprovementsCopy } from "@/lib/marketing/website-improvements/copy";
import type { FunnelCopy } from "@/lib/marketing/website-funnel/copy";
import { conceptTemplateId, reviewPlanJson } from "@/lib/website-projects/concept-templates";
import { IDEA_MAX } from "@/lib/website-projects/draft";
import { IMPROVEMENT_FOCUS_DATA } from "@/lib/website-projects/mockup-data";
import type { ImprovementFocus } from "@/lib/website-projects/workspace-shared";

import styles from "./website-improvements.module.css";

const cx = classesFor(styles);

export const FOCUS_ICONS: Record<ImprovementFocus, IconName> = {
  performance: "gauge",
  technical: "wrench",
  experience: "cursor",
  seo: "search",
  conversion: "bolt",
  functionality: "puzzle",
  review: "shield",
};
const IDEA_SETS: ImprovementFocus[][] = [
  ["performance", "technical", "experience", "seo", "review"],
  ["conversion", "functionality", "performance", "review"],
];
const STRIP_ICONS: IconName[] = ["pen", "code", "phone", "search", "messages"];
const TILE_NAMES = ["Technical repair", "Performance", "Mobile experience", "Search optimization", "Conversion", "Integrations"];

/** The mockup's normalizeDomain: the host of an address someone typed, or "" when it is not a website. */
export function normalizeDomain(raw: string): string {
  const value = String(raw || "").trim();
  if (!value) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || !u.hostname.includes(".") || !/[a-z]{2,}$/i.test(u.hostname) || !/^[a-z0-9.-]+$/i.test(u.hostname)) {
      return "";
    }
    return u.hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** The mockup's inferType for improvements. */
export function inferFocus(text: string): ImprovementFocus {
  const v = text.toLowerCase();
  if (/slow|speed|performance|loading/.test(v)) return "performance";
  if (/broken|error|bug|not working|404/.test(v)) return "technical";
  if (/mobile|design|layout|usability/.test(v)) return "experience";
  if (/seo|index|search/.test(v)) return "seo";
  if (/conversion|enquir|sales|checkout/.test(v)) return "conversion";
  if (/feature|integrat|booking|payment/.test(v)) return "functionality";
  return "review";
}

/** The project's first message, as the mockup writes it: the website, the focus, then the request. */
export function improvementBrief(t: WebsiteImprovementsCopy, input: { domain: string; focus: ImprovementFocus; details: string; typed: string }): string {
  const title = t.focus[input.focus].title;
  const lines = [format(t.brief.website, { domain: input.domain }), format(t.brief.focus, { focus: title })];
  lines.push(input.details.trim() || format(t.brief.fallback, { focus: title.toLowerCase() }));
  const typed = input.typed.trim();
  if (/(?:https?:\/\/)?[^/]+\/.+/i.test(typed.replace(/^https?:\/\//i, ""))) lines.push(format(t.brief.page, { url: typed }));
  return lines.join("\n");
}

type Built = { focus: ImprovementFocus; domain: string; details: string; brief: string; requestKey: string };

/**
 * /website-improvements (Dec 8 ticket, the client's
 * repget-website-improvements-v3.html, ported 1:1 inside the site's header
 * and footer). It replaced the "We fix the errors for you" add-on. The funnel
 * ends in a review checklist, never a live audit, and nothing is changed on a
 * website before the customer approves the scope.
 */
export function WebsiteImprovementsFunnel({
  locale,
  t,
  f,
  contactHref,
  signInPath,
}: {
  locale: Locale;
  t: WebsiteImprovementsCopy;
  f: FunnelCopy;
  contactHref: string;
  signInPath: string;
}) {
  const [view, setView] = useState<"landing" | "build">("landing");
  const [registered, setRegistered] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [heroDomain, setHeroDomain] = useState("");
  const [heroIdea, setHeroIdea] = useState("");
  const [ideaSet, setIdeaSet] = useState(0);
  const [selected, setSelected] = useState<ImprovementFocus | null>(null);
  const [chosen, setChosen] = useState<ImprovementFocus | null>(null);
  const [address, setAddress] = useState("");
  const [details, setDetails] = useState("");
  const [footerEmail, setFooterEmail] = useState("");
  const [beat, setBeat] = useState<1 | 2 | 3>(1);
  const domainInput = useRef<HTMLInputElement>(null);
  const addressInput = useRef<HTMLInputElement>(null);
  const refs = { scene: useRef<HTMLDivElement>(null), hero: useRef<HTMLElement>(null), cta: useRef<HTMLFormElement>(null) };
  const stableRefs = useMemo(() => refs, []); // eslint-disable-line react-hooks/exhaustive-deps -- the refs never change
  const onBeat = useCallback((value: 1 | 2 | 3) => setBeat(value), []);
  useHeroScene(cx, stableRefs, onBeat, view === "landing");

  function focusDomain() {
    setView("landing");
    requestAnimationFrame(() => {
      scrollToId("hero");
      domainInput.current?.focus({ preventScroll: true });
    });
  }

  function validDomain(input: HTMLInputElement | null, value: string): string {
    const domain = normalizeDomain(value);
    if (input) {
      input.setCustomValidity(domain ? "" : t.hero.invalidAddress);
      if (!domain) input.reportValidity();
    }
    return domain;
  }

  function build(focus: ImprovementFocus, domain: string, text: string, typed: string) {
    setBuilt({ focus, domain, details: text, brief: improvementBrief(t, { domain, focus, details: text, typed }), requestKey: crypto.randomUUID() });
    setRegistered(false);
    setView("build");
  }

  function submitHero(event?: FormEvent) {
    event?.preventDefault();
    const domain = validDomain(domainInput.current, heroDomain);
    if (!domain) return;
    const focus = selected ?? inferFocus(heroIdea);
    setAddress(domain);
    setDetails(heroIdea);
    build(focus, domain, heroIdea, heroDomain);
  }

  function submitBrief(event: FormEvent) {
    event.preventDefault();
    const domain = validDomain(addressInput.current, address);
    if (!domain) return;
    const focus = chosen ?? "review";
    setHeroDomain(domain);
    setHeroIdea(details);
    build(focus, domain, details, address);
  }

  function chooseFocus(focus: ImprovementFocus) {
    setChosen(focus);
    setSelected(focus);
    setAddress(heroDomain);
    setDetails(heroIdea);
    requestAnimationFrame(() => scrollToId("briefForm"));
  }

  function submitClosing(event: FormEvent) {
    event.preventDefault();
    if (normalizeDomain(heroDomain)) submitHero();
    else {
      focusDomain();
      toast(t.closing.needAddress);
    }
  }

  if (view === "build" && built) {
    const focus = t.focus[built.focus];
    const json = reviewPlanJson(built.focus, built.domain, t);
    return (
      <div className={cx("root")}>
        <main className={cx("build-page")}>
          <BuildScreen
            cx={cx}
            f={f}
            copy={t.build}
            icons={["globe", "search", "code", "check"]}
            initialLabel={t.build.stageLabel}
            reminder={`${built.domain} · ${focus.title}\n${built.details.trim() || format(t.brief.fallback, { focus: focus.title.toLowerCase() })}`}
            max={88}
            endDelay={1800}
            results={({ pct }) => [pct >= 12 ? built.domain : null, pct >= 30 ? focus.title : null, pct >= 55 ? t.build.nextStep : null]}
            board={(state) => {
              const count = Math.min(focus.tasks.length, Math.floor(state.pct / 20));
              return (
                <div className={cx("review-board")}>
                  <div className={cx("review-code")}>
                    <div className={cx("editor-tab")}>
                      <span className={cx("terminal-dots")}>
                        <i />
                        <i />
                        <i />
                      </span>{" "}
                      review-plan.json <span className={cx("editor-live")}>{t.build.editorLive}</span>
                    </div>
                    <TypedCode cx={cx} text={json} state={state} />
                  </div>
                  <div className={cx("review-checklist")}>
                    <div className={cx("spread")}>
                      <div>
                        <small>{t.build.planLabel}</small>
                        <h3>{built.domain}</h3>
                      </div>
                      <span className={cx("review-badge")}>
                        <i /> {t.build.reviewPending}
                      </span>
                    </div>
                    <div>
                      {focus.tasks.slice(0, count).map((task, i) => (
                        <div key={task} className={cx("review-item")}>
                          <Ico name={(["search", "code", "checkcircle"] as const)[i]} className={cx("ico")} />
                          <div>
                            <b>{task}</b>
                            <small>{t.build.toVerify}</small>
                          </div>
                          <span className={cx("pill")}>{t.build.toReview}</span>
                        </div>
                      ))}
                    </div>
                    <p className={cx("review-disclaimer")}>{t.build.disclaimer}</p>
                  </div>
                </div>
              );
            }}
            onBack={() => {
              setHeroDomain(built.domain);
              setHeroIdea(built.details);
              setSelected(built.focus);
              focusDomain();
            }}
            registered={registered}
            onRegister={() => setRegistered(true)}
            registerHead={{ title: t.register.headTitle, subtitle: t.register.headSubtitle }}
            register={
              <div className={cx("register-stage")}>
                <div className={cx("register-grid")}>
                  <ProjectReveal
                    cx={cx}
                    styles={styles}
                    art={PROJECT_ART_IMPROVEMENTS_SVG}
                    copy={{
                      kicker: t.register.kicker,
                      label: t.register.label,
                      title: (
                        <>
                          {t.register.title}
                          <br />
                          <em>{t.register.titleEm}</em>
                        </>
                      ),
                      body: t.register.body,
                      artLabel: t.register.artLabel,
                      artLeft: t.register.artLeft,
                      artRight: t.register.artRight,
                      labels: [t.register.revealType, t.register.revealFocus],
                      note: t.register.note,
                    }}
                    values={[built.domain, focus.title]}
                  />
                  <RegisterForm
                    cx={cx}
                    f={f}
                    copy={t.register}
                    logo={<FunnelLogo cx={cx} />}
                    initialName=""
                    initialEmail={footerEmail}
                    signInPath={signInPath}
                    draft={{
                      kind: "improvements",
                      requestKey: built.requestKey,
                      siteType: built.focus,
                      brief: built.brief,
                      domain: built.domain,
                      template: conceptTemplateId(built.focus),
                      locale,
                    }}
                  />
                </div>
              </div>
            }
          />
        </main>
      </div>
    );
  }

  const chips = IDEA_SETS[ideaSet];

  return (
    <div className={cx("root")}>
      <main>
        <div className={cx("hero-scroll-scene")} ref={stableRefs.scene}>
          <section className={cx("hero")} id="hero" ref={stableRefs.hero}>
            <svg
              className={cx("hero-wires")}
              viewBox="0 0 1600 800"
              preserveAspectRatio="none"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: moduleSvg(HERO_WIRES_SVG, styles) }}
            />
            {IMPROVEMENT_TILES.map((tile, i) => (
              <div key={i} className={cx("hero-tile", `t${i + 1}`, "improvement-tile")} aria-hidden="true" data-improvement={TILE_NAMES[i]}>
                <div className={cx("tile-float")} style={{ "--delay": `-${i}s` } as React.CSSProperties}>
                  <svg
                    className={cx("improvement-object")}
                    viewBox={tile.viewBox}
                    xmlns="http://www.w3.org/2000/svg"
                    focusable="false"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: moduleSvg(tile.inner, styles) }}
                  />
                </div>
              </div>
            ))}
            <div className={cx("hero-content")}>
              <span className={cx("eyebrow")}>{t.hero.eyebrow}</span>
              <h1>
                {t.hero.title}
                <br />
                <em>{t.hero.titleEm}</em>
              </h1>
              <p>{t.hero.body}</p>
              <form className={cx("hero-cta idea-composer improve-composer")} id="heroIdeaForm" ref={stableRefs.cta} onSubmit={submitHero} noValidate>
                <div className={cx("composer-heading")}>
                  <div className={cx("row")}>
                    <span className={cx("composer-spark")}>
                      <Ico name="globe" className={cx("ico")} />
                    </span>
                    <div>
                      <label htmlFor="heroDomain">{t.hero.composerLabel}</label>
                      <small>{t.hero.composerSub}</small>
                    </div>
                  </div>
                  <span className={cx("composer-free")}>
                    <i /> {t.hero.free}
                  </span>
                </div>
                <div className={cx("site-address")}>
                  <Ico name="globe" className={cx("ico")} />
                  <input
                    id="heroDomain"
                    ref={domainInput}
                    name="website"
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    spellCheck={false}
                    placeholder={t.hero.addressPlaceholder}
                    required
                    maxLength={500}
                    value={heroDomain}
                    onChange={(e) => {
                      e.target.setCustomValidity("");
                      setHeroDomain(e.target.value);
                    }}
                  />
                  <span className={cx("address-tag")}>{t.hero.addressTag}</span>
                </div>
                <div className={cx("composer-suggestions")}>
                  <div className={cx("spread")}>
                    <span className={cx("suggest-label")}>{t.hero.suggestLabel}</span>
                    <button type="button" className={cx("refresh-ideas")} onClick={() => setIdeaSet((value) => (value + 1) % IDEA_SETS.length)}>
                      <Ico name="refresh" className={cx("ico")} /> {t.hero.moreOptions}
                    </button>
                  </div>
                  <div className={cx("idea-chips")}>
                    {chips.map((id) => (
                      <button
                        key={id}
                        className={cx("idea-chip", selected === id && "selected")}
                        type="button"
                        aria-pressed={selected === id}
                        onClick={() => setSelected((value) => (value === id ? null : id))}
                      >
                        <Ico name={FOCUS_ICONS[id]} className={cx("ico")} />
                        <span>{t.focus[id].short}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  id="heroIdea"
                  maxLength={IDEA_MAX}
                  name="idea"
                  placeholder={t.hero.placeholder}
                  aria-label={t.hero.suggestLabel}
                  value={heroIdea}
                  onChange={(e) => setHeroIdea(e.target.value)}
                />
                <div className={cx("composer-bottom")}>
                  <div className={cx("composer-private")}>
                    <Ico name="lock" className={cx("ico")} /> {t.hero.private}
                  </div>
                  <button className={cx("btn")} type="submit">
                    {t.hero.submit} <Ico name="arrow" className={cx("ico")} />
                  </button>
                </div>
              </form>
              <div className={cx("focus-caption")} data-beat={beat}>
                <Ico name="spark" className={cx("ico")} />{" "}
                <span>
                  {t.hero.captions[beat - 1][0]} <b>{t.hero.captions[beat - 1][1]}</b>
                </span>
              </div>
              <div className={cx("hero-trust")}>
                {t.hero.trust.map((item) => (
                  <span key={item}>
                    <Ico name="check" className={cx("ico")} /> {item}
                  </span>
                ))}
              </div>
              <button className={cx("scrollhint")} type="button" onClick={() => scrollToId("website-type")}>
                {t.hero.scrollHint} <Ico name="down" className={cx("ico")} />
              </button>
            </div>
          </section>
        </div>

        <div className={cx("capability-strip")}>
          <div className={cx("shell")}>
            {t.strip.map((item, i) => (
              <span key={item}>
                <Ico name={STRIP_ICONS[i]} className={cx("ico")} /> {item}
              </span>
            ))}
          </div>
        </div>

        <section className={cx("section")} id="website-type">
          <div className={cx("shell")}>
            <div className={cx("sectionhead")}>
              <span className={cx("eyebrow")}>{t.wizard.eyebrow}</span>
              <h2>{t.wizard.title}</h2>
              <p>{t.wizard.body}</p>
            </div>
            <div className={cx("wizard")}>
              <div className={cx("wizard-top")}>
                <div className={cx("wizard-steps")}>
                  <span className={cx("row current")}>
                    <span className={cx("stepdot")}>1</span> {t.wizard.steps[0]}
                  </span>
                  <i className={cx("step-sep")} />
                  <span className={cx("row", chosen && "current")}>
                    <span className={cx("stepdot")}>2</span> {t.wizard.steps[1]}
                  </span>
                  <i className={cx("step-sep")} />
                  <span className={cx("row")}>
                    <span className={cx("stepdot")}>3</span> {t.wizard.steps[2]}
                  </span>
                </div>
                <span className={cx("pill")}>
                  <Ico name="lock" className={cx("ico")} /> {t.wizard.badge}
                </span>
              </div>
              <div className={cx("type-grid")}>
                {IMPROVEMENT_FOCUS_DATA.filter((data) => data.id !== "review").map((data) => (
                  <button
                    key={data.id}
                    type="button"
                    className={cx("type-card", chosen === data.id && "active")}
                    aria-pressed={chosen === data.id}
                    onClick={() => chooseFocus(data.id)}
                  >
                    <div className={cx("type-art")} style={{ "--artbg": data.bg } as React.CSSProperties}>
                      <FocusArt focus={data.id} t={t} bg={data.bg} />
                    </div>
                    <span className={cx("type-name")}>
                      <Ico name={FOCUS_ICONS[data.id]} className={cx("ico")} /> {t.focus[data.id].title}
                    </span>
                    <span className={cx("type-desc")}>{t.focus[data.id].desc}</span>
                  </button>
                ))}
              </div>
              <form id="briefForm" className={cx("brief-box", !chosen && "hidden")} onSubmit={submitBrief} noValidate>
                <div>
                  <span className={cx("eyebrow")}>{chosen ? t.focus[chosen].title : t.wizard.chosenDefault}</span>
                  <h3>{t.wizard.formTitle}</h3>
                  <p>{t.wizard.formBody}</p>
                  <div className={cx("field")}>
                    <label htmlFor="brandName">{t.wizard.addressLabel}</label>
                    <input
                      id="brandName"
                      ref={addressInput}
                      maxLength={500}
                      placeholder={t.wizard.addressPlaceholder}
                      required
                      inputMode="url"
                      value={address}
                      onChange={(e) => {
                        e.target.setCustomValidity("");
                        setAddress(e.target.value);
                      }}
                    />
                  </div>
                  <div className={cx("field")}>
                    <label htmlFor="idea">
                      {t.wizard.detailsLabel} <small>{f.optional}</small>
                    </label>
                    <textarea id="idea" maxLength={IDEA_MAX} placeholder={t.wizard.detailsPlaceholder} value={details} onChange={(e) => setDetails(e.target.value)} />
                  </div>
                  <div className={cx("spread wrap")}>
                    <small>{t.wizard.note}</small>
                    <button className={cx("btn")} type="submit">
                      {t.wizard.submit} <Ico name="arrow" className={cx("ico")} />
                    </button>
                  </div>
                </div>
                <div className={cx("brief-aside")}>
                  <span className={cx("mini-art-icon")}>
                    <Ico name="checkcircle" className={cx("ico")} />
                  </span>
                  <h4>{t.wizard.asideTitle}</h4>
                  <p>{t.wizard.asideBody}</p>
                  {t.wizard.asideItems.map((item) => (
                    <div key={item} className={cx("row")}>
                      <Ico name="check" className={cx("ico")} />
                      <small>{item}</small>
                    </div>
                  ))}
                </div>
              </form>
            </div>
          </div>
        </section>

        <section className={cx("studio-showcase")}>
          <div className={cx("shell")}>
            <div>
              <span className={cx("eyebrow")}>{t.showcase.eyebrow}</span>
              <h2>
                {t.showcase.title}
                <br />
                {t.showcase.titleBr}
              </h2>
              <p>{t.showcase.body}</p>
              <button className={cx("btn")} type="button" onClick={() => scrollToId("website-type")}>
                {t.showcase.cta} <Ico name="up" className={cx("ico")} />
              </button>
            </div>
            <ShowChat t={t.showcase} cx={cx} />
          </div>
        </section>

        <section className={cx("launch-section")} id="built-for-launch">
          <div className={cx("shell")}>
            <div className={cx("launch-intro")}>
              <span className={cx("eyebrow")}>{t.launch.eyebrow}</span>
              <h2>
                {t.launch.title}
                <br />
                <em>{t.launch.titleEm}</em>
              </h2>
              <p>{t.launch.body}</p>
            </div>
            <div className={cx("improvement-feature")}>
              <div className={cx("feature-copy")}>
                <span className={cx("eyebrow")}>{t.launch.experience.index}</span>
                <h3>
                  {t.launch.experience.title}
                  <br />
                  {t.launch.experience.titleBr}
                </h3>
                <p>{t.launch.experience.body}</p>
                <button
                  className={cx("btn outline")}
                  type="button"
                  onClick={() => {
                    setSelected("experience");
                    setIdeaSet(0);
                    focusDomain();
                  }}
                >
                  {t.launch.experience.cta} <Ico name="up" className={cx("ico")} />
                </button>
              </div>
              <div className={cx("compare-art")} aria-label={t.launch.compare.label} role="img">
                <div className={cx("compare-browser old")}>
                  <div className={cx("mini-cap")}>
                    <i />
                    <i />
                    <i />
                    <span>{t.launch.compare.before}</span>
                  </div>
                  <div className={cx("old-layout")}>
                    <div className={cx("old-menu")} />
                    <b>{t.launch.compare.beforeTitle}</b>
                    <div className={cx("old-block")} />
                    <div className={cx("old-lines")} />
                    <span>{t.launch.compare.beforeLink}</span>
                  </div>
                </div>
                <div className={cx("compare-arrow")}>
                  <Ico name="arrow" className={cx("ico")} />
                </div>
                <div className={cx("compare-browser new")}>
                  <div className={cx("mini-cap")}>
                    <i />
                    <i />
                    <i />
                    <span>{t.launch.compare.after}</span>
                  </div>
                  <div className={cx("new-layout")}>
                    <div className={cx("new-menu")}>
                      {t.launch.compare.afterBrand} <i />
                    </div>
                    <div className={cx("new-main")}>
                      <div>
                        <small>{t.launch.compare.afterKicker}</small>
                        <b>{t.launch.compare.afterTitle}</b>
                        <span>{t.launch.compare.afterLink}</span>
                      </div>
                      <div className={cx("new-picture")}>
                        <div />
                      </div>
                    </div>
                    <div className={cx("new-line")} />
                  </div>
                </div>
                <span className={cx("art-disclaimer")}>{t.launch.compare.disclaimer}</span>
              </div>
            </div>
            <div className={cx("improvement-grid")}>
              <article className={cx("improvement-small")}>
                <div className={cx("feature-copy")}>
                  <span className={cx("eyebrow")}>{t.launch.foundation.index}</span>
                  <h3>{t.launch.foundation.title}</h3>
                  <p>{t.launch.foundation.body}</p>
                </div>
                <div className={cx("fix-console")}>
                  <div className={cx("console-top")}>
                    <span>
                      <i /> {t.launch.foundation.console}
                    </span>
                    <small>{t.launch.foundation.process}</small>
                  </div>
                  {t.launch.foundation.steps.map(([title, step], i) => (
                    <div key={title}>
                      <Ico name={(["search", "code", "checkcircle", "rocket"] as const)[i]} className={cx("ico")} />
                      <b>{title}</b>
                      <small>{step}</small>
                    </div>
                  ))}
                </div>
              </article>
              <article className={cx("improvement-small growth-small")}>
                <div className={cx("feature-copy")}>
                  <span className={cx("eyebrow")}>{t.launch.next.index}</span>
                  <h3>{t.launch.next.title}</h3>
                  <p>{t.launch.next.body}</p>
                </div>
                <div className={cx("growth-diagram")}>
                  <div className={cx("gd-core")}>
                    <Ico name="globe" className={cx("ico")} />
                    <b>{t.launch.next.core}</b>
                    <small>{t.launch.next.coreSub}</small>
                  </div>
                  <div className={cx("gd-nodes")}>
                    {t.launch.next.nodes.map((node, i) => (
                      <div key={node}>
                        <Ico name={(["search", "spark", "share"] as const)[i]} className={cx("ico")} /> {node}
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            </div>
            <div className={cx("launch-bottom")}>
              <span>
                <Ico name="check" className={cx("ico")} /> {t.launch.bottomNote}
              </span>
              <button className={cx("btn")} type="button" onClick={focusDomain}>
                {t.launch.bottomCta} <Ico name="up" className={cx("ico")} />
              </button>
            </div>
          </div>
        </section>

        <Faq t={t.faq} contactHref={contactHref} cx={cx} />

        <section className={cx("website-closing")} id="get-started">
          <div className={cx("shell")}>
            <div className={cx("closing-panel")}>
              <div className={cx("closing-copy")}>
                <span>{t.closing.eyebrow}</span>
                <h2>
                  {t.closing.title}
                  <br />
                  <em>{t.closing.titleEm}</em>
                </h2>
                <p>{t.closing.body}</p>
              </div>
              <form className={cx("closing-form")} onSubmit={submitClosing}>
                <label htmlFor="footerEmail" className={cx("sr-only")}>
                  {t.closing.emailLabel}
                </label>
                <div className={cx("closing-input")}>
                  <span aria-hidden="true">
                    <svg className={cx("ico")} viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path d="m4 7 8 6 8-6" />
                    </svg>
                  </span>
                  <input
                    id="footerEmail"
                    type="email"
                    autoComplete="email"
                    placeholder={t.closing.placeholder}
                    required
                    value={footerEmail}
                    onChange={(e) => setFooterEmail(e.target.value)}
                  />
                  <button type="submit">
                    {t.closing.submit} <Ico name="up" className={cx("ico")} />
                  </button>
                </div>
                <small>{t.closing.note}</small>
              </form>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

/** The focus cards' artwork (the mockup's miniSite visuals), in the page's language. */
function FocusArt({ focus, t, bg }: { focus: ImprovementFocus; t: WebsiteImprovementsCopy; bg: string }) {
  const a = t.art;
  const visual = (() => {
    switch (focus) {
      case "performance":
        return (
          <>
            <div className={cx("speed-dial")}>
              <i className={cx("speed-needle")} />
            </div>
            <div className={cx("art-title")}>{a.performance}</div>
            <div className={cx("imp-bars")}>
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </>
        );
      case "technical":
        return (
          <div className={cx("repair-window")}>
            <div className={cx("mini-cap")}>
              <i />
              <i />
              <i />
              <span>{a.technical}</span>
            </div>
            <div className={cx("code-row")}>
              page.status <strong>check</strong>
            </div>
            <div className={cx("code-row")}>
              forms.submit <strong>test</strong>
            </div>
            <div className={cx("code-row")}>
              links.validate <strong>review</strong>
            </div>
            <div className={cx("code-row")}>
              release.verify <Ico name="checkcircle" className={cx("ico")} />
            </div>
          </div>
        );
      case "experience":
        return (
          <div className={cx("device-pair")}>
            <div className={cx("device-desktop")}>
              <b>
                {a.experienceDesktop[0]}
                <br />
                {a.experienceDesktop[1]}
              </b>
              <div className={cx("ux-image")} />
              <div className={cx("ux-cta")} />
            </div>
            <div className={cx("device-phone")}>
              <b>{a.experiencePhone}</b>
              <div className={cx("ux-image")} />
              <div className={cx("ux-cta")} />
            </div>
          </div>
        );
      case "seo":
        return (
          <>
            <div className={cx("search-preview")}>
              <div className={cx("search-top")}>
                <Ico name="search" className={cx("ico")} /> {a.seoQuery}
              </div>
              <strong>
                {a.seoTitle[0]}
                <br />
                {a.seoTitle[1]}
              </strong>
              <small>yourwebsite.com</small>
              <div className={cx("seo-line")} />
              <div className={cx("seo-line")} />
            </div>
            <span className={cx("art-caption")}>{a.seoCaption}</span>
          </>
        );
      case "conversion":
        return (
          <div className={cx("funnel-path")}>
            <div>{a.conversion[0]}</div>
            <div>{a.conversion[1]}</div>
            <div>{a.conversion[2]}</div>
            <div>
              {a.conversion[3]} <Ico name="arrow" className={cx("ico")} />
            </div>
          </div>
        );
      case "functionality":
        return (
          <>
            <div className={cx("integration-art")}>
              <span>
                <Ico name="calendar" className={cx("ico")} />
              </span>
              <span>
                <Ico name="link" className={cx("ico")} />
              </span>
              <span>
                <Ico name="checkcircle" className={cx("ico")} />
              </span>
            </div>
            <div className={cx("art-title")}>{a.functionality}</div>
            <span className={cx("art-caption")}>{a.functionalityCaption}</span>
          </>
        );
      default:
        return (
          <>
            <div className={cx("integration-art")}>
              <span>
                <Ico name="search" className={cx("ico")} />
              </span>
              <span>
                <Ico name="globe" className={cx("ico")} />
              </span>
              <span>
                <Ico name="checkcircle" className={cx("ico")} />
              </span>
            </div>
            <div className={cx("art-title")}>{a.review}</div>
          </>
        );
    }
  })();
  return (
    <div className={cx("imp-art")} style={{ "--artbg": bg } as React.CSSProperties}>
      <span className={cx("imp-label")}>{t.focus[focus].title.toUpperCase()}</span>
      {visual}
    </div>
  );
}
