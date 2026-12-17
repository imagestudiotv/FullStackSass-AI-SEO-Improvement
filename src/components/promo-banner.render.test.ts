import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { localePath } from "@/lib/i18n/config";
import { BANNER_WORDS, EMPTY_BANNER, liveBanner } from "@/lib/promo-banner/banner";

/**
 * The offer bar (2026-12-16 homepage design): graphite, its button scrolls
 * to the homepage's pricing section there and opens /pricing elsewhere, a ×
 * that is remembered, a countdown only when the administrator set an end.
 */

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => {
    delete rest.prefetch;
    return createElement("a", { href, ...rest }, children);
  },
}));

import { PromoBanner, PromoBannerView, promoHref } from "./promo-banner";

const NOW = new Date("2026-12-08T12:00:00Z");
const english = { label: "YEAR-END GROWTH OFFER", message: "Grow + Visibility · €129/mo", linkText: "" };
const saved = { ...EMPTY_BANNER, enabled: true, copy: { en: english } };

function render(pathname: string, endsAt: Date | null = null) {
  nav.pathname = pathname;
  return renderToStaticMarkup(createElement(PromoBanner, { banner: liveBanner({ ...saved, endsAt }, NOW) }));
}

describe("where the button goes", () => {
  it("to the pricing section on the homepage, in every language, and to the pricing page elsewhere", () => {
    expect(promoHref("en", "/")).toBe("#pricing");
    expect(promoHref("de", "/")).toBe("#pricing");
    expect(promoHref("en", "/blog")).toBe("/pricing");
    expect(promoHref("es", "/blog")).toBe(localePath("es", "/pricing"));
  });

  it("renders those links", () => {
    expect(render("/")).toContain('href="#pricing"');
    // The cached homepage is rendered as "/index" (lib/i18n/config.ts splitLocale).
    expect(render("/index")).toContain('href="#pricing"');
    expect(render("/fr")).toContain('href="#pricing"');
    expect(render("/blog")).toContain('href="/pricing"');
  });
});

describe("the bar", () => {
  it("is drawn in the administrator's words, with a named × and no countdown without an end date", () => {
    const html = render("/");
    expect(html).toContain('data-tone="graphite"');
    expect(html).toContain("YEAR-END GROWTH OFFER");
    expect(html).toContain("<strong>€129/mo</strong>");
    expect(html).toContain("See the offer");
    expect(html).toContain(`aria-label="${BANNER_WORDS.en.region}"`);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain(`aria-label="${BANNER_WORDS.en.close}"`);
    expect(html).not.toContain("<small>");
  });

  it("names the × in the page's language", () => {
    expect(render("/it")).toContain(`aria-label="${BANNER_WORDS.it.close}"`);
  });

  it("keeps the countdown when the administrator set an end", () => {
    const html = render("/", new Date("2026-12-31T23:59:00Z"));
    expect(html).toContain("--</b><small>DAYS</small>");
    expect(html).toContain(BANNER_WORDS.en.ends);
  });

  it("carries the CSS that hides this offer once closed, before React starts", () => {
    const live = liveBanner(saved, NOW)!;
    const html = render("/");
    expect(html).toContain(`<style>html[data-promo-closed="${live.id}"] [data-promo-bar]{display:none}</style>`);
    expect(html).toContain('data-promo-bar=""');
  });

  it("is a plain bar with no × in the admin preview", () => {
    const html = renderToStaticMarkup(
      createElement(PromoBannerView, { tone: "orange", endsAt: null, words: english, own: BANNER_WORDS.en, href: null }),
    );
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<style>");
  });

  it("is not drawn at all without a live banner", () => {
    nav.pathname = "/";
    expect(renderToStaticMarkup(createElement(PromoBanner, { banner: null }))).toBe("");
  });
});
