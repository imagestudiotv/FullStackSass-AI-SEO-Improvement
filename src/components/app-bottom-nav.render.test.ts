import { readFileSync } from "node:fs";
import path from "node:path";

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { bottomNavItems, isNetworkPath, showsAppBottomNav } from "@/lib/app-bottom-nav";
import { LOCALES } from "@/lib/i18n/config";
import { APP_NAV_COPY } from "@/lib/i18n/dec12-app-nav";
import { getMessages } from "@/lib/i18n/messages";

/**
 * The dashboard's phone bottom menu bar (Daniel's design,
 * repget-planned-articles-v3.html `.mobile-nav`, 13 Dec 2026): its five
 * items, where they lead, which is lit, that it hides above 720px and on the
 * Network's own pages, and that "More" is the menu drawer's way in there.
 */

const nav = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, className, ...rest }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, className, ...rest }, children),
}));
vi.mock("@/lib/websites/actions", () => ({ selectWebsite: vi.fn(async () => undefined) }));

import { AppBottomNav } from "./app-bottom-nav";
import { MobileNav } from "./mobile-nav";

const en = APP_NAV_COPY.en;

function render(pathname: string, props: { selectedWebsiteId?: string | null; defaultWebsiteId?: string | null; locked?: unknown; locale?: keyof typeof APP_NAV_COPY } = {}) {
  nav.pathname = pathname;
  return renderToStaticMarkup(
    createElement(AppBottomNav, {
      copy: APP_NAV_COPY[props.locale ?? "en"],
      selectedWebsiteId: props.selectedWebsiteId === undefined ? "w1" : props.selectedWebsiteId,
      defaultWebsiteId: props.defaultWebsiteId === undefined ? "w1" : props.defaultWebsiteId,
      locked: (props.locked ?? null) as never,
    }),
  );
}

/** Each item: label -> { href, active }. */
function items(html: string) {
  const out: Record<string, { href: string | null; active: boolean; locked: boolean }> = {};
  for (const match of html.matchAll(/<(a|button)([^>]*)>(.*?)<\/\1>/g)) {
    const attrs = match[2];
    const label = match[3].replace(/<svg.*?<\/svg>/g, "");
    out[label] = {
      href: /href="([^"]+)"/.exec(attrs)?.[1] ?? null,
      active: /class="rg-app-nav-item active"/.test(attrs),
      locked: attrs.includes("data-locked-tool"),
    };
  }
  return out;
}

const active = (html: string) => Object.entries(items(html)).filter(([, item]) => item.active).map(([label]) => label);

beforeEach(() => {
  nav.pathname = "/dashboard";
});

describe("Phone bottom bar - items and links", () => {
  it("has Home, Network, Articles, Growth and More, in the design's order and icons", () => {
    const html = render("/websites/w1/content");
    expect(html).toMatch(/^<nav class="rg-app-nav" aria-label="Quick menu" data-app-bottom-nav="">/);
    expect(Object.keys(items(html))).toEqual(["Home", "Network", "Articles", "Growth", "More"]);
    expect((html.match(/<svg viewBox="0 0 24 24" class="ico"/g) ?? []).length).toBe(5);
  });

  it("leads to the selected website's dashboard, the Network, its Planned Articles and its Website Health", () => {
    const list = items(render("/websites/w1/content"));
    expect(list.Home.href).toBe("/dashboard");
    expect(list.Network.href).toBe("/network");
    expect(list.Articles.href).toBe("/websites/w1/content");
    expect(list.Growth.href).toBe("/websites/w1");
    // More is the drawer, not a page.
    expect(list.More.href).toBeNull();
    expect(render("/websites/w1/content")).toContain(`aria-label="${en.moreAria}" aria-haspopup="dialog"`);
  });

  it("follows the website in the address, and names a website that is not the default on Home", () => {
    const list = items(render("/websites/w2/google", { selectedWebsiteId: "w1", defaultWebsiteId: "w1" }));
    expect(list.Home.href).toBe("/dashboard?site=w2");
    expect(list.Articles.href).toBe("/websites/w2/content");
    expect(list.Growth.href).toBe("/websites/w2");
    // From a page with no website in its address: the selected one.
    expect(items(render("/settings", { selectedWebsiteId: "w3", defaultWebsiteId: "w1" })).Articles.href).toBe("/websites/w3/content");
  });

  it("drops the per-website items while there is no website, as the sidebar does", () => {
    expect(Object.keys(items(render("/dashboard", { selectedWebsiteId: null, defaultWebsiteId: null })))).toEqual(["Home", "Network", "More"]);
  });

  it("shows the growth tools locked in website-project mode, as the sidebar does", () => {
    const locked = { title: "{tool} needs a plan", body: "", back: "Back", cta: "See plans", pricingHref: "/billing", sectionLabel: "", projectsLabel: "", projectsHref: "/website-projects", noteTitle: "", noteBody: "" };
    const list = items(render("/website-projects", { locked }));
    expect(list.Home.locked).toBe(true);
    expect(list.Articles.locked).toBe(true);
    expect(list.Growth.locked).toBe(true);
    expect(list.Network.locked).toBe(false);
    expect(list.Network.href).toBe("/network");
  });

  it("is in all six app languages", () => {
    for (const locale of LOCALES) {
      const html = render("/dashboard", { locale });
      const copy = APP_NAV_COPY[locale];
      expect(Object.keys(items(html))).toEqual([copy.home, copy.network, copy.articles, copy.growth, copy.more]);
      expect(html).toContain(`aria-label="${copy.label}"`);
    }
    // Home and Network as the sidebar says them.
    for (const locale of LOCALES) {
      expect(APP_NAV_COPY[locale].home).toBe(getMessages(locale).app.nav.home);
      expect(APP_NAV_COPY[locale].network).toBe(getMessages(locale).app.nav.network);
    }
  });
});

