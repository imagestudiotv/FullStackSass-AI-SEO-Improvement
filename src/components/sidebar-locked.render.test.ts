import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/website-projects", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/websites/actions", () => ({ selectWebsite: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));

import { getMessages } from "@/lib/i18n/messages";
import { lockedToolsFor } from "@/lib/website-projects/project-mode";

import { SidebarNav } from "./sidebar-nav";

/**
 * Website-project mode in the sidebar (Dec 8 ticket, the client's workspace
 * mockups): the growth tools stay in view, locked, each opening the upgrade
 * popup, and "Website studio" leads to the projects.
 */

const t = getMessages("en").app.nav;

describe("SidebarNav in website-project mode", () => {
  it("shows the growth tools with a lock instead of hiding them, and the projects link", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { t, locked: lockedToolsFor("en", "new") }));
    for (const tool of [t.home, t.growthCopilot, t.plannedArticles, t.backlinkExchange, t.opportunities, t.socialContent, t.websiteHealth, t.aiVisibility, t.losingTraffic]) {
      expect(html).toContain(`title="${tool}"`);
    }
    // Each locked tool is a button (the popup), never a link to a page that needs a website.
    expect(html.match(/data-locked-tool/g)?.length).toBeGreaterThanOrEqual(9);
    expect(html).not.toMatch(/href="\/websites\//);
    expect(html).toContain("Website studio");
    expect(html).toContain('href="/website-projects"');
    expect(html).toContain("New Website Creation");
    expect(html).toContain("Growth tools unlock with a growth plan after launch.");
  });

  it("says Website Improvements for an improvements customer", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { t, locked: lockedToolsFor("en", "improvements") }));
    expect(html).toContain("Website Improvements");
    expect(html).toContain("Improvement project access");
  });

  it("is the normal sidebar otherwise: per-site tools hidden with no website, nothing locked", () => {
    const html = renderToStaticMarkup(createElement(SidebarNav, { t }));
    expect(html).not.toContain("data-locked-tool");
    expect(html).not.toContain(`title="${t.plannedArticles}"`);
  });
});
