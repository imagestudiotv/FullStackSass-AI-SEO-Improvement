import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/partner", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("@/lib/partners/presentation/actions", () => ({
  submitPartnerApplicationAction: vi.fn(),
  startPayoutSetupAction: vi.fn(),
  openPayoutDashboardAction: vi.fn(),
  refreshPayoutStatusAction: vi.fn(),
}));
vi.mock("@/lib/auth/confirm-email-actions", () => ({ confirmEmail: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient: { emailOtp: { sendVerificationOtp: vi.fn() } } }));

import PartnerError from "@/app/(site)/(partner)/partner/error";
import { calculatorPlans, PartnersContent } from "@/app/(marketing)/partners-content";
import { LOCALES, localePath } from "@/lib/i18n/config";
import { APPLICATION_LIMITS } from "@/lib/partners/domain/entities/application";
import { DEFAULT_PROGRAM_POLICY } from "@/lib/partners/domain/policies/program";
import { fill, partnerCopy } from "@/lib/partners/presentation/copy";

import { balanceView, commissionRowView, metricsView, payoutRowView, referralRowView, totalsView } from "@/lib/partners/presentation/views";

import { ApplicationForm } from "./application-form";
import { CommissionList, EarningsPanel, MetricsPanel, PayoutList, ReferralList, ResourcesView } from "./dashboard-views";
import { PartnerNavigation } from "./partner-navigation";
import { PayoutSetup } from "./payout-setup";
import { TierProgress } from "./tier-progress";

