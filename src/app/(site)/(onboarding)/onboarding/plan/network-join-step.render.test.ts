import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { NETWORK_JOIN_COPY } from "@/lib/i18n/network-join";

/** The Network's own plan step: Free always works, Business Pro only while it is on sale (docs/network.md). */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => createElement("a", { href, ...rest }, children) }));
vi.mock("@/lib/club/registration-actions", () => ({ joinNetworkAction: vi.fn() }));

import { NetworkJoinStep } from "./network-join-step";

const none = { card: false, paypal: false };
const show = (methods = { month: none, year: none }, locale: (typeof LOCALES)[number] = "en") =>
  renderToStaticMarkup(
    createElement(NetworkJoinStep, {
      copy: NETWORK_JOIN_COPY[locale].join,
      words: { progressWebsite: "Website", progressPlan: "Plan", back: "Back", paypal: "PayPal" },
      websiteId: "w1",
      businessName: "Blue Bakery",
      freeFeatures: ["A profile"],
      proFeatures: ["No ads"],
      prices: { free: "€0", month: "€9", year: "€79", yearPerMonth: "€6.58", savePercent: 26 },
      methods,
      websiteHref: "/onboarding/website",
      growHref: "/onboarding/plan?plans=1",
    }),
  );
const buttons = (html: string) => [...html.matchAll(/<button[^>]*data-join="(\w+)"[^>]*>/g)].map((match) => [match[1], / disabled=""/.test(match[0])]);

describe("joining the Network", () => {
  it("without a price set up says Available soon, has nothing to buy, and Free works", () => {
    const html = show();
    expect(buttons(html)).toEqual([["free", false]]);
    expect(html).toContain('data-join="soon"');
    expect(html).toContain(NETWORK_JOIN_COPY.en.join.soon);
  });
  it("sells Business Pro with the ways that are set up", () => {
    expect(buttons(show({ month: { card: true, paypal: false }, year: none }))).toEqual([["free", false], ["pro", false]]);
    expect(buttons(show({ month: { card: true, paypal: true }, year: none }))).toEqual([["free", false], ["pro", false], ["paypal", false]]);
    // Only the year has a price: the month, shown first, cannot be bought.
    expect(buttons(show({ month: none, year: { card: true, paypal: false } }))).toEqual([["free", false], ["pro", true]]);
  });
  it("leads to the Grow plans too, and is complete in every language", () => {
    for (const locale of LOCALES) {
      const html = show(undefined, locale);
      expect(html).toContain('href="/onboarding/plan?plans=1"');
      expect(html, locale).not.toMatch(/\{\w+\}|undefined/);
    }
  });
});
