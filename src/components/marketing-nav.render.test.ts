import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, PREFIXED_LOCALES, TRANSLATED_PATHS } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { siteChrome } from "@/lib/i18n/site-chrome";

/**
 * The public menu and footer keep a visitor in their language: on /de, every
 * link to a page that exists in German goes to the German page. The desktop
 * menu sent Success stories, Blog and Contact to the English pages (client,
 * 2026-10-13: "translated pages ... are missing").
 */

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
import { BrandHomeLink } from "./brand-home-link";
import { BackToTop, MarketingFooterLinks, MarketingFrame, MarketingNav, MarketingTagline } from "./marketing-nav";

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

describe.each(PREFIXED_LOCALES)("on the %s pages", (locale) => {
  const chrome = siteChrome();

  it.each([
    ["menu", MarketingNav],
    ["footer", MarketingFooterLinks],
  ] as const)("the %s links to the translated version of every translated page", (_, Component) => {
    nav.pathname = `/${locale}`;
    const links = hrefs(renderToStaticMarkup(createElement(Component, { chrome })));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const path = link.split(/[?#]/)[0] || "/";
      if (!path.startsWith("/") || path.startsWith(`/${locale}`)) continue;
      // An unprefixed link is only right for a page that has no translation.
      expect(TRANSLATED_PATHS.has(path), `${link} on /${locale} should be /${locale}${path === "/" ? "" : path}`).toBe(false);
    }
  });
});

describe("the header logo", () => {
  it.each([
    ["/", "/"],
    ["/pricing", "/"],
    ["/tools", "/"],
    ["/de", "/de"],
    ["/es/pricing", "/es"],
    ["/it/blog/some-post", "/it"],
  ])("on %s goes to the homepage in that language (%s)", (pathname, home) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(BrandHomeLink, null, "RepGet"));
    expect(hrefs(html)).toEqual([home]);
  });
});

/**
 * One program in the footer (client, 2026-10-23): the cash Affiliate Program,
 * under that name in each language. The credit referral page (/affiliate) is
 * no longer listed there; /partners still links to it.
 */
describe("the footer's program link", () => {
  it.each([
    ["/", "/partners", "Affiliate Program"],
    ["/es", "/es/partners", "Programa de afiliados"],
    ["/fr", "/fr/partners", "Programme d’affiliation"],
    ["/it", "/it/partners", "Programma di affiliazione"],
    ["/de", "/de/partners", "Affiliate-Programm"],
  ])("on %s is the Affiliate Program (%s), and the credit referral page is not listed", (pathname, partners, label) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingFooterLinks, { chrome: siteChrome() }));
    expect(hrefs(html)).toContain(partners);
    expect(hrefs(html).filter((href) => href.endsWith("/affiliate"))).toEqual([]);
    expect(html).toContain(`>${label}</a>`);
  });
});

/**
 * "Backlink exchange" and "Monetize your blog" are out of the footer (client,
 * 2026-11-21); their pages redirect to /backlinks and /partners, both still listed.
 */
describe("the footer's removed pages", () => {
  it.each(["/", "/es", "/fr", "/it", "/de"])("on %s are not listed", (pathname) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingFooterLinks, { chrome: siteChrome() }));
    const links = hrefs(html);
    expect(links.filter((href) => href.endsWith("/backlink-exchange") || href.endsWith("/publishers"))).toEqual([]);
    expect(links).toContain(pathname === "/" ? "/backlinks" : `${pathname}/backlinks`);
    expect(links).toContain(pathname === "/" ? "/partners" : `${pathname}/partners`);
  });
});

