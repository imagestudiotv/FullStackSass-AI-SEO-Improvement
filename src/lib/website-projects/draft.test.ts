import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { conceptHtml, conceptTemplateId, escapeHtml, reviewPlanHtml, reviewPlanJson } from "./concept-templates";
import { decodeDraft, draftToProject, encodeDraft, hostOf, parseDraft, type WebsiteDraft } from "./draft";
import { isWebsiteProjectMode } from "./project-mode";
import { CREATION_TYPES, IMPROVEMENT_FOCUS, TEMPLATE_PATTERN } from "./workspace-shared";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { LOCALES } from "@/lib/i18n/config";

/**
 * The funnel's draft (Dec 8 ticket): what a visitor typed before signing up,
 * kept across the sign-up and turned into a project afterwards; and the fixed
 * concept templates it names.
 */

const KEY = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const good: WebsiteDraft = {
  kind: "new",
  requestKey: KEY,
  siteType: "store",
  name: "Northline",
  brief: "An online store for specialty coffee, with a subscription option.",
  domain: null,
  template: "store-v1",
  locale: "it",
};

describe("parseDraft", () => {
  it("keeps a complete draft as it is", () => {
    expect(parseDraft(good)).toEqual(good);
  });

  it("refuses what startProject would refuse", () => {
    expect(parseDraft({ ...good, kind: "audit_fix" })).toBeNull();
    expect(parseDraft({ ...good, requestKey: "not-a-uuid" })).toBeNull();
    expect(parseDraft({ ...good, siteType: "performance" })).toBeNull(); // an improvement focus on a new website
    expect(parseDraft({ ...good, brief: "too short" })).toBeNull();
    expect(parseDraft({ ...good, brief: "x".repeat(4001) })).toBeNull();
    expect(parseDraft({ ...good, template: "<script>" })).toBeNull();
    expect(parseDraft({ ...good, domain: "not a domain" })).toBeNull();
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("draft")).toBeNull();
  });

  it("needs the existing website for improvements and redesigns", () => {
    const improvements = { ...good, kind: "improvements", siteType: "performance", template: "performance-v1" };
    expect(parseDraft({ ...improvements, domain: null })).toBeNull();
    expect(parseDraft({ ...improvements, domain: "acme.com" })?.domain).toBe("acme.com");
  });

  it("falls back to English for an unknown language and accepts an empty name", () => {
    const parsed = parseDraft({ ...good, locale: "xx", name: "" });
    expect(parsed?.locale).toBe("en");
    expect(parsed?.name).toBe("");
  });
});

describe("the draft cookie", () => {
  it("round-trips through the cookie value, accents included", () => {
    const draft = { ...good, brief: "Un site élégant pour notre café à Iași, ș ț ă." };
    const value = encodeDraft(draft);
    expect(value).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeDraft(value)).toEqual(draft);
  });

  it("reads nothing from a missing, tampered or oversized value", () => {
    expect(decodeDraft(undefined)).toBeNull();
    expect(decodeDraft("%%%")).toBeNull();
    expect(decodeDraft(Buffer.from(JSON.stringify({ ...good, kind: "x" })).toString("base64url"))).toBeNull();
    expect(decodeDraft("a".repeat(12_001))).toBeNull();
  });
});

describe("draftToProject", () => {
  const name = (who: string) => `${who}'s website project`;

  it("opens the project for the signed-in person, with the draft's request key", () => {
    const input = draftToProject(good, { name: "Alex Rivera", email: "alex@example.com" }, name);
    expect(input).toMatchObject({ kind: "new", requestKey: KEY, name: "Northline", siteType: "store", conceptTemplate: "store-v1", contactName: "Alex Rivera", contactEmail: "alex@example.com" });
  });

  it("names an unnamed new website after the person, and an improvement after its website", () => {
    expect(draftToProject({ ...good, name: "" }, { name: "Alex", email: "alex@example.com" }, name).name).toBe("Alex's website project");
    expect(draftToProject({ ...good, name: "" }, { name: null, email: "sam@example.com" }, name).name).toBe("sam's website project");
    const improvements: WebsiteDraft = { ...good, kind: "improvements", siteType: "seo", name: "", domain: "https://www.acme.com/contact" };
    expect(draftToProject(improvements, { name: "Alex", email: "alex@example.com" }, name).name).toBe("acme.com");
    expect(hostOf("www.acme.com")).toBe("acme.com");
  });
});

