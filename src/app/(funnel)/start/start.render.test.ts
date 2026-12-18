import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** The start funnel's screens in every language: what each one says, offers and links to. */

const nav = vi.hoisted(() => ({ pathname: "/start" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams("gclid=abc123"),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("@/app/(marketing)/growth-plan/actions", () => ({ suggestSite: vi.fn() }));
vi.mock("@/lib/success-stories/image-studio-read", () => ({ readImageStudioReport: vi.fn() }));
vi.mock("@/lib/plans/free-plan-server", () => ({ getFreePlanCounter: vi.fn() }));
vi.mock("@/lib/plans/free-flow-server", () => ({ freeFlowEnabled: vi.fn() }));
vi.mock("@/lib/billing", () => ({ listPlans: vi.fn() }));

import type { PlanRow } from "@/lib/billing-shared";
import { START_FUNNEL_COPY } from "@/lib/i18n/dec18-website";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { DEFAULT_REPORT } from "@/lib/marketing/case-study-image-studio";
import { freePlanCopy } from "@/lib/i18n/free-plan";
import { freePlanCounter } from "@/lib/plans/free-plan";
import { START_GOALS, START_REACH, START_STEPS, START_WRITERS, stepsFor, type StartAnswers, type StartStep } from "@/lib/start-funnel/state";

import { catalogRows } from "../../../../scripts/plan-catalog.mjs";

import { StartFlow, StartView } from "./start-flow";
import { startContent, startMetadata, StartPage } from "./start-page";

/** The catalogue's rows (scripts/plan-catalog.mjs), as listPlans returns them on sale. */
const PLANS = catalogRows().map(
  (row, index) =>
    ({ id: `${row.tier}_${row.interval}`, currency: "eur", sortOrder: index, isActive: true, ...row }) as unknown as PlanRow,
);

const ALL: StartAnswers = { hasWebsite: "yes", goal: "google", writer: "me", reach: "local", domain: "https://www.example.com/shop" };

function draw(locale: Locale, step: StartStep, answers: StartAnswers = ALL, options: { full?: boolean; ready?: boolean } = {}): string {
  const content = startContent(locale, DEFAULT_REPORT, { plans: PLANS, offer: true, freeCounter: options.full ? freePlanCounter(10, 10) : null, freeFlow: true });
  return renderToStaticMarkup(
    createElement(StartView, { ...content, step, ready: options.ready ?? true, answers, search: "gclid=abc123", onAnswer: () => {}, onBack: () => {}, onWebsite: () => {} }),
  ).replaceAll("&#x27;", "'");
}

describe.each(LOCALES)("the start funnel (%s)", (locale) => {
  const t = START_FUNNEL_COPY[locale];

  it("has one heading on every screen, a progress bar, and a way back from the second on", () => {
    for (const [index, step] of START_STEPS.entries()) {
      const html = draw(locale, step);
      expect(html.match(/<h1/g), step).toHaveLength(1);
      expect(html).toContain(`aria-valuenow="${index + 1}" aria-valuetext="${t.progress.replace("{step}", String(index + 1)).replace("{total}", "7")}"`);
      expect(html.includes(`aria-label="${t.back}"`)).toBe(index > 0);
      // Nothing left unfilled.
      expect(html).not.toMatch(/\{\w+\}|undefined|\*\*/);
    }
  });

  it("offers every answer as a button and marks the one given", () => {
    expect(draw(locale, "site").match(/aria-pressed="/g)).toHaveLength(2);
    expect(draw(locale, "goal").match(/aria-pressed="/g)).toHaveLength(START_GOALS.length);
    expect(draw(locale, "writer").match(/aria-pressed="/g)).toHaveLength(START_WRITERS.length);
    expect(draw(locale, "reach").match(/aria-pressed="/g)).toHaveLength(START_REACH.length);
    expect(draw(locale, "goal").match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(draw(locale, "goal", { hasWebsite: "yes" })).not.toContain('aria-pressed="true"');
  });

  it("shows the published figures, whose business it is, and the case study", () => {
    const html = draw(locale, "result");
    expect(html).toContain(">665<");
    expect(html).toMatch(/56.?800/);
    expect(html).toMatch(/18.?059/);
    expect(html).toMatch(/\+134/);
    expect(html).toMatch(/\+216/);
    expect(html).toContain(locale === "en" ? 'href="/success-stories/image-studio"' : `href="/${locale}/success-stories/image-studio"`);
    expect(html).toContain("RepGet");
  });

  it("sums up the answers, then signs up on Free with the address, the campaign tags kept", () => {
    const html = draw(locale, "plan");
    expect(html).toContain(t.plan.goal.google);
    expect(html).toContain(t.plan.writer.me);
    expect(html).toContain(t.plan.reach.local);
    // The address as people say it.
    expect(html).toContain(t.plan.title.replace("{domain}", "example.com"));
    expect(html).toContain(freePlanCopy(locale).card.cta);
    expect(html).toContain("href=\"/sign-up?gclid=abc123&amp;next=%2Fonboarding%2Fwebsite");
    expect(html).toContain("plan%3Dfree");
    expect(html).toContain("domain%3Dhttps%253A%252F%252Fwww.example.com%252Fshop");
  });

  it("when every Free place is taken, the Free card offers Grow's free trial instead", () => {
    const html = draw(locale, "plan", ALL, { full: true });
    expect(html).not.toContain("plan%3Dfree");
    expect(html).toContain(freePlanCopy(locale).card.fullCta.replace("{days}", "3"));
    expect(html).toContain(freePlanCopy(locale).card.fullNote.replace("{days}", "3"));
  });

  it("without a website: the website creation page, and the way back to an address", () => {
    const answers: StartAnswers = { hasWebsite: "no", goal: "ai", reach: "world" };
    const html = draw(locale, "website", answers);
    expect(html).toContain(t.noWebsite.title);
    expect(html).toContain(t.noWebsite.have);
    expect(html).toContain(`${locale === "en" ? "" : `/${locale}`}/website-creation?gclid=abc123#website-type`);
    expect(html).not.toContain('role="combobox"');
    expect(html).toContain(`aria-valuemax="${stepsFor(answers).length}"`);
  });

  it("is never indexed", () => {
    expect(startMetadata(locale).robots).toEqual({ index: false, follow: false });
  });
});

describe("the address field and the first pass", () => {
  it("is named by its question and keeps the address typed before", () => {
    const html = draw("en", "website");
    expect(html).toContain('aria-labelledby="start-website"');
    expect(html).toContain('id="start-website"');
    expect(html).toContain('value="https://www.example.com/shop"');
  });

  it("the server draws the first question, and no guess on a later screen", () => {
    const content = startContent("en", DEFAULT_REPORT, { plans: PLANS, offer: true, freeCounter: null, freeFlow: true });
    nav.pathname = "/start";
    expect(renderToStaticMarkup(createElement(StartFlow, content))).toContain(START_FUNNEL_COPY.en.site.title);
    nav.pathname = "/start/plan";
    expect(renderToStaticMarkup(createElement(StartFlow, content))).not.toContain("<h1");
  });

  it("an address that names no screen goes to the first one, with its campaign tags", async () => {
    await expect(StartPage({ locale: "fr", segments: ["nothing"], searchParams: { gclid: "abc123", x: "1" } })).rejects.toThrow("redirect /fr/start?gclid=abc123");
  });

  it("uses no counter, countdown or waiting", () => {
    for (const locale of LOCALES) {
      const words = JSON.stringify(START_FUNNEL_COPY[locale]);
      expect(words).not.toMatch(/\d{2,}|spots|hurry|last chance/i);
    }
  });
});
