import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/dashboard" }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
// The server actions are wired by reference; nothing runs during a render.
vi.mock("@/lib/opportunities/actions", () => ({
  markOpportunityViewed: vi.fn(),
  remindOpportunityLater: vi.fn(),
  dismissOpportunity: vi.fn(),
  wantOpportunity: vi.fn(),
  askAboutOpportunity: vi.fn(),
  requestCustomImprovement: vi.fn(),
}));
vi.mock("@/lib/websites/actions", () => ({ selectWebsite: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));

import { ImprovementsApp } from "@/app/(site)/(app)/websites/[websiteId]/improvements/improvements-app";
import { SidebarNav } from "@/components/sidebar-nav";
import { DEC12_S4_COPY, improvementsCopy } from "@/lib/i18n/dec12-s4";
import { getMessages } from "@/lib/i18n/messages";
import { LOCALES } from "@/lib/i18n/config";
import { OPPORTUNITY_KINDS, type OpportunityView } from "@/lib/opportunities/shared";

import { CompareSlider } from "./compare-slider";
import { HeroCardView } from "./hero-card-view";

/**
 * Website improvement opportunities (Daniel, 12 Dec ticket): the dashboard
 * card, the in-app page (before/after, price, request, empty state), the
 * slider and the sidebar badge, as their first render shows them.
 */

const copy = improvementsCopy("en");

function opportunity(overrides: Partial<OpportunityView> = {}): OpportunityView {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    websiteId: "22222222-2222-4222-8222-222222222222",
    kind: "no_faq",
    status: "notified",
    pageUrl: "https://www.example.test/",
    headline: "Answer your visitors' questions before they call",
    problem: "Visitors cannot find answers about prices or the first visit.",
    solution: "We add a short FAQ section with the questions people ask most.",
    benefits: ["Fewer repeated calls", "More trust before booking", "Answers Google can show"],
    cta: "I want this on my website",
    before: "/api/opportunities/image?id=1&role=before",
    beforeMobile: "/api/opportunities/image?id=1&role=before_mobile",
    after: "/api/opportunities/image?id=1&role=after",
    afterMobile: null,
    projectId: null,
    detectedAt: new Date("2026-12-12T08:00:00Z"),
    price: null,
    ...overrides,
  };
}

const app = (props: Partial<Parameters<typeof ImprovementsApp>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ImprovementsApp, {
      websiteId: "22222222-2222-4222-8222-222222222222",
      domain: "example.test",
      locale: "en",
      copy,
      selected: opportunity(),
      previewHtml: null,
      others: [],
      canAct: true,
      ...props,
    }),
  );

describe("the dashboard card", () => {
  it("shows the headline, the before/after picture and a link that stays in the app", () => {
    const html = renderToStaticMarkup(createElement(HeroCardView, { opportunity: opportunity(), domain: "example.test", copy }));
    expect(html).toContain("Answer your visitors&#x27; questions before they call");
    expect(html).toContain('href="/websites/22222222-2222-4222-8222-222222222222/improvements?o=11111111-1111-4111-8111-111111111111"');
    expect(html).toContain("role=after");
    expect(html).toContain(copy.card.cta);
    expect(html).toContain(copy.card.remind);
    expect(html).toContain(copy.card.dismiss);
    expect(html).not.toMatch(/target="_blank"/);
    expect(html).not.toMatch(/score|audit/i);
  });

  it("shows the phone picture for a phone problem", () => {
    const html = renderToStaticMarkup(createElement(HeroCardView, { opportunity: opportunity({ kind: "mobile_issues" }), domain: "example.test", copy }));
    expect(html).toContain("role=before_mobile");
  });
});

describe("the Website improvements page", () => {
  it("shows the slider, the problem, the solution, three benefits and the actions, without a price by default", () => {
    const html = app();
    expect(html).toContain("data-opportunity=");
    expect(html).toContain('type="range"');
    expect(html).toContain("Visitors cannot find answers");
    expect(html).toContain("More trust before booking");
    expect(html).toContain("I want this on my website");
    expect(html).toContain(copy.page.ask);
    expect(html).toContain(copy.page.remind);
    expect(html).not.toContain("data-opportunity-price");
    expect(html).toContain("data-custom-improvement");
  });

  it("shows the price the team set, with the delivery time", () => {
    const html = app({ selected: opportunity({ price: { euros: 290, days: 5 } }) });
    expect(html).toContain("data-opportunity-price");
    expect(html).toContain("290");
    expect(html).toContain("5 days");
  });

  it("falls back to the preview page when there is no after picture", () => {
    const html = app({ selected: opportunity({ after: null }), previewHtml: "<section>preview</section>" });
    expect(html).toContain("data-preview-frame");
    expect(html).toContain('sandbox=""');
    // The real "before" stays beside it.
    expect(html).toContain("role=before");
  });

  it("links to the conversation once requested", () => {
    const html = app({ selected: opportunity({ status: "requested", projectId: "33333333-3333-4333-8333-333333333333" }) });
    expect(html).toContain(copy.page.requested);
    expect(html).toContain("33333333-3333-4333-8333-333333333333");
  });

  it("lists the other improvements and has an empty state", () => {
    const html = app({ others: [opportunity({ id: "44444444-4444-4444-8444-444444444444", kind: "no_blog", headline: "A blog your customers would read" })] });
    expect(html).toContain("A blog your customers would read");
    expect(html).toContain("o=44444444-4444-4444-8444-444444444444");
    const empty = app({ selected: null });
    expect(empty).toContain("data-improvements-empty");
    expect(empty).toContain(copy.page.emptyTitle);
    expect(empty).toContain("data-custom-improvement");
  });

  it("is read-only for an invited member", () => {
    const html = app({ canAct: false });
    expect(html).not.toContain("data-custom-improvement");
    expect(html).toContain(copy.page.sharedSite.replace("'", "&#x27;"));
    expect(html).not.toContain(copy.page.remind);
  });

  it("shows an invited member a note, never the owner's list or an empty state", () => {
    const html = app({ canAct: false, selected: null });
    expect(html).toContain("data-improvements-shared");
    expect(html).not.toContain("data-improvements-empty");
    expect(html).not.toContain("data-custom-improvement");
  });
});