/** The AI Blog Writer page (client, 2026-11-27): in the footer's Product group, in the page's language, before Backlinks. */
describe("the footer's AI Blog Writer link", () => {
  it.each([
    ["/", "/ai-blog-writer", "/backlinks", "AI Blog Writer"],
    ["/es", "/es/ai-blog-writer", "/es/backlinks", "Redactor de blog con IA"],
    ["/fr", "/fr/ai-blog-writer", "/fr/backlinks", "Rédacteur de blog IA"],
    ["/it", "/it/ai-blog-writer", "/it/backlinks", "Redattore di blog con IA"],
    ["/de", "/de/ai-blog-writer", "/de/backlinks", "KI-Blogautor"],
  ])("on %s goes to %s", (pathname, page, backlinks, label) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingFooterLinks, { chrome: siteChrome() }));
    const links = hrefs(html);
    expect(links.indexOf(backlinks)).toBe(links.indexOf(page) + 1);
    expect(html).toContain(`>${label}</a>`);
  });

  it("is the SEO articles tool's page in the header's Features menu", () => {
    nav.pathname = "/it";
    const chrome = siteChrome();
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    expect(html).toMatch(new RegExp(`href="/it/ai-blog-writer"[^>]*><span[^>]*><svg[^]*?</span><span><strong>${esc(chrome.it.frame.featuresMenu.tools[0].name)}</strong>`));
  });
});

/** The customer directory (client, 2026-11-12), right after Success Stories, in the page's language. */
describe("the footer's customer directory link", () => {
  it.each([
    ["/", "/success-stories", "/network/explore", "Customer directory"],
    ["/es", "/es/success-stories", "/es/network/explore", "Directorio de clientes"],
    ["/fr", "/fr/success-stories", "/fr/network/explore", "Annuaire des clients"],
    ["/it", "/it/success-stories", "/it/network/explore", "Directory dei clienti"],
    ["/de", "/de/success-stories", "/de/network/explore", "Kundenverzeichnis"],
  ])("on %s follows Success Stories and goes to %s", (pathname, stories, discover, label) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingFooterLinks, { chrome: siteChrome() }));
    const links = hrefs(html);
    expect(links.indexOf(discover)).toBe(links.indexOf(stories) + 1);
    expect(html).toContain(`>${label}</a>`);
  });
});

/**
 * The page's language, on the frame around the public pages too (their
 * <html lang> is set by their root layout) - from the same source as the
 * menu's words.
 */
describe("the frame's language", () => {
  it.each([
    ["/", "en"],
    ["/pricing", "en"],
    // The name the cached home page is regenerated under (lib/i18n/config.ts).
    ["/index", "en"],
    ["/_not-found", "en"],
    ["/xx", "en"],
    ["/es", "es"],
    ["/es/index", "es"],
    ["/fr/pricing", "fr"],
    ["/it/blog/some-post", "it"],
    ["/de/tools/robots-checker", "de"],
  ])("on %s is %s", (pathname, lang) => {
    nav.pathname = pathname;
    // children arrive as the third argument; the cast covers the props object without them.
    const html = renderToStaticMarkup(createElement(MarketingFrame, { className: "frame" } as ComponentProps<typeof MarketingFrame>, "page"));
    expect(html).toBe(`<div lang="${lang}" class="frame">page</div>`);
  });
});

describe("the language switcher", () => {
  it("names each language in its own language, and its button in the page's", () => {
    nav.pathname = "/es/pricing";
    const html = renderToStaticMarkup(createElement(MarketingTagline, { chrome: siteChrome() }));
    expect(html).toMatch(new RegExp(`<summary aria-label="${getMessages("es").app.common.changeLanguage}"`));
    const links = [...html.matchAll(/<a\s[^>]*>/g)].map((match) => match[0]);
    expect(links).toHaveLength(LOCALES.length);
    for (const locale of LOCALES) {
      // hreflang as React writes it (hrefLang), and lang as its own attribute, not the tail of hreflang.
      const matching = links.filter(
        (link) => new RegExp(`\\shreflang="${locale}"`, "i").test(link) && new RegExp(`\\slang="${locale}"`).test(link),
      );
      expect(matching, locale).toHaveLength(1);
    }
  });

  it("keeps the English name on English pages", () => {
    nav.pathname = "/pricing";
    expect(renderToStaticMarkup(createElement(MarketingTagline, { chrome: siteChrome() }))).toContain('aria-label="Change language"');
  });
});