describe("Phone bottom bar - the lit item", () => {
  it.each([
    ["/dashboard", "Home"],
    ["/tasks", "Home"],
    ["/websites/w1/copilot", "Home"],
    ["/websites/w1/content", "Articles"],
    ["/websites/w1/articles/a1", "Articles"],
    ["/websites/w1", "Growth"],
    ["/websites/w1/google", "Growth"],
    ["/websites/w1/ai-visibility", "Growth"],
    ["/websites/w1/traffic", "Growth"],
  ])("%s lights %s", (pathname, label) => {
    const html = render(pathname);
    expect(active(html)).toEqual([label]);
    expect(html).toMatch(new RegExp(`class="rg-app-nav-item active" aria-current="page"><svg.*?</svg>${label}<`));
  });

  it.each(["/settings", "/credits", "/websites/w1/backlinks", "/websites/w1/social", "/websites/w1/profile", "/billing"])("%s lights nothing (in the drawer)", (pathname) => {
    expect(active(render(pathname))).toEqual([]);
  });

  it("lights Network as the sidebar does, in every language", () => {
    for (const pathname of ["/network", "/network/messages", "/es/network", "/@acme", "/post/p1"]) {
      expect(bottomNavItems({ pathname, selectedWebsiteId: "w1" }).find((item) => item.key === "network")?.active).toBe(true);
    }
  });
});

describe("Phone bottom bar - where it shows", () => {
  it("is left off the Network's pages, which draw their own phone bar", () => {
    for (const pathname of ["/network", "/network/notifications", "/fr/network/explore", "/@acme", "/post/p1"]) {
      expect(isNetworkPath(pathname)).toBe(true);
      expect(showsAppBottomNav(pathname)).toBe(false);
      expect(render(pathname)).toBe("");
    }
    for (const pathname of ["/dashboard", "/websites/w1/content", "/settings"]) expect(showsAppBottomNav(pathname)).toBe(true);
  });

  it("hides above 720px and copies the design's bar at 720px and narrower", () => {
    const css = readFileSync(path.join(__dirname, "app-bottom-nav.css"), "utf8");
    const [desktop, phone] = css.split("@media (max-width: 720px)");
    expect(desktop).toMatch(/\.rg-app-nav \{\s*display: none;\s*\}/);
    expect(phone).toMatch(/\.rg-app-nav \{\s*display: flex;[^}]*position: fixed;[^}]*bottom: 0;[^}]*height: calc\(57px \+ max\(5px, env\(safe-area-inset-bottom\)\)\);[^}]*background: #fff;[^}]*border-top: 1px solid #e6e6e8;[^}]*z-index: 30;[^}]*padding: 5px 5px max\(5px, env\(safe-area-inset-bottom\)\);/);
    expect(phone).toMatch(/\.rg-app-nav-item \{[^}]*gap: 3px;[^}]*font-size: 9px;[^}]*color: #7a7c82;[^}]*min-width: 52px;/);
    expect(phone).toMatch(/\.rg-app-nav-item\.active \{\s*color: #c84605;\s*font-weight: 650;\s*\}/);
    expect(phone).toMatch(/\.rg-app-nav \.ico \{\s*width: 18px;\s*height: 18px;/);
    // Dark mode, and the toasts lifted to the design's 75px.
    expect(phone).toContain(".dark .rg-app-nav {");
    expect(phone).toContain("bottom: calc(var(--app-bottom-nav-h) + 13px) !important;");
  });
});

describe("Phone header - the menu button and the drawer", () => {
  const t = getMessages("en").app;
  const drawer = (pathname: string) => {
    nav.pathname = pathname;
    return renderToStaticMarkup(createElement(MobileNav, { t: t.nav, tools: createElement("span", null, "tools"), toolsLabel: en.tools }));
  };

  it("leaves the header's menu button to More at 720px and narrower, where the bar is", () => {
    expect(drawer("/websites/w1/content")).toMatch(/<button[^>]*class="[^"]*md:hidden max-\[720px\]:hidden[^"]*"[^>]*aria-label="Main"/);
  });

  it("keeps the header's menu button on the Network's pages, where the bar is not", () => {
    const html = drawer("/network");
    expect(html).toMatch(/<button[^>]*aria-label="Main"/);
    expect(html).not.toContain("max-[720px]:hidden");
  });
});