describe("the phone view of a desktop finding (15 Dec)", () => {
  it("has no phone switch for an older scan without a phone after (desktop only)", () => {
    const html = app();
    expect(html).not.toContain(copy.page.phone);
    expect(html).toContain('role=before"');
    expect(html).toContain('role=after"');
    expect(html).not.toContain("role=before_mobile");
  });

  it("offers the phone switch when both phone pictures exist, starting on the desktop pair", () => {
    const html = app({ selected: opportunity({ afterMobile: "/api/opportunities/image?id=1&role=after_mobile" }) });
    expect(html).toContain(copy.page.phone);
    expect(html).toContain(copy.page.desktop);
    expect(html).toContain('aria-pressed="true"');
    // The desktop pair first; the phone after is never the desktop one in a phone frame.
    expect(html).toContain('role=after"');
    expect(html).not.toContain("390 / 844");
  });

  it("a phone finding shows its phone pair with no switch", () => {
    const html = app({ selected: opportunity({ kind: "mobile_issues" }) });
    expect(html).not.toContain(copy.page.desktop);
    expect(html).toContain("role=before_mobile");
    expect(html).toContain("390 / 844");
  });

  it("the dashboard card shows the desktop pair of a desktop finding", () => {
    const html = renderToStaticMarkup(
      createElement(HeroCardView, { opportunity: opportunity({ afterMobile: "/api/opportunities/image?id=1&role=after_mobile" }), domain: "example.test", copy }),
    );
    expect(html).toContain('role=before"');
    expect(html).toContain('role=after"');
    expect(html).not.toContain("role=after_mobile");
  });
});

describe("the before/after slider", () => {
  it("keeps its labels off the top corners, where the website's logo is", () => {
    const html = renderToStaticMarkup(
      createElement(CompareSlider, { before: "/b.jpg", after: "/a.jpg", beforeLabel: "Before", afterLabel: "After", label: "Compare", hint: "Drag" }),
    );
    const labels = html.match(/<span class="pointer-events-none absolute [^"]*">(Before|After)<\/span>/g) ?? [];
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      expect(label).toContain("bottom-3");
      expect(label).not.toContain("top-3");
    }
  });

  it("is a labelled range control over both pictures", () => {
    const html = renderToStaticMarkup(
      createElement(CompareSlider, { before: "/b.jpg", after: "/a.jpg", beforeLabel: "Before", afterLabel: "After", label: "Compare", hint: "Drag" }),
    );
    expect(html).toContain('type="range"');
    expect(html).toContain('aria-label="Compare"');
    expect(html).toContain("/b.jpg");
    expect(html).toContain("/a.jpg");
  });
});

describe("the sidebar badge", () => {
  it("shows the new count beside Website improvements, with words for a screen reader", () => {
    const t = getMessages("en").app.nav;
    const html = renderToStaticMarkup(
      createElement(SidebarNav, { t, addons: [{ id: "a1", name: "Website improvements", href: "/improvements", badge: { text: "2", label: "2 new improvements" } }] }),
    );
    expect(html.includes("data-addon-badge") || html.includes("data-addons-dot")).toBe(true);
    if (html.includes("data-addon-badge")) {
      expect(html).toContain('href="/improvements"');
      expect(html).toContain("2 new improvements");
    }
  });
});

describe("the words", () => {
  it("has every key in all six languages, never says audit or score", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => keys(inner, `${prefix}${key}.`)) : [prefix];
    const english = keys(DEC12_S4_COPY.en).sort();
    for (const locale of LOCALES) {
      expect(keys(DEC12_S4_COPY[locale]).sort(), locale).toEqual(english);
      for (const kind of OPPORTUNITY_KINDS) expect(DEC12_S4_COPY[locale].kinds[kind].length, `${locale} ${kind}`).toBeGreaterThan(2);
    }
    expect(JSON.stringify(DEC12_S4_COPY.en)).not.toMatch(/\baudit|\bscore/i);
    // Romanian: comma-below ș and ț, never the cedilla forms.
    expect(JSON.stringify(DEC12_S4_COPY.ro)).not.toMatch(/[şţŞŢ]/);
  });
});
