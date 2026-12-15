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
import { format } from "@/lib/i18n/format";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";
import { getMessages } from "@/lib/i18n/messages";
import { LOCALES } from "@/lib/i18n/config";
import { OPPORTUNITY_KINDS, type OpportunityView } from "@/lib/opportunities/shared";

import { HeroCardView } from "./hero-card-view";

/**
 * Website improvement opportunities (Daniel, 12 Dec ticket): the dashboard
 * card, the in-app page (every problem, the proof, the fix, price, request,
 * empty state) and the sidebar badge, as their first render shows them.
 * Since 15 Dec there is proof instead of a before/after.
 */

const copy = improvementsCopy("en");
const proofCopy = improvementProofCopy("en");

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
    proof: { type: "checks", checks: ["faq_section", "faq_page"] },
    proofPicture: { src: "/api/opportunities/image?id=1&role=proof", device: "mobile" },
    preview: { src: "/api/opportunities/image?id=1&role=after", device: "desktop" },
    projectId: null,
    detectedAt: new Date("2026-12-12T08:00:00Z"),
    price: null,
    ...overrides,
  };
}

const second = opportunity({ id: "44444444-4444-4444-8444-444444444444", kind: "no_blog", headline: "A blog your customers would read" });
const asked = opportunity({ id: "55555555-5555-4555-8555-555555555555", kind: "no_contact", headline: "Let visitors write to you", status: "requested", projectId: "33333333-3333-4333-8333-333333333333" });

const app = (props: Partial<Parameters<typeof ImprovementsApp>[0]> = {}) => {
  const selected = props.selected === undefined ? opportunity() : props.selected;
  return renderToStaticMarkup(
    createElement(ImprovementsApp, {
      websiteId: "22222222-2222-4222-8222-222222222222",
      domain: "example.test",
      locale: "en",
      copy,
      proofCopy,
      previewHtml: null,
      found: selected ? [selected] : [],
      canAct: true,
      ...props,
      selected,
    }),
  );
};

const card = (overrides: Partial<OpportunityView> = {}, more = 0) =>
  renderToStaticMarkup(createElement(HeroCardView, { opportunity: opportunity(overrides), more, domain: "example.test", locale: "en", copy, proofCopy }));

const speed = { kind: "slow_mobile", proof: { type: "speed", seconds: 6.4, goodSeconds: 2.5 }, proofPicture: null, preview: null } as const;

describe("the dashboard card", () => {
  it("shows the headline, the proof's picture and a link that stays in the app", () => {
    const html = card();
    expect(html).toContain("data-opportunity-card");
    expect(html).toContain("Answer your visitors&#x27; questions before they call");
    expect(html).toContain('href="/websites/22222222-2222-4222-8222-222222222222/improvements?o=11111111-1111-4111-8111-111111111111"');
    expect(html).toContain("role=proof");
    expect(html).toContain('alt="A picture of example.test, as our check saw it"');
    expect(html).toContain(copy.card.cta);
    expect(html).toContain(copy.card.remind);
    expect(html).toContain(copy.card.dismiss);
    expect(html).not.toMatch(/target="_blank"/);
    expect(html).not.toMatch(/score|audit|>before<|>after</i);
  });

  it("shows a slow page as two bars, with both times written out", () => {
    const html = card(speed);
    expect(html).toContain('data-proof-thumb="speed"');
    expect(html).toContain("6.4 s");
    expect(html).toContain("2.5 s");
  });

  it("shows the first facts when there is no picture, and nothing when there is no proof", () => {
    const html = card({ proofPicture: null });
    expect(html).toContain('data-proof-thumb="facts"');
    expect(html).toContain(proofCopy.checks.faq_page);
    expect(card({ proofPicture: null, proof: null })).not.toContain("data-proof-thumb");
  });

  it("says how many more were found, and leads to all of them", () => {
    expect(card()).not.toContain("data-more-problems");
    const html = card({}, 4);
    expect(html).toContain("4 more problems found");
    expect(html).toContain('href="/websites/22222222-2222-4222-8222-222222222222/improvements"');
    expect(card({}, 1)).toContain("1 more problem found");
  });
});