/** What only a screen reader hears in the header: in the page's language too. */
describe("the header's screen-reader labels", () => {
  const chrome = siteChrome();
  const homeLabels = Object.fromEntries(Object.entries(chrome).map(([locale, words]) => [locale, words.a11y.brandHome]));

  it.each([
    ["/", "en", "Open menu", "RepGet home"],
    ["/pricing", "en", "Open menu", "RepGet home"],
    ["/es/pricing", "es", "Abrir menú", "Inicio de RepGet"],
    ["/it/blog", "it", "Apri il menu", "Home di RepGet"],
  ] as const)("on %s are in %s", (pathname, locale, openMenu, brandHome) => {
    nav.pathname = pathname;
    expect(getMessages(locale).app.common.openMenu).toBe(openMenu);
    expect(getMessages(locale).app.common.brandHome).toBe(brandHome);
    expect(renderToStaticMarkup(createElement(MarketingNav, { chrome }))).toContain(`aria-label="${openMenu}"`);
    const logo = renderToStaticMarkup(createElement(BrandHomeLink, { labels: homeLabels } as ComponentProps<typeof BrandHomeLink>, "RepGet"));
    expect(logo).toContain(`aria-label="${brandHome}"`);
  });

  it.each([
    ["/", "Dark mode"],
    ["/es/pricing", "Modo oscuro"],
    ["/fr/blog", "Mode sombre"],
    ["/it/blog", "Modalità scura"],
    ["/de", "Dunkelmodus"],
  ] as const)("the night mode button on %s is named %s, in the header and the footer, and starts light", (pathname, label) => {
    nav.pathname = pathname;
    for (const Component of [MarketingNav, MarketingTagline]) {
      const html = renderToStaticMarkup(createElement(Component, { chrome }));
      expect(html).toContain(`aria-label="${label}" aria-pressed="false" title="${label}"`);
    }
  });

  it("the logo stays English for a caller that passes no labels", () => {
    nav.pathname = "/de";
    expect(renderToStaticMarkup(createElement(BrandHomeLink, null, "RepGet"))).toContain('aria-label="RepGet home"');
  });

  it.each([
    ["/", "Back to top of page", "Back to top"],
    ["/es/pricing", "Volver al principio de la página", "Volver arriba"],
    ["/de", "Zum Seitenanfang", "Nach oben"],
  ] as const)("the footer's back-to-top link on %s is in the page's language", (pathname, label, text) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(BackToTop, { chrome }));
    expect(html).toMatch(new RegExp(`^<a href="#top" aria-label="${label}"[^>]*>${text} <svg`));
  });
});

/**
 * The header of the 2026-12-08 design (repget-step-34-graphite-backlink.html):
 * Features and Integrations are buttons that open their menus on a click
 * (marketing-header-state.ts), the Features menu the design's five tools and
 * its card, Integrations today's menu; the phone menu has both as <details>.
 */