/**
 * The partner program's screens, rendered in every language: no placeholder
 * left unfilled, every figure from the program policy, the closed state
 * without an application form, and payout setup offering only what each
 * state allows.
 */

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the public /partners page", () => {
  it.each(LOCALES)("%s: renders every rule with the policy's figures and no unfilled placeholder", (locale) => {
    const html = renderToStaticMarkup(
      createElement(PartnersContent, {
        copy: partnerCopy(locale).page,
        policy: DEFAULT_PROGRAM_POLICY,
        open: true,
        locale,
        href: (path: string) => localePath(locale, path),
      }),
    );
    const words = text(html);
    expect(words).not.toMatch(/\{\w+\}/);
    expect(words).toContain("25%");
    expect(words).toContain("30%");
    expect(words).toContain("35%");
    expect(words).toMatch(/12/);
    expect(words).toMatch(/25[.,]00/);
    expect(html).toContain('href="/partner/apply"');
    expect(html).toContain(`href="${localePath(locale, "/affiliate")}"`);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it.each(LOCALES)("%s: the full funnel - estimate, who it is for, questions with their schema, a closing call", (locale) => {
    const copy = partnerCopy(locale).page;
    const html = renderToStaticMarkup(
      createElement(PartnersContent, {
        copy,
        policy: DEFAULT_PROGRAM_POLICY,
        open: true,
        locale,
        href: (path: string) => localePath(locale, path),
        plans: [{ id: "grow", name: "Grow", priceCents: 9900, currency: "eur" }],
        intlLocale: "en-IE",
      }),
    );
    const words = text(html).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    expect(words).not.toMatch(/\{\w+\}/);
    // The estimate opens at 10 paying customers on Grow: Growth Partner, 30% of EUR 99 = EUR 29.70 each.
    expect(words).toContain(copy.calculator.headSub);
    // Every dot is a simulation, and says so.
    expect(words).toContain(copy.calculator.kind);
    expect(words).toContain("€297");
    expect(words).toContain("€3,564");
    expect(words).toContain("Growth Partner");
    for (const group of copy.audience) expect(words).toContain(group.title);
    for (const item of copy.faq) expect(words).toContain(item.question);
    // The higher levels, in the earnings answer.
    expect(words).toMatch(/30%[^.]*10[^.]*35%[^.]*25/);
    expect(words).toContain(copy.ctaTitle);
    // Apply in the hero, under the figures and again at the end.
    expect(html.match(/href="\/partner\/apply"/g)).toHaveLength(3);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]) as { "@type": string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity.map((entry) => entry.name)).toEqual(copy.faq.map((item) => item.question));
    for (const entry of schema.mainEntity) expect(entry.acceptedAnswer.text).not.toMatch(/\{\w+\}/);
    // Nothing invented: no partner counts or testimonials.
    expect(words).not.toMatch(/\d+\+\s*(partners|affiliates)/i);
  });

  it("estimates on what a new customer pays: the launch price while it is on, the regular price otherwise", () => {
    const plans = [
      { id: "grow", name: "Grow", tier: "grow", interval: "month", priceCents: 14900, currency: "eur" },
      { id: "bundle", name: "Bundle", tier: "grow_visibility", interval: "month", priceCents: 9900, currency: "eur" },
      { id: "grow-year", name: "Grow", tier: "grow", interval: "year", priceCents: 149000, currency: "eur" },
    ];
    expect(calculatorPlans(plans, true).map((plan) => plan.priceCents)).toEqual([8900, 9900]);
    expect(calculatorPlans(plans, false).map((plan) => plan.priceCents)).toEqual([14900, 9900]);
  });

  it("shows no estimate without a plan to estimate on", () => {
    const copy = partnerCopy("en").page;
    const html = renderToStaticMarkup(createElement(PartnersContent, { copy, policy: DEFAULT_PROGRAM_POLICY, open: true, locale: "en", href: (p: string) => p, plans: [] }));
    expect(text(html)).not.toContain(copy.calculator.headSub);
    expect(text(html)).toContain(copy.faqTitle.replace("\n", " "));
  });

  it("offers no application while the program is closed", () => {
    const copy = partnerCopy("en").page;
    const html = renderToStaticMarkup(createElement(PartnersContent, { copy, policy: DEFAULT_PROGRAM_POLICY, open: false, locale: "en", href: (p: string) => p }));
    expect(html).not.toContain('href="/partner/apply"');
    expect(text(html)).toContain(copy.closed);
  });

  it("with cash payouts on, shows Daniel's PayPal payout wording as written; PayPal-paid subscriptions earn commission either way", () => {
    const words = text(
      renderToStaticMarkup(
        createElement(PartnersContent, { copy: partnerCopy("en").page, policy: DEFAULT_PROGRAM_POLICY, open: true, locale: "en", href: (p: string) => p, payout: { form: "cash", running: true, paypal: true, countries: ["IT"] } }),
      ),
    );
    expect(words).toContain("Payouts are sent to your bank account through Stripe Connect, or via PayPal where that option is available.");
    expect(words).toContain("Payments by card and by PayPal both count; partner coupon codes can only be used when paying by card.");
    expect(words).not.toMatch(/do not earn commission|paid in RepGet credits/);
    expect(words).toContain("25–35% commission");
  });

  it.each(LOCALES)("%s: while partners are paid in credits, the payout answer and its schema say credits and promise no cash", (locale) => {
    const copy = partnerCopy(locale).page;
    const html = renderToStaticMarkup(
      createElement(PartnersContent, {
        copy,
        policy: DEFAULT_PROGRAM_POLICY,
        open: true,
        locale,
        href: (p: string) => localePath(locale, p),
        plans: [{ id: "grow", name: "Grow", priceCents: 14_900, currency: "eur" }],
        intlLocale: "en-IE",
        payout: { form: "credits", pack: { priceCents: 7900, credits: 100, currency: "eur" }, countries: ["IT"] },
      }),
    );
    const words = text(html);
    const payoutItem = copy.faq.find((item) => item.payout)!;
    // Daniel's cash wording stays in the copy for when cash is switched on; in credits mode the cash methods appear only as the second phase.
    expect(words).not.toContain(fill(payoutItem.answer, { maturity: 30, amount: "€25.00" }).slice(0, 40));
    expect(words).toContain("100");
    expect(words).toContain("€79");
    expect(words).toContain(copy.credits.disclaimer);
    expect(words).not.toMatch(/\{\w+\}/);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]) as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    const answer = schema.mainEntity.find((entry) => entry.name === payoutItem.question)!.acceptedAnswer.text;
    expect(answer).toContain("€79");
    // Daniel: keep the cash methods in view, as the second phase, never as available now.
    expect(answer).toMatch(/Stripe Connect.*PayPal/);
    expect(answer).not.toContain("Payouts are sent to your bank account");
  });

  it("follows the policy, not the copy, when rates change", () => {
    const policy = { ...DEFAULT_PROGRAM_POLICY, tiers: DEFAULT_PROGRAM_POLICY.tiers.map((tier) => ({ ...tier, rateBasisPoints: tier.rateBasisPoints + 500 })) };
    const words = text(renderToStaticMarkup(createElement(PartnersContent, { copy: partnerCopy("en").page, policy, open: true, locale: "en", href: (p: string) => p })));
    expect(words).toContain("40%");
    expect(words).not.toContain("25%");
  });
});

