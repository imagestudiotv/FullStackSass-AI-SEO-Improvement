"use client";

import Image from "next/image";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { GROWTH_PATH_SVG, HERO_WIRES_SVG, moduleSvg, PROJECT_ART_SVG } from "@/components/website-funnel/art";
import { classesFor } from "@/components/website-funnel/classes";
import { BuildScreen, FunnelLogo, ProjectReveal, RegisterForm, scrollToId, TypedCode, useHeroScene } from "@/components/website-funnel/funnel-parts";
import { Faq, ShowChat } from "@/components/website-funnel/sections";
import { Ico, isIconName, type IconName } from "@/components/website-funnel/icons";
import type { Locale } from "@/lib/i18n/config";
import type { WebsiteCreationCopy } from "@/lib/marketing/website-creation/copy";
import type { FunnelCopy } from "@/lib/marketing/website-funnel/copy";
import { conceptHtml, conceptTemplateId } from "@/lib/website-projects/concept-templates";
import { BRIEF_MIN, IDEA_MAX } from "@/lib/website-projects/draft";
import { artworkSvg, CREATION_TYPE_DATA } from "@/lib/website-projects/mockup-data";
import type { CreationType } from "@/lib/website-projects/workspace-shared";

import styles from "./website-creation.module.css";

const cx = classesFor(styles);

const TYPE_ICONS: Record<CreationType, IconName> = { business: "building", store: "bag", personal: "user", portfolio: "image", landing: "layout", other: "spark" };
const TILE_ICONS: (IconName | null)[] = ["layout", "pen", "globe", null, "chart", "rocket"];
const STRIP_ICONS: IconName[] = ["pen", "code", "phone", "search", "messages"];

/** The mockup's inferType: which website type an idea reads as (English keywords; otherwise the chip's or "other"). */
export function inferCreationType(text: string): CreationType | null {
  const v = text.toLowerCase();
  if (/online store|ecommerce|e-commerce|checkout|product catalogue|sell products/.test(v)) return "store";
  if (/personal brand|personal website|my expertise/.test(v)) return "personal";
  if (/\b(hospitality|hotel|resort|guesthouse)\b/.test(v)) return "business";
  if (/portfolio|photograph|creative work|galleries/.test(v)) return "portfolio";
  if (/landing page|product launch|event website/.test(v)) return "landing";
  if (/business|restaurant|company|services|real estate|consulting/.test(v)) return "business";
  return null;
}

type Built = { type: CreationType; name: string; idea: string; requestKey: string };

/**
 * /website-creation (Dec 8 ticket, the client's repget-website-creation-v7.html,
 * ported 1:1 inside the site's own header and footer): the landing, then the
 * build screen and the register panel in place of it, as in the mockup.
 * Static text is rendered on the server like any client component; the
 * draft is saved to the server before sign-in (lib/website-projects/draft-actions.ts).
 */
