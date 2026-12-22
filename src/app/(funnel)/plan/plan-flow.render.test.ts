import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * The 30-day plan funnel's screens (design RepGet-Website-Funnel.html, 22 Dec
 * 2026) in every language: the plans and prices are /pricing's (start-plans.ts),
 * "40% off" only while the offer runs, the trial only on trial plans, the
 * buttons are the real sign-up, and the calendar is next month's sample.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/plan", useSearchParams: () => new URLSearchParams(), redirect: vi.fn() }));
vi.mock("next/image", () => ({
  default: ({ src, alt, loading }: { src: string; alt: string; loading?: string }) => createElement("img", { src, alt, loading }),
}));
vi.mock("@/lib/billing", () => ({ listPlans: vi.fn() }));

import type { PlanRow } from "@/lib/billing-shared";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { PLAN_FUNNEL_COPY } from "@/lib/i18n/dec22-plan-funnel";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import { catalogRows } from "../../../../scripts/plan-catalog.mjs";

import { PlanView } from "./plan-flow";
import { PLAN_CASE_STUDY, planContent, planMetadata } from "./plan-page";
import type { PlanAnswers } from "./plan-logic";

const PLANS = catalogRows().map((row) => ({ id: `${row.tier}_${row.interval}`, currency: "eur", isActive: true, ...row }) as unknown as PlanRow);
const ANSWERS: PlanAnswers = { picks: [1, 2, 0, 3], hours: 4, domain: "example.com" };
const NOW = new Date("2026-12-22T10:00:00Z");

function screen(locale: Locale, step: number, { offer = true, answers = ANSWERS }: { offer?: boolean; answers?: PlanAnswers } = {}): string {
  const content = planContent(locale, PLANS, offer, NOW);
  return renderToStaticMarkup(
    createElement(PlanView, { content, step, answers, save: () => {}, go: () => {}, back: () => {}, restart: () => {}, search: "utm_source=meta" }),
  )
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"');
}

describe.each(LOCALES)("the plan funnel (%s)", (locale) => {
  const t = PLAN_FUNNEL_COPY[locale];

  it("opens on next month's sample calendar", () => {
    const html = screen(locale, 0);
    expect(html).toContain(t.hero.title);
    expect(html).toContain(t.hero.cta);
    expect(html).toContain(`aria-label="${t.calendar.label.replace("{month}", "")}`);
    expect(html).toContain(t.calendar.day.split("·")[1].trim());
    expect(html).not.toContain("2026<");
    expect(html).toContain("2027");
  });

  it("asks the four questions with the chosen answer pressed", () => {
    for (let step = 1; step <= 4; step++) {
      const html = screen(locale, step);
      expect(html).toContain(t.questions[step - 1].title);
      for (const option of t.questions[step - 1].options) expect(html).toContain(option);
      expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    }
  });

  it("draws the hours, the pace, the website and the case study", () => {
    expect(screen(locale, 5)).toContain(t.time.title);
    expect(screen(locale, 6)).toContain(t.pace.highlight);
    expect(screen(locale, 7)).toContain(t.website.label);
    const proof = screen(locale, 8);
    expect(proof).toContain(t.proof.title);
    expect(proof).toContain(`+${PLAN_CASE_STUDY.visits.rise}%`);
    expect(proof).toContain(`+${PLAN_CASE_STUDY.impressions.rise}%`);
    expect(proof).toContain('src="/images/case-studies/image-studio-lake-como-boat.webp"');
    expect(proof).toContain(`href="${locale === "en" ? "" : `/${locale}`}/success-stories/image-studio"`);
  });

  it("offers /pricing's plans with real sign-up links", () => {
    const html = screen(locale, 9);
    const words = pricingPageCopy(locale);
    expect(html).toContain("example.com");
    expect(html).toContain(words.card.offerBadge);
    expect(html).toContain(`/sign-up?utm_source=meta&next=`);
    expect(html).toContain("plan%3Dgrow_visibility");
    // The trial on the trial plans only: the bundle is a direct purchase.
    expect(html.split(words.trial.points[0]).length - 1).toBe(3);
    expect(screen(locale, 9, { offer: false })).not.toContain(words.card.offerBadge);
  });

  it("ends on the visitor's printable plan", () => {
    const html = screen(locale, 10);
    expect(html).toContain(t.plan.print);
    expect(html).toContain(t.questions[0].options[1]);
    expect(html.match(/class="week"/g)).toHaveLength(4);
  });

  it("is indexed on its first screen only, with its own address and every language's", () => {
    const first = planMetadata(locale);
    expect(first.robots).toBeUndefined();
    expect(first.alternates?.canonical).toBe(locale === "en" ? "/plan" : `/${locale}/plan`);
    expect(first.alternates?.languages).toMatchObject({ en: "/plan", de: "/de/plan", "x-default": "/plan" });
    const later = planMetadata(locale, ["goal"]);
    expect(later.robots).toEqual({ index: false, follow: true });
    expect(later.alternates?.canonical).toBe(first.alternates?.canonical);
  });
});