describe("portal components", () => {
  it.each(LOCALES)("%s: the application form labels every field", (locale) => {
    const copy = partnerCopy(locale).portal.apply;
    const html = renderToStaticMarkup(createElement(ApplicationForm, { copy, countries: [{ code: "IT", name: "Italia" }], limits: APPLICATION_LIMITS }));
    for (const id of ["website", "audience", "promotion", "country"]) {
      expect(html).toContain(`for="${id}"`);
      expect(html).toContain(`aria-describedby="${id}-hint"`);
    }
    expect(html).toContain('name="terms"');
    // Daniel's centred form: the review chip, counters at the server's limits, the PayPal payout hint, the terms link.
    expect(html).toContain(copy.chip);
    expect(html.match(/maxLength="1200"|maxlength="1200"/gi)).toHaveLength(2);
    expect(html.match(/minLength="15"|minlength="15"/gi)).toHaveLength(2);
    expect(html).toContain("0 / 1200");
    expect(text(html)).toContain(copy.countryHint);
    expect(html).toContain('href="/partners"');
    expect(text(html)).not.toMatch(/\{\w+\}|no data is submitted|preview/i);
  });

  it("puts Daniel's PayPal wording under the payout country", () => {
    expect(partnerCopy("en").portal.apply.countryHint).toBe("Payout availability varies by country. Bank payouts and PayPal are available to eligible partners.");
  });

  it("offers only what each payout setup state allows", () => {
    const copy = partnerCopy("en").portal.setup;
    const render = (state: Parameters<typeof PayoutSetup>[0]["state"], canAct = true) =>
      text(renderToStaticMarkup(createElement(PayoutSetup, { state, copy, canAct, countryLine: null, requirements: [] })));
    expect(render("not_started")).toContain(copy.start);
    expect(render("setup_required")).toContain(copy.continue);
    expect(render("ready")).toContain(copy.dashboard);
    expect(render("ready")).not.toContain(copy.start);
    expect(render("unavailable")).not.toContain(copy.start);
    expect(render("not_started", false)).not.toContain(copy.start);
  });

  it("marks the current section and shows tier progress as a progress bar", () => {
    const nav = renderToStaticMarkup(createElement(PartnerNavigation, { label: "Partner portal", items: [{ href: "/partner", label: "Overview" }, { href: "/partner/settings", label: "Settings" }] }));
    expect(nav).toMatch(/aria-current="page"[^>]*>Overview|href="\/partner"[^>]*aria-current="page"/);
    const tier = renderToStaticMarkup(
      createElement(TierProgress, {
        title: "Your partner level",
        tierName: "Growth Partner",
        rateLine: "30% recurring commission",
        progressLabel: "17 / 25 paying customers",
        remainingLabel: "8 more customers to reach Premier Partner.",
        current: 17,
        target: 25,
        next: { label: "Next level", name: "Premier Partner", rate: "35% commission" },
      }),
    );
    expect(tier).toContain('role="progressbar"');
    expect(tier).toContain('aria-valuenow="17"');
    // The client's wording, in its order.
    const words = text(tier);
    const order = ["Your partner level", "Growth Partner", "30% recurring commission", "17 / 25 paying customers", "8 more customers to reach Premier Partner.", "Premier Partner", "35% commission"];
    expect(order.map((piece) => words.indexOf(piece))).toEqual([...order.map((piece) => words.indexOf(piece))].sort((a, b) => a - b));
    for (const piece of order) expect(words).toContain(piece);
    const top = renderToStaticMarkup(
      createElement(TierProgress, { title: "Your partner level", tierName: "Premier Partner", rateLine: "35% recurring commission", progressLabel: "30 / 30 paying customers", remainingLabel: "You are on the top level.", current: 30, target: null, next: null }),
    );
    expect(text(top)).not.toContain("Next level");
  });
});