describe("the fixed concept templates (no AI)", () => {
  it("has one design per website type, with an id the project can store", () => {
    for (const type of CREATION_TYPES) {
      expect(TEMPLATE_PATTERN.test(conceptTemplateId(type))).toBe(true);
      const html = conceptHtml(type, { name: "Studio North", idea: "Interior design studio in Turin.", lang: "en" }, WEBSITE_CREATION_COPY.en);
      expect(html).toContain("Studio North");
      expect(html).toContain("Interior design studio in Turin.");
      expect(html).toContain(WEBSITE_CREATION_COPY.en.types[type].goal);
      expect(html).not.toMatch(/<script/i);
    }
    for (const focus of IMPROVEMENT_FOCUS) expect(TEMPLATE_PATTERN.test(conceptTemplateId(focus))).toBe(true);
  });

  it("draws each language's accent word, in every language", () => {
    for (const locale of LOCALES) {
      for (const type of CREATION_TYPES) {
        const html = conceptHtml(type, { name: "X", idea: "", lang: locale }, WEBSITE_CREATION_COPY[locale]);
        expect(html, `${locale} ${type}`).toContain(`<strong>${escapeHtml(WEBSITE_CREATION_COPY[locale].concept.accents[type])}</strong>`);
      }
    }
  });

  it("escapes what the visitor typed", () => {
    const html = conceptHtml("business", { name: "<img src=x onerror=alert(1)>", idea: "\"><script>alert(1)</script>", lang: "en" }, WEBSITE_CREATION_COPY.en);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    const plan = reviewPlanHtml("technical", { domain: "acme.com", request: "<b>broken</b>", lang: "en" }, WEBSITE_IMPROVEMENTS_COPY.en);
    expect(plan).toContain("&lt;b&gt;broken&lt;/b&gt;");
  });

  it("the review plan lists the focus's checks and says it is not an audit", () => {
    const t = WEBSITE_IMPROVEMENTS_COPY.en;
    const plan = reviewPlanHtml("performance", { domain: "acme.com", request: "", lang: "en" }, t);
    for (const task of t.focus.performance.tasks) expect(plan).toContain(task);
    expect(plan).toContain("Review plan for acme.com");
    expect(plan).toContain(t.plan.pendingBody);
    expect(JSON.parse(reviewPlanJson("seo", "acme.com", t))).toMatchObject({ website: "acme.com", verifiedFindings: null });
  });
});

describe("website-project mode (locked growth tools)", () => {
  const base = { ownWebsites: 0, sharedWorkOnly: false, subscriptionStatus: null, latestProjectKind: "new" };

  it("locks the tools for a workspace with projects, no website and no growth plan", () => {
    expect(isWebsiteProjectMode(base)).toBe(true);
    expect(isWebsiteProjectMode({ ...base, subscriptionStatus: "canceled" })).toBe(true);
  });

  it("never locks a tool someone can use", () => {
    expect(isWebsiteProjectMode({ ...base, ownWebsites: 1 })).toBe(false);
    expect(isWebsiteProjectMode({ ...base, subscriptionStatus: "active" })).toBe(false);
    expect(isWebsiteProjectMode({ ...base, subscriptionStatus: "trialing" })).toBe(false);
    expect(isWebsiteProjectMode({ ...base, sharedWorkOnly: true })).toBe(false);
    expect(isWebsiteProjectMode({ ...base, latestProjectKind: null })).toBe(false);
  });
});
