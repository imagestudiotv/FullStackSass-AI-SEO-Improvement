import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import { websiteProjectsHref } from "@/lib/website-projects/shared";

/**
 * A website is required to finish setup (client, 2026-12-04: "we don't need
 * to allow registering without a website ... if you don't have one contact
 * RepGet and make one"): no "Skip for now" until the workspace has a website
 * of its own, and the website step offers the website-building request
 * instead, in every language.
 */

const nav = vi.hoisted(() => ({ pathname: "/onboarding/website" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));

import { HeaderTrailing } from "./header-trailing";

// Its props are optional as a whole (`= {}`), which createElement's overloads do not accept with an object: typed here.
const Header = HeaderTrailing as (props: { skipHref: string | null }) => ReturnType<typeof HeaderTrailing>;
const render = (skipHref: string | null) => renderToStaticMarkup(createElement(Header, { skipHref }));

describe("the setup header", () => {
  it("offers no skip while the workspace has no website", () => {
    nav.pathname = "/onboarding/website";
    expect(render(null)).toBe("");
  });

  it("goes back to the dashboard once it has one (adding another website)", () => {
    nav.pathname = "/onboarding/website";
    expect(render("/dashboard")).toBe('<a href="/dashboard">Skip for now</a>');
  });

  it("shows the checkout reassurance on the plan step either way", () => {
    nav.pathname = "/onboarding/plan";
    expect(render(null)).toContain("Secure checkout");
    expect(render("/dashboard")).not.toContain("Skip for now");
  });
});

describe("no website yet", () => {
  it("is offered a website built by RepGet, in every language", () => {
    expect(WEBSITE_PROJECT_COPY.en.onboardingPrompt).toBe("No website?");
    expect(WEBSITE_PROJECT_COPY.en.onboardingCta).toBe("We'll build one for you");
    for (const locale of LOCALES) {
      expect(WEBSITE_PROJECT_COPY[locale].onboardingPrompt.trim(), locale).not.toBe("");
      expect(WEBSITE_PROJECT_COPY[locale].onboardingCta.trim(), locale).not.toBe("");
    }
    // Where the link under the website form leads: the request for a new website.
    expect(websiteProjectsHref("new")).toBe("/website-projects?type=new#request");
  });
});
