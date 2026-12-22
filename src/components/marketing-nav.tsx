"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { BrandHomeLink } from "@/components/brand-home-link";
import { CookieSettingsButton } from "@/components/consent-banner";
import { LanguageSwitcher } from "@/components/language-switcher";
import { CLOSED, escapeTarget, headerReducer, type MenuId } from "@/components/marketing-header-state";
import { FEATURE_TOOLS, IntegrationsShowcase, c, type Channel } from "@/components/marketing-mega-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { localePath, SITE_LANGUAGE_COOKIE, splitLocale } from "@/lib/i18n/config";
import type { siteMenuCopy } from "@/lib/i18n/home/site-menu";
import type { SiteChrome } from "@/lib/i18n/site-chrome";

import h from "./marketing-header.module.css";
import footer from "./site-footer.module.css";

/**
 * The public site's header and footer (client's homepage design,
 * 2026-11-03), on every public page.
 *
 * Client components so they can read the current locale from the pathname.
 * The layout is a server component with no access to the URL, so the nav
 * stayed in English on /es — a Spanish page with an English menu reads as a
 * half-finished translation, which is worse than not offering one.
 *
 * The words arrive as a prop (`chrome`, every language) from the server shell.
 * Never import messages.ts here: in a client component that ships the whole
 * dictionary to every visitor (see lib/i18n/site-chrome.ts).
 *
 * Every in-site link is built with localePath, so someone reading in Spanish
 * stays in Spanish as they navigate. Links to pages that exist only in English
 * (sign-in, sign-up, the legal pages) deliberately keep their own paths.
 */

/**
 * Declares the address's language around the banner, header, page and
 * footer, so /es is read as Spanish rather than English.
 *
 * <html lang> already says it on every public page (each root layout is
 * given its language: app/root-document.tsx); this repeats it on the frame,
 * from the same source as the menu's words (splitLocale of the pathname), so
 * the server and the browser agree - including on "/index", the name the
 * cached home page is regenerated under.
 */
export function MarketingFrame({ className, children }: { className?: string; children: ReactNode }) {
  const { locale } = splitLocale(usePathname());
  return (
    <div lang={locale} className={className}>
      {children}
    </div>
  );
}

/** The design's breakpoint for the phone menu (marketing-header.module.css). */
const DRAWER_QUERY = "(max-width:1100px)";