describe("the Website improvements page", () => {
  it("shows the proof, then the fix and how it will look, and the actions, without a price by default", () => {
    const html = app();
    expect(html).toContain("data-opportunity=");
    expect(html).toContain(proofCopy.title);
    expect(html).toContain("Visitors cannot find answers");
    expect(html).toContain(proofCopy.checks.faq_section);
    expect(html).toContain(proofCopy.notFound);
    expect(html).toContain("Your website on 12 December 2026");
    expect(html.lastIndexOf("role=proof")).toBeLessThan(html.indexOf(proofCopy.fixTitle));
    expect(html.indexOf(proofCopy.fixTitle)).toBeLessThan(html.lastIndexOf("role=after"));
    expect(html).toContain(proofCopy.lookTitle);
    expect(html).toContain("More trust before booking");
    expect(html).toContain("I want this on my website");
    expect(html).toContain(copy.page.ask);
    expect(html).toContain(copy.page.remind);
    expect(html).not.toContain("data-opportunity-price");
    expect(html).toContain("data-custom-improvement");
  });

  it("has no before/after and no slider", () => {
    const html = app();
    expect(html).not.toContain('type="range"');
    expect(html).not.toMatch(/>\s*(before|after)\s*</i);
  });

  it("frames a phone's picture as a phone, a desktop one as a page", () => {
    expect(app()).toContain('data-proof-picture="mobile"');
    const html = app({ selected: opportunity({ proofPicture: { src: "/x?role=proof", device: "desktop" } }) });
    expect(html).toContain('data-proof-picture="desktop"');
    expect(html).not.toContain("390 / 844");
  });

  it("draws the speed to scale, says who measured it, and promises no picture of the result", () => {
    const html = app({ selected: opportunity(speed), previewHtml: "<section>preview</section>" });
    expect(html).toContain("width:100%");
    expect(html).toContain("width:39%");
    expect(html).toContain(proofCopy.speedSource);
    expect(html).toContain("after 6.4 seconds");
    expect(html).not.toContain(proofCopy.lookTitle);
    expect(html).not.toContain("data-preview-frame");
  });

  it("lists the broken addresses with the server's answer, and the services with and without a page", () => {
    const pages = app({ selected: opportunity({ kind: "broken_pages", preview: null, proof: { type: "pages", pages: [{ path: "/prices", status: 404 }, { path: "/team", status: null }], total: 5 } }) });
    expect(pages).toContain("/prices");
    expect(pages).toContain("Error 404");
    expect(pages).toContain(proofCopy.notOpening);
    expect(pages).toContain("And 3 more");
    const services = app({ selected: opportunity({ kind: "missing_service_pages", proof: { type: "services", missing: ["Implants"], have: ["Whitening"] } }) });
    expect(services).toContain("Implants");
    expect(services).toContain(proofCopy.noPage);
    expect(services).toContain("Whitening");
    expect(services).toContain(proofCopy.hasPage);
  });

  it("says when the blog went quiet, and what goes wrong on a phone", () => {
    const blog = app({ selected: opportunity({ kind: "stale_blog", proof: { type: "blog", lastPostAt: "2026-03-12T00:00:00.000Z", days: 275 } }) });
    expect(blog).toContain("Last article: 12 March 2026");
    expect(blog).toContain("275 days without a new article");
    const phone = app({ selected: opportunity({ kind: "mobile_issues", proof: { type: "phone", problems: ["tiny_text"] } }) });
    expect(phone).toContain(proofCopy.phone.tiny_text);
  });

  it("shows the price the team set, with the delivery time", () => {
    const html = app({ selected: opportunity({ price: { euros: 290, days: 5 } }) });
    expect(html).toContain("data-opportunity-price");
    expect(html).toContain("290");
    expect(html).toContain("5 days");
  });

  it("falls back to the section on its own page when its picture is missing", () => {
    const html = app({ selected: opportunity({ preview: null }), previewHtml: "<section>preview</section>" });
    expect(html).toContain("data-preview-frame");
    expect(html).toContain('sandbox=""');
    expect(html).toContain("role=proof");
  });

  it("links to the conversation once requested", () => {
    const html = app({ selected: asked });
    expect(html).toContain(copy.page.requested);
    expect(html).toContain("33333333-3333-4333-8333-333333333333");
  });

  it("lists every problem, the first marked the biggest, the chosen one marked, the requested one too", () => {
    const html = app({ selected: second, found: [opportunity(), second, asked] });
    expect(html).toContain("data-found-problems");
    expect(html).toContain("We found 3 problems on example.test");
    expect(html.split(`>${proofCopy.biggest}<`)).toHaveLength(2);
    expect(html).toContain(`>${proofCopy.asked}<`);
    expect(html).toContain("o=55555555-5555-4555-8555-555555555555#improvement");
    expect(html).toContain('id="improvement"');
    expect(html).toMatch(/o=44444444[^"]*"[^>]*aria-current="true"|aria-current="true"[^>]*o=44444444/);
    expect(html.split('aria-current="true"')).toHaveLength(2);
  });

  it("has no list for a single problem, and an empty state for none", () => {
    expect(app()).not.toContain("data-found-problems");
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

  it("reads in every language", () => {
    for (const locale of LOCALES) {
      const words = improvementProofCopy(locale);
      const html = app({ locale, copy: improvementsCopy(locale), proofCopy: words, found: [opportunity(), second] });
      expect(html, locale).not.toMatch(/\{\w+\}/);
      expect(html, locale).toContain(format(words.pictureAlt, { domain: "example.test" }).replace(/'/g, "&#x27;"));
    }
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
