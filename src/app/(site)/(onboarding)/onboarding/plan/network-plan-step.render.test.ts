import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * The Network funnel's plan step (client's design, 2026-12-08,
 * repget-funnel-business-pro-preview.html): Free first, then Grow and Scale
 * with today's prices and lists, the Business profile box on the paid cards,
 * "Your order", and the email code where Free or the trial needs one.
 * Static markup; the actions are stubs.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/paypal/actions", () => ({ createPayPalCheckout: vi.fn() }));
vi.mock("@/lib/stripe/actions", () => ({ createCheckoutSession: vi.fn() }));
vi.mock("@/lib/plans/free-plan-actions", () => ({ startFreePlanAction: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { emailOtp: { sendVerificationOtp: vi.fn() } } }));
vi.mock("@/lib/auth/confirm-email-actions", () => ({ confirmEmail: vi.fn() }));

import { LOCALES } from "@/lib/i18n/config";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";
import { PAYPAL_PENDING_COPY } from "@/lib/i18n/paypal-pending";

import { NetworkPlanStep } from "./network-plan-step";

const plan = (tier: string, name: string, priceCents: number, interval = "month") => ({
  id: `plan_${tier}_${interval}`,
  tier,
  name,
  priceCents,
  currency: "eur",
  interval,
  articleLimit: 30,
  keywordLimit: 300,
  siteLimit: 1,
  monthlyCredits: 50,
});
const GROW = plan("grow", "Grow", 14900);
const GROW_YEAR = plan("grow", "Grow", 149000, "year");
const SCALE = plan("scale", "Scale", 34900);
const SCALE_YEAR = plan("scale", "Scale", 349000, "year");
const copy = networkFunnelCopy("en").plans;

const render = (props: Partial<ComponentProps<typeof NetworkPlanStep>> = {}) =>
  renderToStaticMarkup(
    createElement(NetworkPlanStep, {
      copy,
      websiteId: "site_1",
      domain: "imagestudio.com",
      businessName: "Image Studio",
      logoUrl: null,
      prepared: false,
      paid: [
        { tier: "grow", monthly: GROW, annual: GROW_YEAR, features: ["**30 SEO articles** a month", "AI Growth Copilot"] },
        { tier: "scale", monthly: SCALE, annual: SCALE_YEAR, features: ["**60 SEO articles** a month"] },
      ],
      freeFeatures: ["**4 AI SEO articles** per month", "Public business profile in Explore"],
      freeFull: false,
      freeStarted: false,
      repgetOn: false,
      trialEligible: true,
      trialDays: 3,
      paypalAvailable: true,
      paypalPlanIds: [GROW.id],
      paypalTrialPlanIds: [GROW.id],
      emailVerified: true,
      email: "owner@mail.test",
      businessMessages: 30,
      reviewHref: "/onboarding/profile?site=site_1",
      websiteHref: "/onboarding/website?source=network&change=site_1",
      paypalPendingCopy: PAYPAL_PENDING_COPY.en,
      ...props,
    }),
  );

describe("the Network funnel's plans", () => {
  it("lists Free first, then Grow and Scale, Free chosen", () => {
    const html = render();
    const free = html.indexOf('data-plan="free"');
    const grow = html.indexOf('data-plan="grow"');
    const scale = html.indexOf('data-plan="scale"');
    expect(free).toBeGreaterThan(-1);
    expect(free).toBeLessThan(grow);
    expect(grow).toBeLessThan(scale);
    expect(html).toMatch(/role="radio" aria-checked="true" tabindex="0" data-plan="free"/);
    expect(html).not.toContain("Launch");
    expect(html).not.toContain("Visibility</");
  });

  it("shows today's prices and the real yearly saving, never the mockup's numbers", () => {
    const html = render();
    expect(html).toContain("€149");
    expect(html).toContain("€349");
    // 12 x 149 = 1788 against 1490: 17%; 12 x 349 = 4188 against 3490: 17%.
    expect(html).toContain("Save 17%");
    // The yearly price per month, as /pricing quotes it (1490 / 12).
    expect(html).toContain("Or €124.17/month billed yearly");
    expect(html).not.toContain("€89");
  });

  it("puts the Business Pro profile, with its real perks, on the paid cards only", () => {
    const html = render();
    expect(html.match(/Business Pro profile included/g)).toHaveLength(2);
    expect(html).toContain("30 daily messages · Advanced analytics · Ad-free Network");
    expect(html).not.toContain("Network Pro");
    expect(html).not.toContain("Network Business");
  });

  it("drops the pricing copy's bold marks", () => {
    const html = render();
    expect(html).toContain("30 SEO articles a month");
    expect(html).not.toContain("**");
  });

  it("orders Free with no card and goes on to the review", () => {
    const html = render();
    expect(html).toContain("Free Network access · No credit card");
    expect(html).toContain("Continue for free");
    expect(html).toContain("Review your prefilled business profile");
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('href="/onboarding/website?source=network&amp;change=site_1"');
  });

  it("asks for the email code before Free when the address is not confirmed", () => {
    const html = render({ emailVerified: false });
    expect(html).toContain(copy.confirmEmail);
    expect(html).toContain(copy.sendCode);
  });

  it("asks nothing when RepGet already started Free for the website", () => {
    expect(render({ emailVerified: false, freeStarted: true })).not.toContain(copy.confirmEmail);
  });

  it("opens on Grow when Free is full", () => {
    const html = render({ freeFull: true });
    expect(html).toMatch(/role="radio" aria-checked="true" tabindex="0" data-plan="grow"/);
    expect(html).toContain("Go to billing");
    expect(html).toContain("3-day free trial for new accounts");
    expect(html).toContain("Then €149 / month after the trial.");
    expect(html).toContain(copy.paypal);
  });
});

/* Owner, 2026-12-09: the paid Network product is "Business Pro", in every language. */
describe("the paid profile's name", () => {
  it.each(LOCALES)("is Business Pro in %s, never Network Business or Network Pro", (locale) => {
    const text = JSON.stringify(networkFunnelCopy(locale));
    expect(text).toContain("Business Pro");
    expect(text).not.toMatch(/Network[ -]Business|Network Pro/);
  });
});