function subscribeDrawerQuery(onChange: () => void) {
  const query = window.matchMedia(DRAWER_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the phone menu replaces the bar's menus. False on the server, which renders the desktop placement. */
function useDrawerLayout() {
  return useSyncExternalStore(
    subscribeDrawerQuery,
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  );
}

/** The design's line icons (its `svgPaths`). */
const ICON_PATHS = {
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  up: <path d="M7 17 17 7M7 7h10v10" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  down: <path d="m6 9 6 6 6-6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  file: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h6" />,
  link: <path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2" />,
  spark: <path d="M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3" />,
  social: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="5" cy="5" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="m7 7 3 3m4 0 3-3m-7 7-3 3m7-3 3 3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 22S4 18 4 10V5l8-3 8 3v5c0 8-8 12-8 12z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  chart: <path d="M4 4v16h16M8 16v-4m4 4V8m4 8v-6" />,
  moon: <path d="M20.6 14.4A8.6 8.6 0 0 1 9.6 3.4 8.6 8.6 0 1 0 20.6 14.4Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </>
  ),
};

function Ico({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg className={h.ico} viewBox="0 0 24 24" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

/** Each tool's icon in the Features menu, in FEATURE_TOOLS order (the design's `features` list). */
const TOOL_ICONS: (keyof typeof ICON_PATHS)[] = ["file", "link", "spark", "social", "shield"];

const themeIcons = { light: <Ico name="moon" />, dark: <Ico name="sun" /> };

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

/**
 * The header of the 2026-12-08 homepage design (repget-step-34-graphite-backlink.html):
 * a flat white bar - the logo; Features and Integrations, which open their
 * menus on a click, then the pages; night mode, Sign in and "Start free ↗".
 * At 1100px and below the middle gives way to a menu button and a phone menu
 * with Features and Integrations as <details> sections.
 *
 * Features is the design's simpler menu: the five tools, each a link to the
 * page that tells about it (FEATURE_TOOLS), and the "One connected
 * workspace" card leading to /features. Integrations is today's menu,
 * unchanged (marketing-mega-menu.tsx IntegrationsShowcase).
 *
 * What opens and closes is marketing-header-state.ts. Added for keyboards:
 * each menu sits right after its button, so Tab walks into it; focus
 * leaving the header closes it; Escape hands focus back to the button.
 *
 * `impact`: RepGet Impact is open to everybody, so it is a sixth entry in
 * Features (and a link in the footer, below).
 */
export function MarketingNav({ chrome, impact = false }: { chrome: SiteChrome; impact?: boolean }) {
  const pathname = usePathname();
  const { locale, path } = splitLocale(pathname);
  const t = chrome[locale];
  const words = t.frame;
  const href = (target: string) => localePath(locale, target);
  const homeLabels = Object.fromEntries(Object.entries(chrome).map(([key, value]) => [key, value.a11y.brandHome]));

  const [state, dispatch] = useReducer(headerReducer, CLOSED);
  // The Integrations menu's selected channel, kept here so it survives moving between the bar and the phone menu.
  const [channel, setChannel] = useState<Channel["key"] | null>(null);
  const inDrawer = useDrawerLayout();

  // For sign-in and sign-up, whose address cannot say which language this visitor is reading.
  useEffect(() => {
    document.cookie = `${SITE_LANGUAGE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
  }, [locale]);

  /*
    A visitor is about to open a menu: draw the Integrations icons and load
    the words of each channel's line (marketing-mega-menu.tsx). A failed
    download only leaves those lines out.
  */
  const [awake, setAwake] = useState(false);
  const [drawingWords, setDrawingWords] = useState<{ of: typeof siteMenuCopy } | null>(null);
  const woken = useRef(false);
  const wake = () => {
    if (woken.current) return;
    woken.current = true;
    setAwake(true);
    import("@/lib/i18n/home/site-menu").then(
      (loaded) => setDrawingWords({ of: loaded.siteMenuCopy }),
      () => {},
    );
  };
  const drawings = drawingWords?.of(locale) ?? null;

  const zone = useRef<HTMLDivElement>(null);
  const triggers = useRef<Record<MenuId, HTMLButtonElement | null>>({ features: null, integrations: null });
  const menuButton = useRef<HTMLButtonElement>(null);
  const id = useId();

  // A new page closes everything, and so does crossing the phone breakpoint.
  const [seen, setSeen] = useState({ pathname, inDrawer });
  if (pathname !== seen.pathname || inDrawer !== seen.inDrawer) {
    setSeen({ pathname, inDrawer });
    dispatch({ type: "close" });
  }

  const open = state.open !== null || state.drawer;
  useEffect(() => {
    if (!open) return;
    const inside = (node: EventTarget | null) => node instanceof Node && Boolean(zone.current?.contains(node));
    function onPointerDown(event: PointerEvent) {
      if (!inside(event.target)) dispatch({ type: "close" });
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const back = escapeTarget(state);
      const hadFocus = inside(document.activeElement);
      dispatch({ type: "close" });
      if (!hadFocus || !back) return;
      (back === "drawer" ? menuButton.current : triggers.current[back])?.focus();
    }
    function onFocusIn(event: FocusEvent) {
      if (!inside(event.target)) dispatch({ type: "close" });
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, state]);

  const closeAll = () => dispatch({ type: "close" });
  const tools = FEATURE_TOOLS.map((tool, index) => ({
    href: href(tool.href),
    icon: TOOL_ICONS[index] ?? "spark",
    name: words.featuresMenu.tools[index]?.name ?? "",
    short: words.featuresMenu.tools[index]?.short ?? "",
  }));
  const { name, short, body } = words.featuresMenu.impact;
  if (impact) tools.push({ href: href("/impact"), icon: "chart", name, short });

  const featuresPanel = (
    <>
      <div className={h.menulinks}>
        {tools.map((tool) => (
          <Link prefetch={false} key={tool.href} href={tool.href} className={h.menulink} onClick={closeAll}>
            <span className={h["feature-icon"]}>
              <Ico name={tool.icon} />
            </span>
            <span>
              <strong>{tool.name}</strong>
              <small>{tool.short}</small>
            </span>
          </Link>
        ))}
      </div>
      <div className={h["menu-promo"]}>
        <div>
          <p className={h.eyebrow}>{words.featuresMenu.kicker}</p>
          <p className={h["menu-promo-title"]}>{words.featuresMenu.title}</p>
          <p className={h["menu-promo-body"]}>{impact ? body : words.featuresMenu.body}</p>
        </div>
        <Link prefetch={false} href={href("/features")} className={h["menu-promo-link"]} onClick={closeAll}>
          {words.featuresMenu.all}
          <Ico name="arrow" />
        </Link>
      </div>
    </>
  );
  const integrationsPanel = (
    <IntegrationsShowcase
      menu={t.menu}
      site={t.site}
      href={href}
      selected={channel}
      awake={awake}
      drawings={drawings}
      onSelect={setChannel}
      onNavigate={closeAll}
    />
  );

  const menus: { id: MenuId; label: string }[] = [
    { id: "features", label: t.menu.features },
    { id: "integrations", label: t.menu.integrations },
  ];
  const links = [
    { href: href("/success-stories"), label: t.nav.successStories, current: path === "/success-stories" },
    { href: href("/pricing"), label: t.nav.pricing, current: path === "/pricing" },
    // The Network (Daniel, 2026-12-04: "between pricing and blog"; docs/network.md); its profiles and posts too.
    { href: href("/network"), label: t.nav.network, current: path === "/network" || path.startsWith("/network/") || path.startsWith("/@") || path.startsWith("/post/") },
    { href: href("/blog"), label: t.nav.blog, current: path === "/blog" },
    { href: href("/contact"), label: t.nav.contact, current: path === "/contact" },
  ];
  const onFeatures = path === "/features";
  const drawerId = `${id}-mobile-menu`;

  return (
    <header className={h.header}>
      {/* Reaching the header is the first sign of a menu about to open: the Integrations icons are drawn by then. */}
      <div ref={zone} className={h.nav} onPointerEnter={wake}>
        <BrandHomeLink className={h.brand} labels={homeLabels}>
          {/* The page's primary logo, so it is not lazy-loaded. */}
          <Image src="/images/repget-logo.png" alt="RepGet" width={167} height={42} priority className={cx(h.logo, h["logo-light"])} />
          {/* The dark theme's copy: lazy, so a light page never fetches it. */}
          <Image
            src="/images/repget-logo-light.png"
            alt=""
            aria-hidden="true"
            width={167}
            height={42}
            className={cx(h.logo, h["logo-dark"])}
          />
        </BrandHomeLink>

        <nav aria-label={t.site.primaryNav} className={h.navlinks}>
          {menus.map((menu) => {
            const isOpen = state.open === menu.id;
            const panelId = `${id}-${menu.id}-menu`;
            return (
              // Button and menu side by side, so Tab goes from the button into its open menu.
              <div key={menu.id} style={{ display: "contents" }}>
                <button
                  ref={(node) => {
                    triggers.current[menu.id] = node;
                  }}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  data-menu-trigger={menu.id}
                  className={cx(h.navlink, menu.id === "features" && onFeatures && h.active)}
                  onClick={() => {
                    wake();
                    dispatch({ type: "toggle", menu: menu.id });
                  }}
                >
                  {menu.label}
                  <Ico name="down" />
                </button>
                <div
                  id={panelId}
                  role="region"
                  aria-label={menu.label}
                  data-menu={menu.id}
                  className={cx(h.mega, menu.id === "features" ? h["features-mega"] : h["integrations-mega"], isOpen && h.open)}
                >
                  {inDrawer ? null : menu.id === "features" ? featuresPanel : integrationsPanel}
                </div>
              </div>
            );
          })}
          {links.map((link) => (
            <Link
              prefetch={false}
              key={link.href}
              href={link.href}
              aria-current={link.current ? "page" : undefined}
              className={cx(h.navlink, link.current && h.active)}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className={h.navright}>
          <ThemeToggle label={t.a11y.darkMode} className={h.theme} icons={themeIcons} />
          <Link prefetch={false} href="/sign-in" className={h.signin}>
            {t.nav.signIn}
          </Link>
          <Link prefetch={false} href="/sign-up" className={h.cta}>
            {words.startFree}
            <Ico name="up" />
          </Link>
          <button
            ref={menuButton}
            type="button"
            aria-controls={drawerId}
            aria-expanded={state.drawer}
            aria-label={state.drawer ? t.site.closeMenu : t.a11y.openMenu}
            className={h.toggle}
            onClick={() => {
              wake();
              dispatch({ type: "drawer" });
            }}
          >
            <Ico name={state.drawer ? "x" : "menu"} />
          </button>
        </div>

        <nav id={drawerId} aria-label={t.site.primaryNav} className={cx(h["mobile-menu"], state.drawer && h.open)}>
          <details className={h.details}>
            <summary className={h.summary}>
              {t.menu.features} <Ico name="down" />
            </summary>
            {inDrawer ? (
              <div className={h["mobile-features"]}>
                {tools.map((tool) => (
                  <Link prefetch={false} key={tool.href} href={tool.href} className={h["mobile-feature"]} onClick={closeAll}>
                    <Ico name={tool.icon} />
                    <span>
                      <strong>{tool.name}</strong>
                      <small>{tool.short}</small>
                    </span>
                    <Ico name="chevron" />
                  </Link>
                ))}
                <Link prefetch={false} href={href("/features")} className={h["mobile-link"]} onClick={closeAll}>
                  {words.featuresMenu.all} <Ico name="arrow" />
                </Link>
              </div>
            ) : null}
          </details>
          <details className={h.details}>
            <summary className={h.summary}>
              {t.menu.integrations} <Ico name="down" />
            </summary>
            <div className={cx(h["mobile-integrations"], c("mobile-integrations"))}>{inDrawer ? integrationsPanel : null}</div>
          </details>
          {links.map((link) => (
            <Link
              prefetch={false}
              key={link.href}
              href={link.href}
              aria-current={link.current ? "page" : undefined}
              className={h["mobile-link"]}
              onClick={closeAll}
            >
              {link.label} <Ico name="chevron" />
            </Link>
          ))}
          <Link prefetch={false} href="/sign-in" className={h["mobile-link"]} onClick={closeAll}>
            {t.nav.signIn} <Ico name="chevron" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

/**
 * Footer link groups, localised the same way: Product, Company and Legal,
 * as the design's three columns beside the brand.
 */
export function MarketingFooterLinks({ chrome, impact = false }: { chrome: SiteChrome; impact?: boolean }) {
  const pathname = usePathname();
  const { locale } = splitLocale(pathname);
  const t = chrome[locale];
  const href = (path: string) => localePath(locale, path);

  const groups = [
    {
      title: t.footer.product,
      items: [
        // Every tool, with the dashboard recordings (client, 2026-11-27).
        { href: href("/features"), label: t.footer.features },
        { href: href("/website-creation"), label: t.footer.websiteCreation },
        // Beside it (Daniel, 2026-12-11).
        { href: href("/website-improvements"), label: t.footer.websiteImprovements },
        { href: href("/audit"), label: t.footer.freeCheck },
        // The 30 day plan (Daniel, 2026-12-23).
        { href: href("/plan"), label: t.footer.startPlan },
        { href: href("/tools"), label: t.footer.freeTools },
        { href: href("/pricing"), label: t.footer.pricing },
        // The product pages, each in the visitor's language.
        { href: href("/ai-blog-writer"), label: t.footer.aiBlogWriter },
        { href: href("/backlinks"), label: t.footer.backlinks },
        { href: href("/rank-on-chatgpt"), label: t.footer.rankOnChatgpt },
        ...(impact ? [{ href: href("/impact"), label: t.frame.featuresMenu.impact.name }] : []),
        /*
          The cash Affiliate Program only (client, 2026-10-23: two
          "partner" links side by side confused visitors). The credit
          referral page, /affiliate, is still linked from /partners and
          customers keep their referral link in Settings.
          "Backlink exchange" and "Monetize your blog" are gone (client,
          2026-11-21): their pages now open /backlinks and this program
          (lib/seo/moved-pages.ts).
        */
        { href: href("/partners"), label: t.footer.partners },
      ],
    },
    {
      /*
        Through href() too: about, stories, FAQ and contact have translated
        pages, and a German reader following one from here should land on the
        German one. (href leaves a page that exists only in English on its
        own path; the blog's front page has a page per language.)
      */
      title: t.footer.company,
      items: [
        { href: href("/about"), label: t.footer.about },
        // The Network, right after About (client, 2026-12-08: "we just add Network after About").
        { href: href("/network"), label: t.nav.network },
        // Also in the header; listed here so the footer stays a full index.
        { href: href("/success-stories"), label: t.nav.successStories },
        // The customer directory, beside the stories it belongs with (client, 2026-11-12).
        // /discover moved to the Network's directory (2026-12-04).
        { href: href("/network/explore"), label: t.footer.discover },
        { href: href("/blog"), label: t.footer.blog },
        { href: href("/faq"), label: t.footer.faq },
        { href: href("/contact"), label: t.footer.contact },
        { href: `${href("/contact")}#feedback`, label: t.footer.feedback },
      ],
    },
    {
      /*
        Legal pages stay in English: privacy, terms and refunds carry
        commitments with specific legal meanings, and a mistranslated one is
        a liability rather than a typo.
      */
      title: t.footer.legal,
      cookieSettings: true,
      items: [
        { href: "/privacy", label: t.footer.privacy },
        { href: "/terms", label: t.footer.terms },
        { href: "/refunds", label: t.footer.refunds },
      ],
    },
  ];

  return (
    <>
      {groups.map((group) => (
        <nav key={group.title} aria-label={group.title} className={footer["rft-column"]}>
          <p className={footer["rft-column-title"]}>{group.title}</p>
          <ul>
            {group.items.map((item) => (
              <li key={item.href}>
                <Link prefetch={false} href={item.href}>{item.label}</Link>
              </li>
            ))}
            {/* Opens the cookie panel: the choice, or that there is none with no Google tag configured. */}
            {group.cookieSettings ? (
              <li>
                <CookieSettingsButton label={t.consent.settings} className={footer["rft-footer-link"]} />
              </li>
            ) : null}
          </ul>
        </nav>
      ))}
    </>
  );
}

/**
 * Tagline under the footer logo, with the language switcher and night mode
 * beneath it, drawn as the design's footer controls.
 *
 * The switcher is still hidden on pages that exist only in English, which is
 * the component's own behaviour rather than anything decided here.
 */
export function MarketingTagline({ chrome }: { chrome: SiteChrome }) {
  const pathname = usePathname();
  const { locale } = splitLocale(pathname);
  const t = chrome[locale];
  const icon = { fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <>
      <p>{t.footer.tagline}</p>
      <div className={footer["rft-controls"]}>
        <LanguageSwitcher
          label={t.a11y.changeLanguage}
          appearance={{
            summary: footer["rft-language"],
            name: footer["rft-language-name"],
            icon: (
              <svg viewBox="0 0 24 24" aria-hidden="true" {...icon}>
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3c-5 5.4-5 12.6 0 18M12 3c5 5.4 5 12.6 0 18" />
              </svg>
            ),
            chevron: <span className={footer["rft-language-chevron"]} aria-hidden="true" />,
          }}
        />
        <ThemeToggle
          label={t.a11y.darkMode}
          className={footer["rft-theme-toggle"]}
          icons={{
            light: (
              <svg viewBox="0 0 24 24" aria-hidden="true" {...icon}>
                <path d="M20.6 14.4A8.6 8.6 0 0 1 9.6 3.4 8.6 8.6 0 1 0 20.6 14.4Z" />
              </svg>
            ),
            dark: (
              <svg viewBox="0 0 24 24" aria-hidden="true" {...icon}>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
              </svg>
            ),
          }}
        />
      </div>
    </>
  );
}

/**
 * The footer's "Back to top": a smooth scroll to the top of the page, or an
 * instant one for someone who asked for reduced motion. A link to "#top"
 * underneath, which every browser scrolls to the top even without script.
 */
export function BackToTop({ chrome }: { chrome: SiteChrome }) {
  const { locale } = splitLocale(usePathname());
  const t = chrome[locale].site;
  return (
    <a
      href="#top"
      aria-label={t.backToTopLabel}
      className={footer["rft-back-to-top"]}
      onClick={(event) => {
        event.preventDefault();
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }}
    >
      {t.backToTop}{" "}
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 19V5m-6 6 6-6 6 6" />
      </svg>
    </a>
  );
}