export function WebsiteCreationFunnel({
  locale,
  t,
  f,
  contactHref,
  signInPath,
}: {
  locale: Locale;
  t: WebsiteCreationCopy;
  f: FunnelCopy;
  contactHref: string;
  signInPath: string;
}) {
  const [view, setView] = useState<"landing" | "build">("landing");
  const [registered, setRegistered] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [heroIdea, setHeroIdea] = useState("");
  const [ideaSet, setIdeaSet] = useState(0);
  const [chip, setChip] = useState<string | null>(null);
  const [chosen, setChosen] = useState<CreationType | null>(null);
  const [brand, setBrand] = useState("");
  const [idea, setIdea] = useState("");
  const [beat, setBeat] = useState<1 | 2 | 3>(1);
  const heroInput = useRef<HTMLTextAreaElement>(null);
  const ideaInput = useRef<HTMLTextAreaElement>(null);
  const refs = { scene: useRef<HTMLDivElement>(null), hero: useRef<HTMLElement>(null), cta: useRef<HTMLFormElement>(null) };
  const stableRefs = useMemo(() => refs, []); // eslint-disable-line react-hooks/exhaustive-deps -- the refs never change
  const onBeat = useCallback((value: 1 | 2 | 3) => setBeat(value), []);
  useHeroScene(cx, stableRefs, onBeat, view === "landing");

  const chips = t.ideaSets[ideaSet];

  function focusIdea() {
    setView("landing");
    requestAnimationFrame(() => {
      scrollToId("hero");
      heroInput.current?.focus({ preventScroll: true });
    });
  }

  function startBuild(type: CreationType, name: string, text: string) {
    setBuilt({ type, name, idea: text, requestKey: crypto.randomUUID() });
    setRegistered(false);
    setView("build");
  }

  function checkIdea(input: HTMLTextAreaElement | null, text: string): boolean {
    if (!input) return false;
    input.setCustomValidity(!text ? t.hero.required : text.length < BRIEF_MIN ? t.hero.tooShort : "");
    if (!input.checkValidity()) {
      input.reportValidity();
      return false;
    }
    return true;
  }

  function submitHero(event?: FormEvent) {
    event?.preventDefault();
    const text = heroIdea.trim();
    if (!checkIdea(heroInput.current, text)) return;
    const picked = chips.find((x) => x.t === chip);
    const type = inferCreationType(text) ?? picked?.type ?? "other";
    setIdea(text);
    setChosen(type);
    startBuild(type, "", text);
  }

  function submitBrief(event: FormEvent) {
    event.preventDefault();
    const text = idea.trim();
    if (!chosen || !brand.trim() || !text) {
      toast(t.wizard.chooseType);
      return;
    }
    if (!checkIdea(ideaInput.current, text)) return;
    startBuild(chosen, brand.trim(), text);
  }

  function chooseType(type: CreationType) {
    setChosen(type);
    if (heroIdea.trim() && !idea.trim()) setIdea(heroIdea.trim());
    requestAnimationFrame(() => scrollToId("briefForm"));
  }

  function hospitality() {
    setChip(null);
    setHeroIdea(t.hospitalityIdea);
    focusIdea();
  }

  const [footerEmail, setFooterEmail] = useState("");
  function submitClosing(event: FormEvent) {
    event.preventDefault();
    if (heroIdea.trim()) submitHero();
    else {
      focusIdea();
      toast(t.closing.needIdea);
    }
  }

  if (view === "build" && built) {
    const type = t.types[built.type];
    const concept = conceptHtml(built.type, { name: built.name, idea: built.idea, lang: locale }, t);
    return (
      <div className={cx("root")}>
        <main className={cx("build-page")}>
          <BuildScreen
            cx={cx}
            f={f}
            copy={t.build}
            icons={["spark", "layout", "code", "check"]}
            initialLabel={f.inProgress}
            reminder={built.idea}
            max={120}
            endDelay={850}
            results={({ tick, max }) => [tick >= max * 0.15 ? type.title : null, tick >= max * 0.36 ? type.pages.join(" · ") : null, tick >= max * 0.28 ? type.goal : null]}
            board={(state) => (
              <div className={cx("editor")}>
                <div className={cx("editor-code")}>
                  <div className={cx("editor-tab")}>
                    <span className={cx("terminal-dots")}>
                      <i />
                      <i />
                      <i />
                    </span>{" "}
                    index.html <span className={cx("editor-live")}>{t.build.editorLive}</span>
                  </div>
                  <TypedCode cx={cx} text={concept} state={state} />
                </div>
                <div className={cx("browser-preview")}>
                  <div className={cx("browserbar")}>
                    <i />
                    <i />
                    <i />
                    <span>{t.build.previewAddress}</span>
                  </div>
                  <div className={cx("preview-wrap")}>
                    {state.pct >= 57 ? <iframe sandbox="" title={t.build.previewTitle} srcDoc={concept} /> : null}
                    {state.pct >= 57 ? null : (
                      <div className={cx("preview-skeleton")}>
                        <div className={cx("skeleton-site")}>
                          <span />
                          <span />
                          <span />
                          <span />
                          <small>{t.build.skeleton}</small>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            onBack={() => {
              setHeroIdea(built.idea);
              focusIdea();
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
                    art={PROJECT_ART_SVG}
                    copy={{
                      kicker: t.register.kicker,
                      label: t.register.label,
                      title: (
                        <>
                          {t.register.title}
                          <br />
                          {t.register.titleBr} <em>{t.register.titleEm}</em>
                        </>
                      ),
                      body: t.register.body,
                      artLabel: t.register.artLabel,
                      artLeft: t.register.artLeft,
                      artRight: t.register.artRight,
                      labels: [t.register.revealType, t.register.revealPages],
                      note: t.register.note,
                    }}
                    values={[type.title, type.pages.join(" · ")]}
                  />
                  <RegisterForm
                    cx={cx}
                    f={f}
                    copy={t.register}
                    logo={<FunnelLogo cx={cx} />}
                    initialName={built.name}
                    initialEmail={footerEmail}
                    signInPath={signInPath}
                    draft={{ kind: "new", requestKey: built.requestKey, siteType: built.type, brief: built.idea, domain: null, template: conceptTemplateId(built.type), locale }}
                  />
                </div>
              </div>
            }
          />
        </main>
      </div>
    );
  }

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
            {TILE_ICONS.map((icon, i) => (
              <div key={i} className={cx("hero-tile", `t${i + 1}`)} aria-hidden="true">
                <div className={cx("tile-float")} style={i ? ({ "--delay": `-${i}s` } as React.CSSProperties) : undefined}>
                  {icon ? <Ico name={icon} className={cx("ico")} /> : <span className={cx("tile-symbol")}>&lt;/&gt;</span>}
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
              <form className={cx("hero-cta idea-composer")} id="heroIdeaForm" ref={stableRefs.cta} onSubmit={submitHero} noValidate>
                <div className={cx("composer-heading")}>
                  <div className={cx("row")}>
                    <span className={cx("composer-spark")}>
                      <Ico name="spark" className={cx("ico")} />
                    </span>
                    <div>
                      <label htmlFor="heroIdea">{t.hero.composerLabel}</label>
                      <small>{t.hero.composerSub}</small>
                    </div>
                  </div>
                  <span className={cx("composer-free")}>
                    <i /> {t.hero.free}
                  </span>
                </div>
                <textarea
                  id="heroIdea"
                  name="idea"
                  ref={heroInput}
                  maxLength={IDEA_MAX}
                  required
                  placeholder={t.hero.placeholder}
                  value={heroIdea}
                  onChange={(event) => {
                    event.target.setCustomValidity("");
                    setHeroIdea(event.target.value);
                    const picked = chips.find((x) => x.t === chip);
                    if (picked && event.target.value !== picked.idea) setChip(null);
                  }}
                />
                <div className={cx("composer-suggestions")}>
                  <div className={cx("spread")}>
                    <span className={cx("suggest-label")}>{t.hero.suggestLabel}</span>
                    <button className={cx("refresh-ideas")} type="button" title={t.hero.moreIdeasTitle} onClick={() => setIdeaSet((value) => (value + 1) % t.ideaSets.length)}>
                      <Ico name="refresh" className={cx("ico")} /> {t.hero.moreIdeas}
                    </button>
                  </div>
                  <div className={cx("idea-chips")}>
                    {chips.map((x) => (
                      <button
                        key={x.t}
                        className={cx("idea-chip", chip === x.t && "selected")}
                        type="button"
                        aria-pressed={chip === x.t}
                        onClick={() => {
                          setChip(x.t);
                          setHeroIdea(x.idea);
                          heroInput.current?.setCustomValidity("");
                          requestAnimationFrame(() => {
                            heroInput.current?.focus({ preventScroll: true });
                            heroInput.current?.setSelectionRange(x.idea.length, x.idea.length);
                          });
                        }}
                      >
                        <Ico name={isIconName(x.icon) ? x.icon : "spark"} className={cx("ico")} />
                        <span>{x.t}</span>
                      </button>
                    ))}
                  </div>
                </div>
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
              <h2>
                {t.wizard.title}
                <br />
                {t.wizard.titleBr}
              </h2>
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
                {CREATION_TYPE_DATA.map((data) => (
                  <button
                    key={data.id}
                    type="button"
                    className={cx("type-card", chosen === data.id && "active")}
                    aria-pressed={chosen === data.id}
                    onClick={() => chooseType(data.id)}
                  >
                    <div
                      className={cx("type-art")}
                      style={{ "--artbg": data.bg, "--artink": data.ink, "--shape": data.shape, "--mini": data.mini } as React.CSSProperties}
                    >
                      <div className={cx("website-artwork")} dangerouslySetInnerHTML={{ __html: moduleSvg(artworkSvg(data.id, `t${data.id}`), styles) }} />
                    </div>
                    <span className={cx("type-name")}>
                      <Ico name={TYPE_ICONS[data.id]} className={cx("ico")} /> {t.types[data.id].title}
                    </span>
                    <span className={cx("type-desc")}>{t.types[data.id].desc}</span>
                  </button>
                ))}
              </div>
              <form id="briefForm" className={cx("brief-box", !chosen && "hidden")} onSubmit={submitBrief} noValidate>
                <div>
                  <span className={cx("eyebrow")}>{chosen ? t.types[chosen].title : t.wizard.chosenDefault}</span>
                  <h3>{t.wizard.formTitle}</h3>
                  <p>{t.wizard.formBody}</p>
                  <div className={cx("field")}>
                    <label htmlFor="brandName">{t.wizard.nameLabel}</label>
                    <input id="brandName" maxLength={70} placeholder={t.wizard.namePlaceholder} required value={brand} onChange={(e) => setBrand(e.target.value)} />
                  </div>
                  <div className={cx("field")}>
                    <label htmlFor="idea">{t.wizard.ideaLabel}</label>
                    <textarea
                      id="idea"
                      ref={ideaInput}
                      maxLength={IDEA_MAX}
                      placeholder={t.wizard.ideaPlaceholder}
                      required
                      value={idea}
                      onChange={(e) => {
                        e.target.setCustomValidity("");
                        setIdea(e.target.value);
                      }}
                    />
                  </div>
                  <div className={cx("spread wrap")}>
                    <small>{t.wizard.note}</small>
                    <button className={cx("btn")} type="submit">
                      {t.wizard.submit} <Ico name="spark" className={cx("ico")} />
                    </button>
                  </div>
                </div>
                <div className={cx("brief-aside")}>
                  <span className={cx("mini-art-icon")}>
                    <Ico name="spark" className={cx("ico")} />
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
            <div className={cx("launch-grid")}>
              <div className={cx("work-showcase")} id="selected-work">
                <div className={cx("work-cards")}>
                  <WorkCard
                    href="https://imagestudio.com/"
                    domain="imagestudio.com"
                    image="/images/website-creation/image-studio.webp"
                    alt={t.launch.imageStudio.alt}
                    index={t.launch.imageStudio.index}
                    status={t.launch.realLabel}
                    real
                    title="Image Studio"
                    body={t.launch.imageStudio.body}
                    link={t.launch.imageStudio.visit}
                  />
                  <article className={cx("work-card")}>
                    <div className={cx("work-media")}>
                      <button type="button" className={cx("work-chrome")} aria-label={t.launch.aurenia.chromeLabel} onClick={hospitality}>
                        <span className={cx("work-dots")}>
                          <i />
                          <i />
                          <i />
                        </span>
                        <span>aurenia-residences.com</span>
                        <Ico name="up" className={cx("ico")} />
                      </button>
                      <Image src="/images/website-creation/aurenia-residences.webp" alt={t.launch.aurenia.alt} width={376} height={302} loading="lazy" />
                    </div>
                    <div className={cx("work-copy")}>
                      <div className={cx("work-meta")}>
                        <span>{t.launch.aurenia.index}</span>
                        <span className={cx("work-status")}>{t.launch.conceptLabel}</span>
                      </div>
                      <h3>Aurenia Residences</h3>
                      <p>{t.launch.aurenia.body}</p>
                      <button type="button" className={cx("work-link")} onClick={hospitality}>
                        {t.launch.aurenia.similar} <Ico name="up" className={cx("ico")} />
                      </button>
                    </div>
                  </article>
                  <WorkCard
                    href="https://dumitruculiuc.com/"
                    domain="dumitruculiuc.com"
                    image="/images/website-creation/dumitru-culiuc.webp"
                    alt={t.launch.dumitru.alt}
                    index={t.launch.dumitru.index}
                    status={t.launch.realLabel}
                    real
                    title="Dumitru Culiuc"
                    body={t.launch.dumitru.body}
                    link={t.launch.dumitru.visit}
                  />
                </div>
                <p className={cx("work-disclosure")}>{t.launch.disclosure}</p>
              </div>
              <article className={cx("launch-feature launch-build")}>
                <div className={cx("launch-copy")}>
                  <span className={cx("launch-index")}>{t.launch.build.index}</span>
                  <h3>{t.launch.build.title}</h3>
                  <p>{t.launch.build.body}</p>
                </div>
                <div className={cx("launch-visual build-visual")}>
                  <div className={cx("code-panel")}>
                    <div className={cx("code-head")}>
                      <i />
                      <i />
                      <i />
                      <span>website / foundation</span>
                    </div>
                    <div className={cx("code-lines")}>
                      <span>
                        <b>01</b> <em>&lt;main</em> <i>class</i>=<strong>&quot;experience&quot;</strong>
                        <em>&gt;</em>
                      </span>
                      <span>
                        <b>02</b> &nbsp; <em>&lt;section</em> <i>id</i>=<strong>&quot;home&quot;</strong> <em>/&gt;</em>
                      </span>
                      <span>
                        <b>03</b> &nbsp; <em>&lt;section</em> <i>id</i>=<strong>&quot;services&quot;</strong> <em>/&gt;</em>
                      </span>
                      <span>
                        <b>04</b> &nbsp; <em>&lt;section</em> <i>id</i>=<strong>&quot;contact&quot;</strong> <em>/&gt;</em>
                      </span>
                      <span>
                        <b>05</b> <em>&lt;/main&gt;</em>
                      </span>
                    </div>
                  </div>
                  <div className={cx("tech-checks")}>
                    {t.launch.build.checks.map((check) => (
                      <div key={check}>
                        <Ico name="checkcircle" className={cx("ico")} />
                        <b>{check}</b>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
              <article className={cx("launch-feature launch-growth")}>
                <div className={cx("launch-copy")}>
                  <span className={cx("launch-index")}>{t.launch.growth.index}</span>
                  <h3>{t.launch.growth.title}</h3>
                  <p>{t.launch.growth.body}</p>
                </div>
                <div className={cx("launch-visual growth-visual")}>
                  <div className={cx("growth-mini")}>
                    <div className={cx("growth-mini-header")}>
                      <span className={cx("growth-domain")}>
                        <Ico name="globe" className={cx("ico")} /> {t.launch.growth.domain}
                      </span>
                      <span className={cx("growth-ready")}>
                        <i /> {t.launch.growth.ready}
                      </span>
                    </div>
                    <div className={cx("growth-tiles")}>
                      {t.launch.growth.tiles.map(([title, sub], i) => (
                        <div key={title}>
                          <Ico name={(["chart", "spark", "messages"] as const)[i]} className={cx("ico")} />
                          <b>{title}</b>
                          <small>{sub}</small>
                        </div>
                      ))}
                    </div>
                    <div className={cx("growth-path")}>
                      <svg viewBox="0 0 350 50" preserveAspectRatio="none" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GROWTH_PATH_SVG }} />
                      <span>{t.launch.growth.next}</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
            <div className={cx("launch-bottom")}>
              <span>
                <Ico name="check" className={cx("ico")} /> {t.launch.bottomNote}
              </span>
              <button className={cx("btn")} type="button" onClick={focusIdea}>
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

function WorkCard(props: { href: string; domain: string; image: string; alt: string; index: string; status: string; real?: boolean; title: string; body: string; link: string }) {
  return (
    <article className={cx("work-card")}>
      <div className={cx("work-media")}>
        <a className={cx("work-chrome")} href={props.href} target="_blank" rel="noopener noreferrer" aria-label={props.link}>
          <span className={cx("work-dots")}>
            <i />
            <i />
            <i />
          </span>
          <span>{props.domain}</span>
          <Ico name="up" className={cx("ico")} />
        </a>
        <Image src={props.image} alt={props.alt} width={376} height={302} loading="lazy" />
      </div>
      <div className={cx("work-copy")}>
        <div className={cx("work-meta")}>
          <span>{props.index}</span>
          <span className={cx("work-status", props.real && "real")}>{props.status}</span>
        </div>
        <h3>{props.title}</h3>
        <p>{props.body}</p>
        <a className={cx("work-link")} href={props.href} target="_blank" rel="noopener noreferrer">
          {props.link} <Ico name="up" className={cx("ico")} />
        </a>
      </div>
    </article>
  );
}
