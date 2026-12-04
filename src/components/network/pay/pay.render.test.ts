import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

/**
 * The paid side's buttons and labels as rendered: no buy button at all -
 * "Coming soon" - while a product has no price configured; card and PayPal
 * buttons only for the ways that are; the Sponsored / Featured chips.
 */

vi.mock("@/lib/club/pay-actions", () => ({ startClubCheckoutAction: vi.fn(), buyWithCreditsAction: vi.fn() }));
vi.mock("@/components/ads/article-ads", () => ({ networkFeedAd: vi.fn() }));

import { BuyButtons } from "./buy-buttons";
import { SponsoredChip } from "./sponsored";

const copy = NETWORK_PAY_COPY.en.common;
const render = (methods: { card: boolean; paypal: boolean; credits: boolean }) =>
  renderToStaticMarkup(createElement(BuyButtons, { product: "pro_month", profileId: "00000000-0000-4000-8000-000000000000", methods, copy, cardLabel: "Upgrade to Pro" }));

describe("buy buttons", () => {
  it("are hidden, with 'Coming soon', when the product has no price configured", () => {
    const html = render({ card: false, paypal: false, credits: false });
    expect(html).toContain("Coming soon");
    expect(html).not.toContain('data-pay="card"');
    expect(html).not.toContain('data-pay="paypal"');
    expect(html).not.toContain("Upgrade to Pro");
  });

  it("offer exactly the configured ways to pay", () => {
    const card = render({ card: true, paypal: false, credits: false });
    expect(card).toContain('data-pay="card"');
    expect(card).toContain("Upgrade to Pro");
    expect(card).not.toContain('data-pay="paypal"');
    expect(card).not.toContain("Coming soon");
    const both = render({ card: true, paypal: true, credits: false });
    expect(both).toContain('data-pay="paypal"');
  });

  it("label sponsored and featured places, in the page's language", () => {
    expect(renderToStaticMarkup(createElement(SponsoredChip, { label: "sponsored", locale: "en" }))).toContain("Sponsored");
    expect(renderToStaticMarkup(createElement(SponsoredChip, { label: "featured", locale: "it" }))).toContain("In evidenza");
    expect(renderToStaticMarkup(createElement(SponsoredChip, { label: null, locale: "en" }))).toBe("");
  });
});
