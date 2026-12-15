import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { getMessages } from "@/lib/i18n/messages";
import { localizeLaunchSteps } from "@/lib/onboarding/launch-copy";

import { SetupTracker } from "./setup-tracker";

const state = vi.hoisted(() => ({ pathname: "/dashboard" }));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

const steps = [
  { id: "profile", title: "Check your business profile", description: "Why it matters.", href: "/profile", icon: "site", done: false, optional: false },
  { id: "site", title: "Connect your site", description: "Why it matters.", href: "/connect", icon: "site", done: true, optional: false },
] as Parameters<typeof SetupTracker>[0]["steps"];

function render(pathname: string) {
  state.pathname = pathname;
  return renderToStaticMarkup(createElement(SetupTracker, { steps }));
}

/** The open panel lists the steps; the badge only offers to show them. */
describe("the setup panel never opens by itself", () => {
  it.each(["/dashboard", "/websites/site-1/content", "/websites/site-1/backlinks", "/credits/buy", "/websites/site-1/articles/article-1"])(
    "starts as the badge on %s, still offering the steps",
    (pathname) => {
      const html = render(pathname);
      expect(html).not.toContain("Check your business profile");
      expect(html).toContain("Show setup steps - 1 left");
    },
  );
});

describe("the badge counts what Setup counts", () => {
  it("leaves out Launched live, as the sidebar and Setup do (lib/onboarding/progress.ts)", () => {
    state.pathname = "/dashboard";
    const withLaunch = [...steps, { id: "launched", title: "Launched live", description: "Why it matters.", href: "/setup", icon: "site", done: false, optional: false }] as typeof steps;
    const html = renderToStaticMarkup(createElement(SetupTracker, { steps: withLaunch }));
    expect(html).toContain("Show setup steps - 1 left");
    expect(html).not.toContain("Show setup steps - 2 left");
  });
});

describe("the panel speaks the account's language", () => {
  it("labels the Spanish badge in Spanish", () => {
    state.pathname = "/dashboard";
    const html = renderToStaticMarkup(
      createElement(SetupTracker, { steps: localizeLaunchSteps(steps, "es"), t: getMessages("es").app.common }),
    );
    expect(html).toContain("Mostrar los pasos de configuración (pendientes: 1)");
    expect(html).not.toContain("Show setup steps");
  });
});

// Tester, 2026-12-15: the 125px "3 Set up ^" pill covered the reminder's text, "Stop suggestions" and an article's Publishing panel.
describe("the badge is a small round icon", () => {
  it("shows the count on the Set up rocket, the label only on hover or focus, and marks itself for the reminder to stack above", () => {
    const html = render("/dashboard");
    expect(html).toContain('data-slot="setup-tracker"');
    expect(html).toContain('data-slot="setup-tracker-count"');
    expect(html).toContain("lucide-rocket");
    expect(html).toMatch(/class="[^"]*\bh-10\b[^"]*rounded-full/);
    // "Set up" is there, folded away until hover or keyboard focus.
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*max-w-0[^"]*group-hover:max-w-40[^"]*group-focus-visible:max-w-40[^"]*">Set up<\/span>/);
    expect(html).not.toContain("lucide-chevron-up");
  });
});
