import { describe, expect, it } from "vitest";

import { excludedPage, usefulPageKind } from "./useful-pages";

const at = (path: string) => `https://small-saas.example${path}`;

describe("pages useful in any article", () => {
  it("picks the reader-facing pages of a small SaaS site and nothing else", () => {
    const site: [string, string | null][] = [
      ["/pricing", "pricing"],
      ["/api-pricing", "pricing"],
      ["/example-report", "example"],
      ["/showcase", "case-study"],
      ["/partners", null],
      ["/partners/apply", null],
      ["/privacy", null],
      ["/security", null],
      ["/terms", null],
    ];
    for (const [path, kind] of site) expect([path, usefulPageKind(at(path))]).toEqual([path, kind]);
  });

  it.each([
    "/privacy-policy/", "/en/privacy/", "/terms-of-service", "/legal/terms", "/cookie-policy", "/cookies",
    "/login", "/sign-in", "/signup", "/sign-up", "/register", "/account/", "/cart", "/checkout/", "/carrello/",
    "/partners/apply", "/apply", "/careers/apply-now", "/it/privacy/", "/es/aviso-legal/", "/de/datenschutz/",
  ])("never chooses %s", (path) => {
    expect(usefulPageKind(at(path))).toBeNull();
    expect(excludedPage(at(path))).toBe(true);
  });

  it("never chooses a page whose own title says it is excluded, whatever its address", () => {
    expect(usefulPageKind(at("/p/12"), "Sign up | Small SaaS")).toBeNull();
    expect(usefulPageKind(at("/info"), "Privacy | Small SaaS")).toBeNull();
    // The site name after the separator does not count against the page.
    expect(usefulPageKind(at("/pricing"), "Pricing | Terms Analytics")).toBe("pricing");
  });

  it.each([
    ["/products/", "product"], ["/features", "product"], ["/services/", "service"], ["/it/servizi/", "service"],
    ["/contact/", "contact"], ["/es/contacto/", "contact"], ["/de/kontakt/", "contact"], ["/case-studies/", "case-study"],
    ["/portfolio/", "case-study"], ["/demo", "demo"], ["/book-a-demo", "demo"], ["/it/prezzi/", "pricing"], ["/fr/tarifs/", "pricing"],
  ])("knows %s as a %s page", (path, kind) => {
    expect(usefulPageKind(at(path))).toBe(kind);
  });

  it("does not take a blog post for a pricing or product page", () => {
    expect(usefulPageKind(at("/blog/how-to-plan-your-content-calendar-for-the-year"))).toBeNull();
    expect(usefulPageKind(at("/blog/ai-visibility-tools-compared"), "AI visibility tools compared")).toBeNull();
    expect(usefulPageKind(at("/"))).toBeNull();
  });

  it("reads the title of a page with a meaningless address", () => {
    expect(usefulPageKind(at("/p/12"), "Pricing | Small SaaS")).toBe("pricing");
  });
});