describe("the header's menus", () => {
  const chrome = siteChrome();
  const social = ["Instagram", "Facebook", "TikTok", "LinkedIn", "X (Twitter)", "YouTube", "Threads", "Pinterest", "Bluesky", "Reddit", "Quora"];
  const connections = ["WordPress", "Shopify", "Webflow", "Wix", "Ghost", "Webhooks", "Search Console", "Analytics"];

  it.each(LOCALES.map((locale) => [locale === "en" ? "/" : `/${locale}`, locale] as const))(
    "on %s both are closed disclosure buttons, in the page's language, controlling a menu that exists",
    (pathname, locale) => {
      nav.pathname = pathname;
      const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
      for (const [id, label] of [
        ["features", chrome[locale].menu.features],
        ["integrations", chrome[locale].menu.integrations],
      ] as const) {
        const trigger = new RegExp(`<button type="button" aria-expanded="false" aria-controls="([^"]+)" data-menu-trigger="${id}" class="[^"]*">${esc(label)}<svg`).exec(html);
        expect(trigger, label).not.toBeNull();
        // The menu right after its button, closed.
        const after = html.slice(html.indexOf(trigger![0]) + trigger![0].length);
        expect(after).toMatch(new RegExp(`^[^]*?</button><div id="${trigger![1]}" role="region" aria-label="${esc(label)}" data-menu="${id}" class="[^"]*"`));
        expect(new RegExp(`id="${trigger![1]}"[^>]*class="([^"]*)"`).exec(html)![1].split(" ")).not.toContain("open");
      }
    },
  );

  it("the bar lists the design's pages, night mode, Sign in and Start free", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    for (const label of ["Success Stories", "Pricing", "Network", "Blog", "Contact", "Sign in", "Start free"]) expect(html, label).toContain(`>${label}`);
    expect(html).not.toContain(chrome.en.nav.howItWorks);
    expect(hrefs(html)).toEqual(expect.arrayContaining(["/sign-in", "/sign-up", "/success-stories", "/pricing", "/network", "/blog", "/contact"]));
  });

  it.each(LOCALES)("%s: the Features menu is the design's five tools, each a link to its page, and the card to all features", (locale) => {
    nav.pathname = locale === "en" ? "/" : `/${locale}`;
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const menu = html.slice(html.indexOf('data-menu="features"'), html.indexOf('data-menu-trigger="integrations"'));
    const words = chrome[locale].frame.featuresMenu;
    expect(words.tools).toHaveLength(5);
    const prefix = locale === "en" ? "" : `/${locale}`;
    expect(hrefs(menu)).toEqual([
      `${prefix}/ai-blog-writer`,
      `${prefix}/backlinks`,
      `${prefix}/rank-on-chatgpt`,
      `${prefix}/features#social`,
      `${prefix}/audit`,
      `${prefix}/features`,
    ]);
    for (const tool of words.tools) {
      expect(menu).toContain(`<strong>${esc(tool.name)}</strong><small>${esc(tool.short)}</small>`);
    }
    for (const text of [words.kicker, words.title, words.body, words.all]) expect(menu).toContain(esc(text));
  });

  it("the English Features menu has the design's words", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    for (const text of [
      "SEO articles",
      "From ideas to published content",
      "Backlinks &amp; authority",
      "Understand where AI mentions you",
      "Social content",
      "Website health",
      "One connected workspace",
      "Everything works together.",
      "Explore all features",
    ]) {
      expect(html, text).toContain(text);
    }
  });

  it("the Integrations menu lists the eleven channels RepGet works with (no Google Business Profile) and eight connections, with their counts", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    for (const name of [...social, ...connections]) expect(html, name).toContain(`>${name}</span>`);
    expect(html).toContain(">11 platforms<");
    expect(html).not.toContain("Google Business Profile");
    expect(html).toContain(">8 connections<");
    // Its footer starts with the general line; an entry replaces it when hovered or focused.
    expect(html).toContain(`>${chrome.en.menu.footerTitle}</p>`);
    expect(html).toContain(`>${chrome.en.menu.explore} </a>`);
  });

  it("the closed Integrations menu holds its links and words for search engines, but no icons", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const menu = html.slice(html.indexOf('data-menu="integrations"'), html.indexOf("</nav>"));
    expect(menu).toContain("WordPress");
    expect(menu).not.toContain("<svg");
  });

  it("only connections with a public setup guide are links; the rest are buttons that preview", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const links = hrefs(html);
    for (const guide of ["wordpress-plugin", "shopify", "webflow", "wix", "ghost", "webhook"]) {
      expect(links).toContain(`/docs/integrations/${guide}`);
    }
    for (const name of [...social, "Search Console", "Analytics"]) {
      expect(html, name).toMatch(new RegExp(`<button type="button" class="[^"]*"><span class="[^"]*">.*?</span><span class="[^"]*">${name.replace(/[()]/g, "\\$&")}</span>`));
    }
  });

  it("every link in the header goes to a real page, in the page's language", () => {
    nav.pathname = "/de";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const links = [...html.matchAll(/<a\s[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    for (const path of ["/de/ai-blog-writer", "/de/audit", "/de/features", "/de/features#social", "/de/backlinks", "/de/rank-on-chatgpt", "/de/success-stories", "/de/network", "/de/docs/integrations", "/de/docs/integrations/wordpress-plugin"]) {
      expect(links).toContain(path);
    }
    for (const link of links) {
      const path = link.replace(/^\/de(?=[/?#]|$)/, "").split(/[?#]/)[0] || "/";
      if (path === "/sign-in" || path === "/sign-up") continue;
      expect(TRANSLATED_PATHS.has(path), link).toBe(true);
    }
  });

  it("marks the page the visitor is on", () => {
    nav.pathname = "/es/pricing";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    expect(html).toMatch(/<a aria-current="page" href="\/es\/pricing"|<a href="\/es\/pricing" aria-current="page"/);
  });

  it.each(["/it/network", "/it/network/rankings", "/it/@brightframe", "/it/network/u/brightframe", "/it/post/1"])("marks the Network on %s", (pathname) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const current = [...html.matchAll(/<a\s[^>]*aria-current="page"[^>]*>/g)].map(([tag]) => /href="([^"]+)"/.exec(tag)?.[1]);
    expect(new Set(current)).toEqual(new Set(["/it/network"]));
  });

  it("the phone menu is a closed disclosure with both menus as <details>, the pages and Sign in", () => {
    nav.pathname = "/it";
    const html = renderToStaticMarkup(createElement(MarketingNav, { chrome }));
    const button = /<button type="button" aria-controls="([^"]+)" aria-expanded="false" aria-label="([^"]+)"/.exec(html);
    expect(button).not.toBeNull();
    const [, drawerId, label] = button!;
    expect(label).toBe(chrome.it.a11y.openMenu);
    const start = html.indexOf(`<nav id="${drawerId}"`);
    expect(start).toBeGreaterThan(0);
    const drawer = html.slice(start);
    expect(drawer).toMatch(new RegExp(`<details class="[^"]*"><summary class="[^"]*">${esc(chrome.it.menu.features)} <svg`));
    expect(drawer).toMatch(new RegExp(`<details class="[^"]*"><summary class="[^"]*">${esc(chrome.it.menu.integrations)} <svg`));
    // The sections' contents are drawn once the phone layout is known (in the browser); the pages are links.
    expect(hrefs(drawer)).toEqual(["/it/success-stories", "/it/pricing", "/it/network", "/it/blog", "/it/contact", "/sign-in"]);
  });
});

/** The Network in the footer (client, 2026-12-08: "we just add Network after About"). */
describe("the footer's Network link", () => {
  it.each([
    ["/", "/about", "/network", "Network"],
    ["/es", "/es/about", "/es/network", getMessages("es").nav.network],
    ["/fr", "/fr/about", "/fr/network", getMessages("fr").nav.network],
    ["/it", "/it/about", "/it/network", getMessages("it").nav.network],
    ["/de", "/de/about", "/de/network", getMessages("de").nav.network],
    ["/ro", "/ro/about", "/ro/network", getMessages("ro").nav.network],
  ])("on %s comes right after About", (pathname, about, network, label) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(MarketingFooterLinks, { chrome: siteChrome() }));
    const links = hrefs(html);
    expect(links.indexOf(network)).toBe(links.indexOf(about) + 1);
    expect(html).toContain(`>${esc(label)}</a>`);
  });
});

/** RepGet Impact (docs/impact.md): in the Features menu and the footer only while its switch is on. */
describe.each(LOCALES)("RepGet Impact in the menus, in %s", (locale) => {
  const path = locale === "en" ? "/impact" : `/${locale}/impact`;
  it.each([
    ["menu", MarketingNav],
    ["footer", MarketingFooterLinks],
  ] as const)("the %s leads there only when it is open", (_, Component) => {
    nav.pathname = locale === "en" ? "/" : `/${locale}`;
    const chrome = siteChrome();
    expect(hrefs(renderToStaticMarkup(createElement(Component, { chrome })))).not.toContain(path);
    expect(hrefs(renderToStaticMarkup(createElement(Component, { chrome, impact: true })))).toContain(path);
  });
  it("the menu's card counts the tools that are listed", () => {
    const words = siteChrome()[locale].frame.featuresMenu;
    const menu = (impact: boolean) => renderToStaticMarkup(createElement(MarketingNav, { chrome: siteChrome(), impact }));
    nav.pathname = locale === "en" ? "/" : `/${locale}`;
    expect(words.impact.body).not.toBe(words.body);
    expect(menu(false)).toContain(esc(words.body));
    expect(menu(true)).toContain(esc(words.impact.body));
  });
});
