import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { bottomNavItems } from "@/lib/app-bottom-nav";
import { LOCALES } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { LOCKED_TOOLS } from "@/lib/plans/locked-tools";

/**
 * The menu and the first page of a website in the Network without a plan
 * (docs/network.md): everything stays in its place, the tools of a plan lead
 * to their locked views, and what is free stays open.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/image", () => ({ default: ({ src }: { src: string }) => createElement("img", { src, alt: "" }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => createElement("a", { href, ...rest }, children) }));
vi.mock("@/lib/websites/actions", () => ({ selectWebsite: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/components/points/points-box", () => ({ PointsBox: () => createElement("div", { "data-points": "" }), PointsCard: () => null }));

import { SidebarNav } from "@/components/sidebar-nav";

import { NetworkHome } from "./network-home";

const nav = getMessages("en").app.nav;
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replaceAll("&amp;", "&"));
const lock = { websiteId: "w1", label: "Needs a plan" };

describe("the menu", () => {
  const menu = (planLock: typeof lock | null, selected = "w1") => hrefs(renderToStaticMarkup(createElement(SidebarNav, { selectedWebsiteId: selected, t: nav, planLock })));

  it("keeps every item, and no page of a locked tool is linked directly", () => {
    const [open, locked] = [menu(null), menu(lock)];
    expect(locked).toHaveLength(open.length);
    expect(locked.filter((href) => href.startsWith("/websites/w1") && !href.endsWith("/improvements"))).toEqual([]);
    expect(locked.filter((href) => href.startsWith("/locked/")).length).toBeGreaterThan(5);
    // What is free for a Network profile is not behind a lock.
    for (const href of open.filter((entry) => !entry.startsWith("/websites/w1") && entry !== "/tasks")) expect(locked).toContain(href);
  });
  it("locks only the website without a plan, not the next one", () => {
    expect(menu(lock, "w2").some((href) => href.startsWith("/locked/"))).toBe(false);
  });
  it("does the same on the phone's bar", () => {
    const items = bottomNavItems({ pathname: "/dashboard", selectedWebsiteId: "w1", defaultWebsiteId: "w1", locked: false, planLockedId: "w1" });
    expect(items.map((item) => item.href).filter((href) => href?.startsWith("/websites/w1"))).toEqual([]);
  });
});

describe("the first page", () => {
  it("opens the free tools and shows every other with its locked view, in every language", () => {
    for (const locale of LOCALES) {
      for (const improvementsOn of [true, false]) {
        const html = renderToStaticMarkup(createElement(NetworkHome, { websiteId: "w1", domain: "bakery.example", locale, nav: getMessages(locale).app.nav, improvementsOn }));
        const links = hrefs(html);
        expect(links).toContain("/earn-credits");
        expect(links.filter((href) => href.startsWith("/locked/"))).toEqual(LOCKED_TOOLS.map((tool) => `/locked/${tool}?site=w1`));
        expect(links.includes("/websites/w1/improvements")).toBe(improvementsOn);
        expect(html).toContain("bakery.example");
        expect(html).not.toMatch(/\{\w+\}|undefined/);
      }
    }
  });
});