describe("the partner dashboard and histories", () => {
  const figures = {
    currency: "eur",
    earned: BigInt(4950),
    unpaid: BigInt(4950),
    pending: BigInt(2475),
    available: BigInt(2475),
    inPayout: BigInt(0),
    transferred: BigInt(0),
    bankPaid: BigInt(0),
    offset: BigInt(0),
    liability: BigInt(4950),
    threshold: BigInt(2500),
    belowThreshold: true,
    updatedAt: new Date("2026-10-19T00:00:00Z"),
  };

  it.each(LOCALES)("%s: earnings, metrics and every history render filled in, as tables and as phone cards", (locale) => {
    const copy = partnerCopy(locale).portal;
    const earnings = renderToStaticMarkup(
      createElement(EarningsPanel, { copy, balances: [balanceView(figures, copy, locale, 30)], totals: totalsView({ referrals: 24, payingCustomers: 8 }, copy, locale), nextPayout: "1 Nov 2026" }),
    );
    const metrics = renderToStaticMarkup(
      createElement(MetricsPanel, {
        copy,
        metrics: metricsView({ clicks: 4, signups: 2, customers: 2, payingCustomers: 1, days: 30, since: new Date("2026-09-19T00:00:00Z"), until: new Date("2026-10-19T00:00:00Z") }, copy, locale),
        ranges: [30, 90, 365].map((days) => ({ days, href: `/partner?range=${days}`, current: days === 90, label: String(days) })),
      }),
    );
    const commissions = renderToStaticMarkup(
      createElement(CommissionList, {
        copy,
        rows: [
          commissionRowView(
            {
              id: "c1",
              paidAt: new Date("2026-09-01T00:00:00Z"),
              customer: "ex\u2022\u2022\u2022.com",
              plan: { name: "Grow", interval: "month", priceCents: 9900, currency: "eur" },
              currency: "eur",
              base: BigInt(9900),
              rateBasisPoints: 2500,
              amount: BigInt(2475),
              reversed: BigInt(0),
              status: "available",
              maturesAt: new Date("2026-10-01T00:00:00Z"),
            },
            copy,
            locale,
          ),
          commissionRowView({ id: "c2", paidAt: new Date("2026-09-02T00:00:00Z"), customer: "Customer 3FA2C1", plan: null, currency: "eur", base: BigInt(9900), rateBasisPoints: 2500, amount: BigInt(2475), reversed: BigInt(0), status: "review", maturesAt: new Date("2026-10-02T00:00:00Z") }, copy, locale),
        ],
      }),
    );
    const payouts = renderToStaticMarkup(
      createElement(PayoutList, {
        copy,
        rows: [payoutRowView({ id: "s1", createdAt: new Date("2026-10-01T00:00:00Z"), currency: "eur", amount: BigInt(4950), offset: BigInt(0), transfer: "confirmed", bank: "pending", bankPaidAt: null, bankArrivalDate: null }, copy, locale)],
      }),
    );
    const referrals = renderToStaticMarkup(createElement(ReferralList, { copy, rows: [referralRowView({ id: "a1", customer: "Customer 3FA2C1", source: "coupon", status: "active", since: new Date("2026-09-01T00:00:00Z") }, copy, locale)] }));

    for (const html of [earnings, metrics, commissions, payouts, referrals]) expect(text(html)).not.toMatch(/\{\w+\}/);
    // The client's five figures, in its order.
    const cards = [copy.overview.cards.earned, copy.overview.cards.pending, copy.overview.cards.paid, copy.overview.cards.referrals, copy.overview.cards.payingCustomers];
    const shown = text(earnings);
    for (const label of cards) expect(shown).toContain(label);
    expect(cards.map((label) => shown.indexOf(label))).toEqual([...cards.map((label) => shown.indexOf(label))].sort((a, b) => a - b));
    expect(shown).toContain(copy.overview.definitions.paid);
    expect(metrics).toMatch(/aria-current="true"[^>]*>90|href="\/partner\?range=90"[^>]*aria-current="true"/);
    // A table for wide screens and stacked cards for phones, both labelled.
    for (const html of [commissions, payouts, referrals]) {
      expect(html).toContain("<table");
      expect(html).toContain('class="space-y-3 md:hidden"');
    }
    expect(text(commissions)).toContain(copy.commissions.statuses.review);
    // Customer, plan, commission, status - with "Approved" where the client has it.
    expect(text(commissions)).toContain(copy.commissions.statuses.available);
    expect(text(commissions)).toContain(copy.commissions.plan);
    expect(text(commissions)).toMatch(/Grow · .*99/);
    expect(text(payouts)).toContain(copy.payouts.transferStates.confirmed);
    expect(text(payouts)).toContain(copy.payouts.bankStates.pending);
    expect(text(referrals)).toContain("Customer 3FA2C1");
  });

  it("says so when there is nothing yet", () => {
    const copy = partnerCopy("en").portal;
    expect(text(renderToStaticMarkup(createElement(EarningsPanel, { copy, balances: [], nextPayout: "" })))).toContain(copy.overview.noEarnings);
    expect(text(renderToStaticMarkup(createElement(CommissionList, { copy, rows: [] })))).toContain(copy.commissions.empty);
    expect(text(renderToStaticMarkup(createElement(PayoutList, { copy, rows: [] })))).toContain(copy.payouts.empty);
    expect(text(renderToStaticMarkup(createElement(ReferralList, { copy, rows: [] })))).toContain(copy.referrals.empty);
  });

  it.each(LOCALES)("%s: resources offer downloads, banners and texts with the partner's own link", (locale) => {
    const copy = partnerCopy(locale).portal;
    const link = "https://repget.test/?ref=dami";
    const html = renderToStaticMarkup(
      createElement(ResourcesView, {
        copy,
        logos: [{ href: "/images/repget-logo.png", preview: "/images/repget-logo.png", name: copy.resources.files.logo, detail: "PNG", width: 2757, height: 690 }],
        banners: [{ href: `/partners/banners/repget-${locale}-728x90.png`, preview: `/partners/banners/repget-${locale}-728x90.png`, name: "Banner", detail: "PNG", width: 728, height: 90 }],
        templates: copy.resources.templates.map((template) => ({ title: template.title, body: template.body.replace("{link}", link) })),
      }),
    );
    expect(text(html)).not.toMatch(/\{\w+\}/);
    expect(html).toContain('href="/images/repget-logo.png" download=""');
    expect(html).toContain(`href="/partners/banners/repget-${locale}-728x90.png" download=""`);
    expect(html.split(link).length - 1).toBe(copy.resources.templates.length);
    const words = text(html).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    for (const rule of copy.resources.rulesList) expect(words).toContain(rule);
    expect(words).toContain(copy.resources.copyText);
    expect(words).not.toContain(copy.overview.copy);
  });
});

describe("the portal's error state", () => {
  it("never shows the error's own message; gives the reference and a retry", () => {
    const error = Object.assign(new Error("select * from partner_ledger_entries failed: password=hunter2"), { digest: "4096231" });
    const html = text(renderToStaticMarkup(createElement(PartnerError, { error, reset: () => {} })));
    const copy = partnerCopy("en").portal.failure;
    expect(html).toContain(copy.title);
    expect(html).toContain("4096231");
    expect(html).toContain(copy.retry);
    expect(html).not.toContain("hunter2");
    expect(html).not.toContain("partner_ledger_entries");
  });
});
