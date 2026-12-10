import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { signupShowcaseCopy } from "@/lib/i18n/signup-showcase";

/**
 * Sign-up's right-hand panel (client's design, 2026-11-15), sign-in's poster
 * (2026-12-08) and the Network's version of the panel, chosen by the frame
 * (components/auth/auth-frame.tsx).
 */

const segment = vi.hoisted(() => ({ value: "sign-up" as string | null, search: "" }));

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => segment.value,
  useSearchParams: () => new URLSearchParams(segment.search),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));

import { AuthFrame } from "./auth/auth-frame";
import { SignUpShowcase } from "./signup-showcase";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";

const panel = (locale: (typeof LOCALES)[number]) => renderToStaticMarkup(createElement(SignUpShowcase, { locale }));

describe("which panel the layout shows", () => {
  const p = (text: string) => createElement("p", null, text);
  const shown = () =>
    renderToStaticMarkup(
      // eslint-disable-next-line react/no-children-prop -- AuthFrame's props type requires children; passing it in the props object keeps the test type-checked.
      createElement(AuthFrame, {
        lang: "en",
        consent: null,
        logo: null,
        compactLogo: null,
        brandHome: "RepGet home",
        back: "Back to RepGet",
        signInLabel: "Sign in",
        poster: p("poster"),
        strip: p("strip"),
        signUpPanel: p("sign-up panel"),
        networkPanel: p("network panel"),
        children: p("form"),
      }),
    );

  beforeEach(() => {
    segment.value = "sign-up";
    segment.search = "";
  });

  it("is the gecko and the owl on sign-up", () => {
    expect(shown()).toContain("<p>sign-up panel</p>");
    expect(shown()).not.toContain("poster");
  });

  it("is the compact poster on sign-in, with the strip under the form and the way back", () => {
    segment.value = "sign-in";
    const html = shown();
    expect(html).toContain("<p>poster</p>");
    expect(html).toContain("<p>strip</p>");
    expect(html).toContain("Back to RepGet");
    expect(html.indexOf("<p>form</p>")).toBeLessThan(html.indexOf("<p>strip</p>"));
    expect(html).not.toContain("sign-up panel");
  });

  it.each(["sign-up", "sign-in"])("is the Network's on %s from the Network", (value) => {
    segment.value = value;
    segment.search = "source=network";
    const html = shown();
    expect(html).toContain("<p>network panel</p>");
    expect(html).not.toContain("<p>poster</p>");
    expect(html).not.toContain("sign-up panel");
  });
});

describe("the Network's panel", () => {
  it.each(LOCALES)("in %s says the Network's promises, and shows on a phone", (locale) => {
    const html = renderToStaticMarkup(createElement(SignUpShowcase, { locale, variant: "network" }));
    const t = networkFunnelCopy(locale).showcase;
    for (const text of [t.kicker, t.titleLead, t.titleAccent, t.lead, ...t.nodes, t.footLead, t.footAccent, t.footNote, t.tag]) {
      expect(html).toContain(text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    }
    expect(html).not.toContain(signupShowcaseCopy(locale).titleLead);
    expect(html).toMatch(/class="[^"]*network/);
  });

  it("marks its three signals with the design's icons, inside one art box with the mascots", () => {
    const html = renderToStaticMarkup(createElement(SignUpShowcase, { locale: "en", variant: "network" }));
    expect(html.match(/<b aria-hidden="true"><svg/g)).toHaveLength(3);
    for (const glyph of ["⌕", "✦", "↗"]) expect(html).not.toContain(glyph);
    const scene = html.slice(html.indexOf('role="img"'));
    for (const part of ["gecko-photo.webp", "owl.webp", "Get discovered", "New connections"]) expect(scene).toContain(part);
  });
});

describe("the sign-up panel", () => {
  it.each(LOCALES)("in %s says everything in that language", (locale) => {
    const html = panel(locale);
    const t = signupShowcaseCopy(locale);
    for (const text of [t.kicker, t.titleLead, t.titleAccent, t.lead, ...t.nodes, t.footLead, t.footAccent, t.footNote, t.tag]) {
      expect(html).toContain(text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
    }
    if (locale !== "en") expect(html).not.toContain(signupShowcaseCopy("en").titleLead);
  });

  it("shows the design's gecko and owl, as one named illustration", () => {
    const html = panel("en");
    expect(html).toContain('role="img" aria-label="RepGet&#x27;s gecko and owl mascots, surrounded by search, AI and social signals"');
    for (const picture of ["gecko-photo.webp", "gecko-hand.webp", "owl.webp"]) expect(html).toContain(`/images/signup/${picture}`);
  });

  it("keeps its own marks (the Network's icons are the Network's only)", () => {
    expect(panel("en")).toContain("⌕");
    expect(panel("en")).not.toContain('<b aria-hidden="true"><svg');
  });

  it("carries no control that could take focus from the form", () => {
    expect(panel("en")).not.toMatch(/<(a|button|input)/);
  });
});
