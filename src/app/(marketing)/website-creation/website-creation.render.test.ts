import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), permanentRedirect: vi.fn() }));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("@/lib/website-projects/draft-actions", () => ({ saveWebsiteDraft: vi.fn() }));

import { LOCALES, localePath, TRANSLATED_PATHS } from "@/lib/i18n/config";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { FUNNEL_COPY } from "@/lib/marketing/website-funnel/copy";
import { isPublicEnglishPage } from "@/lib/seo/public-pages";

import { WebsiteImprovementsContent } from "../website-improvements/website-improvements-page";
import { improvementBrief, inferFocus, normalizeDomain } from "../website-improvements/improvements-funnel";
import { inferCreationType } from "./creation-funnel";
import { WebsiteCreationContent } from "./website-creation-page";

/** Every string in a copy tree, for the checks that apply to all of them. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** The text a visitor reads, tags stripped. */
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe.each(LOCALES)("/website-creation in %s (Dec 8 mockup v7)", (locale) => {
  const html = renderToStaticMarkup(createElement(WebsiteCreationContent, { locale }));
  const t = WEBSITE_CREATION_COPY[locale];

  it("has every section of the design, with the hero's idea box and its chips", () => {
    for (const id of ['id="hero"', 'id="heroIdea"', 'id="website-type"', 'id="built-for-launch"', 'id="selected-work"', 'id="website-faq"', 'id="get-started"', 'id="footerEmail"']) {
      expect(html).toContain(id);
    }
    expect(text(html)).toContain(t.hero.composerLabel);
    for (const chip of t.ideaSets[0]) expect(text(html)).toContain(chip.t);
    for (const badge of t.hero.trust) expect(text(html)).toContain(badge);
    for (const item of t.strip) expect(text(html)).toContain(item);
    expect(html.match(/<details/g)).toHaveLength(t.faq.items.length);
    // Six website types, each with its artwork.
    expect(html.match(/aria-pressed="false"/g)?.length).toBeGreaterThanOrEqual(6 + t.ideaSets[0].length);
  });

  it("links the two real websites and keeps Aurenia a labelled concept with no link", () => {
    expect(html).toContain('href="https://imagestudio.com/"');
    expect(html).toContain('href="https://dumitruculiuc.com/"');
    expect(html).not.toMatch(/<a [^>]*href="[^"]*aurenia/);
    expect(text(html)).toContain(t.launch.conceptLabel);
    expect(text(html)).toContain(t.launch.disclosure);
    for (const name of ["Image Studio", "Dumitru Culiuc", "Aurenia Residences"]) expect(t.launch.disclosure).toContain(name);
  });

  it("says one credit balance, never service credits, and stays built by real people", () => {
    const all = strings(t).join("\n");
    expect(all).not.toMatch(/service[- ]credits|créditos de servicio|crédits de service|crediti di servizio|Service-Credits|credite de serviciu/i);
    expect(t.hero.trust).toHaveLength(3);
  });
});

describe.each(LOCALES)("/website-improvements in %s (Dec 8 mockup v3)", (locale) => {
  const html = renderToStaticMarkup(createElement(WebsiteImprovementsContent, { locale }));
  const t = WEBSITE_IMPROVEMENTS_COPY[locale];

  it("asks for the website address first, then the focus and an optional note", () => {
    expect(html).toMatch(/<input[^>]*id="heroDomain"[^>]*required/);
    expect(html).toContain('id="heroIdea"');
    for (const id of ["performance", "technical", "experience", "seo", "review"] as const) expect(text(html)).toContain(t.focus[id].short);
    expect(html).toContain('id="website-type"');
  });

  it("shows the Before/After as illustrative, the safe change process and its FAQ with the password rule", () => {
    expect(text(html)).toContain(t.launch.compare.disclaimer);
    for (const [step] of t.launch.foundation.steps) expect(text(html)).toContain(step);
    expect(html.match(/<details/g)).toHaveLength(t.faq.items.length);
    expect(locale !== "en" || text(html).includes("Never send passwords in the project conversation")).toBe(true);
  });

  it("never says service credits", () => {
    expect(strings(t).join("\n")).not.toMatch(/service[- ]credits/i);
  });
});

describe("the funnels' own logic", () => {
  it("reads the website type from an idea, as the mockup does", () => {
    expect(inferCreationType("I want to launch an online store with checkout")).toBe("store");
    expect(inferCreationType("A portfolio of my photography")).toBe("portfolio");
    expect(inferCreationType("A hotel by the sea")).toBe("business");
    expect(inferCreationType("Something new")).toBeNull();
    expect(inferFocus("Our site is slow on mobile")).toBe("performance");
    expect(inferFocus("The contact form is broken")).toBe("technical");
    expect(inferFocus("")).toBe("review");
  });

  it("accepts a website address only, and writes the improvement brief the team reads", () => {
    expect(normalizeDomain("https://www.Acme.com/contact")).toBe("www.acme.com");
    expect(normalizeDomain("acme")).toBe("");
    expect(normalizeDomain("user:pass@acme.com")).toBe("");
    const t = WEBSITE_IMPROVEMENTS_COPY.en;
    expect(improvementBrief(t, { domain: "acme.com", focus: "seo", details: "", typed: "acme.com/blog/post" })).toBe(
      "Website: acme.com\nFocus: SEO & visibility\nPlease review my website for seo & visibility.\nSubmitted page: acme.com/blog/post",
    );
  });

  it("is a translated public page in every language, with the funnel's words in each", () => {
    expect(TRANSLATED_PATHS.has("/website-improvements")).toBe(true);
    expect(isPublicEnglishPage("/website-improvements")).toBe(true);
    expect(localePath("it", "/website-improvements")).toBe("/it/website-improvements");
    for (const locale of LOCALES) expect(FUNNEL_COPY[locale].stepCounter).toContain("{n}");
  });
});
