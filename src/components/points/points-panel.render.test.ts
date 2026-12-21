import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { POINTS_COPY } from "@/lib/i18n/network-points";
import { weekRow } from "@/lib/points/rules";
import type { PointsSummary } from "@/lib/points/summary";

/** What the points box says for each state of an account (docs/points.md). */

const store = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock("./points-store", () => ({ usePoints: () => store.state, readPoints: vi.fn(), putPoints: vi.fn() }));
vi.mock("@/lib/points/actions", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/image", () => ({ default: ({ src }: { src: string }) => createElement("img", { src, alt: "" }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => createElement("a", { href, ...rest }, children) }));

import { pointsLinks } from "@/lib/points/links";

import { PointsPanel, trailPercent } from "./points-panel";

function summary(change: Partial<PointsSummary> = {}): PointsSummary {
  return {
    confirmed: true,
    email: "reader@test.example",
    balance: 120,
    week: weekRow({ day: "2026-12-20", position: 3 }, "2026-12-20"),
    tasks: { support: { done: false, count: 2, target: 5 }, contribute: { done: true }, share: { done: false } },
    websites: [{ id: "w1", domain: "bakery.example", block: null, endsAt: null, daysLeft: null }],
    month: { open: { week: true, month: true }, nextOpens: "2027-01-01T00:00:00.000Z" },
    profile: { handle: "bakery", link: "https://repget.test/network/join/bakery", visible: true },
    ...change,
  };
}
function show(change: Partial<PointsSummary> = {}, locale: (typeof LOCALES)[number] = "en") {
  store.state = { status: "ready", earned: 0, summary: summary(change) };
  return renderToStaticMarkup(createElement(PointsPanel, { copy: POINTS_COPY[locale], locale, links: { support: "/network/meet", compose: "/network?compose=text" } }));
}
const uses = (html: string) => [...html.matchAll(/data-use-points="(\w+)"/g)].map((match) => match[1]);

beforeEach(() => {
  store.state = {};
});

describe("the points box", () => {
  it("shows the seven days with today marked and the days done ticked", () => {
    const html = show();
    expect(html.match(/data-state="done"/g)).toHaveLength(2);
    expect(html.match(/aria-current="date"/g)).toHaveLength(1);
    expect(html.match(/data-state="next"/g)).toHaveLength(4);
    expect(html).toContain('data-points-balance="120"');
  });

  it("opens the right place from a task still to do, and only ticks one that is done", () => {
    const html = show();
    expect(html).toContain('href="/network/meet"');
    expect(html).not.toContain('href="/network?compose=text"');
    expect(show({ tasks: { support: { done: true, count: 5, target: 5 }, contribute: { done: false }, share: { done: false } } })).toContain('href="/network?compose=text"');
  });

  it("offers a reward only for enough points", () => {
    expect(uses(show({ balance: 249 }))).toEqual([]);
    expect(uses(show({ balance: 250 }))).toEqual(["week"]);
    expect(uses(show({ balance: 800 }))).toEqual(["week", "month"]);
  });

  it("says before anybody presses that a paid website, a trial or a running period cannot use them", () => {
    for (const block of ["paid", "trial"] as const) {
      const html = show({ balance: 300, websites: [{ id: "w1", domain: "bakery.example", block, endsAt: null, daysLeft: null }] });
      expect(html).toMatch(/data-points-note/);
      expect(html).toContain("bakery.example");
    }
    const running = show({ websites: [{ id: "w1", domain: "bakery.example", block: "running", endsAt: "2026-12-27T10:00:00.000Z", daysLeft: 7 }] });
    expect(running).toContain("27 December");
    const closed = show({ balance: 300, month: { open: { week: false, month: false }, nextOpens: "2027-01-01T00:00:00.000Z" } });
    expect(closed).toContain("1 January");
    expect(show()).not.toContain("data-points-note");
  });

  it("gives the invitation link only to a visible profile, and asks an unconfirmed account to confirm", () => {
    expect(show()).toContain(POINTS_COPY.en.invite.copy);
    expect(show({ profile: null })).not.toContain(POINTS_COPY.en.invite.copy);
    expect(show()).not.toContain("reader@test.example");
    expect(show({ confirmed: false })).toContain("reader@test.example");
  });

  it("is complete in every language, with no placeholder left", () => {
    for (const locale of LOCALES) {
      for (const balance of [0, 1, 21, 250, 800]) {
        const html = show({ balance, confirmed: false }, locale);
        expect(html, locale).not.toMatch(/\{\w+\}|undefined|NaN/);
        expect(html).toContain(POINTS_COPY[locale].proGives);
      }
    }
  });

  it("shows nothing while the switch is off, and a way to try again after an error", () => {
    store.state = { status: "off", summary: null, earned: 0 };
    const panel = () => renderToStaticMarkup(createElement(PointsPanel, { copy: POINTS_COPY.en, locale: "en", links: { support: "/", compose: "/" } }));
    expect(panel()).toBe("");
    store.state = { status: "error", summary: null, earned: 0 };
    expect(panel()).toContain(POINTS_COPY.en.retry);
  });

  it("puts the two flags of the trail where the rewards are", () => {
    expect([0, 125, 250, 525, 800, 5000].map(trailPercent)).toEqual([0, 20, 40, 70, 100, 100]);
  });
});

describe("the tasks' links (Daniel, 21 Dec: upvote or follow opens Meet Businesses)", () => {
  it("lead to Meet Businesses and the post form, in the member's language", () => {
    expect(pointsLinks("en")).toEqual({ support: "/network/meet", compose: "/network?compose=1" });
    expect(pointsLinks("it").support).toBe("/it/network/meet");
  });
});
