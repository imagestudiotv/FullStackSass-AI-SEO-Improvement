import { describe, expect, it } from "vitest";

import { profileCompletion, type CompletionInput } from "./completion-rules";
import { countrySuggestions } from "./countries";
import { countLive, feedbackThreads, type FeedbackRow } from "./feedback-rules";
import { proBillingHref } from "./pay-config";
import { linkSpotlight, profileColor, profileType } from "./profile-look";
import { cleanSocials, formatLinks, parseOtherLinks, readLinks, readSocials, socialKeyFor } from "./socials";

/** The Network profile's pure rules: completion, socials and links, feedback threads, countries, spotlight. */

const empty: CompletionInput = {
  businessName: null,
  handle: null,
  category: null,
  country: null,
  description: null,
  about: null,
  logoUrl: null,
  coverUrl: null,
  email: null,
  socials: null,
  websiteUrl: null,
  contactUrl: null,
};

describe("profileCompletion", () => {
  it("counts the ten details the design lists", () => {
    expect(profileCompletion(empty)).toMatchObject({ done: 0, total: 10, percent: 0 });
    const full = profileCompletion({
      businessName: "Acme",
      handle: "acme",
      category: "Design",
      country: "Italy",
      description: "We design things.",
      about: "A studio that designs things for people.",
      logoUrl: "https://cdn.test/logo.webp",
      coverUrl: "https://cdn.test/cover.webp",
      email: "hello@acme.test",
      socials: { linkedin: "https://linkedin.com/company/acme" },
      websiteUrl: null,
      contactUrl: "https://acme.test/contact",
    });
    expect(full).toMatchObject({ done: 10, percent: 100 });
    expect(full.checks.map((check) => check.key)).toEqual(["name", "category", "country", "description", "about", "logo", "cover", "email", "socials", "website"]);
  });

  it("wants an About of 20 characters and a non-empty social", () => {
    const result = profileCompletion({ ...empty, about: "Too short.", socials: { x: "" } });
    expect(result.checks.find((check) => check.key === "about")?.done).toBe(false);
    expect(result.checks.find((check) => check.key === "socials")?.done).toBe(false);
  });
});

describe("socials", () => {
  it("matches each platform's domains, subdomains included", () => {
    expect(socialKeyFor("https://www.linkedin.com/in/x")).toBe("linkedin");
    expect(socialKeyFor("https://twitter.com/x")).toBe("x");
    expect(socialKeyFor("https://youtu.be/abc")).toBe("youtube");
    expect(socialKeyFor("https://notlinkedin.com/x")).toBeNull();
  });

  it("refuses an address on another platform's field", () => {
    expect(cleanSocials({ linkedin: "https://facebook.com/acme" })).toEqual({ ok: false, key: "linkedin" });
    expect(cleanSocials({ instagram: "instagram.com/acme", x: "" })).toEqual({ ok: true, socials: { instagram: "https://instagram.com/acme" } });
    expect(readSocials({ linkedin: "https://linkedin.com/in/a", bogus: "https://x.com/a", x: "https://evil.test" })).toEqual({ linkedin: "https://linkedin.com/in/a" });
  });

  it("parses Label | URL lines within the plan's limit, the website counted", () => {
    expect(parseOtherLinks("Shop | shop.acme.test\nBlog | https://acme.test/blog", { hasWebsite: true, pro: false })).toEqual({
      ok: true,
      links: [
        { label: "Shop", url: "https://shop.acme.test/" },
        { label: "Blog", url: "https://acme.test/blog" },
      ],
      socials: {},
    });
    expect(parseOtherLinks("Just a line", { hasWebsite: false, pro: false })).toEqual({ ok: false, error: "format" });
    const four = ["A | a.test", "B | b.test", "C | c.test", "D | d.test"].join("\n");
    expect(parseOtherLinks(four, { hasWebsite: true, pro: false })).toEqual({ ok: false, error: "limit", limit: 4 });
    expect(parseOtherLinks(four, { hasWebsite: true, pro: true }).ok).toBe(true);
  });

  it("moves a social network link into its empty Socials field", () => {
    const result = parseOtherLinks("Instagram | https://instagram.com/acme\nLinkedIn | https://linkedin.com/company/acme", { hasWebsite: false, pro: false, socials: { linkedin: "https://linkedin.com/company/old" } });
    expect(result).toEqual({
      ok: true,
      links: [{ label: "LinkedIn", url: "https://linkedin.com/company/acme" }],
      socials: { linkedin: "https://linkedin.com/company/old", instagram: "https://instagram.com/acme" },
    });
  });

  it("round-trips saved links", () => {
    const links = readLinks([{ label: "Shop", url: "https://shop.test/" }, { label: "", url: "https://x.test" }, { label: "Bad", url: "javascript:alert(1)" }]);
    expect(links).toEqual([{ label: "Shop", url: "https://shop.test/" }]);
    expect(formatLinks(links)).toBe("Shop | https://shop.test/");
  });
});

describe("feedbackThreads", () => {
  const author = { id: "p1", handle: "a", businessName: "A", logoUrl: null, rp: 0 };
  const row = (id: string, parentId: string | null, minutes: number, gone = false): FeedbackRow => ({
    id,
    parentId,
    body: `body ${id}`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, minutes)),
    gone,
    upvotes: 2,
    upvoted: true,
    own: false,
    author,
  });

  it("nests replies, newest root first, replies oldest first", () => {
    const threads = feedbackThreads([row("r1", null, 1), row("r2", null, 5), row("c2", "r1", 9), row("c1", "r1", 3), row("g1", "c1", 4)]);
    expect(threads.map((node) => node.id)).toEqual(["r2", "r1"]);
    expect(threads[1].children.map((node) => node.id)).toEqual(["c1", "c2"]);
    expect(threads[1].children[0].children.map((node) => node.id)).toEqual(["g1"]);
    expect(countLive(threads)).toBe(5);
  });

  it("keeps a removed item only while it has live replies, without its words or votes", () => {
    const threads = feedbackThreads([row("r1", null, 1, true), row("c1", "r1", 2), row("r2", null, 3, true)]);
    expect(threads.map((node) => node.id)).toEqual(["r1"]);
    expect(threads[0]).toMatchObject({ gone: true, body: "", upvotes: 0, upvoted: false });
    expect(countLive(threads)).toBe(1);
  });

  it("treats a reply whose parent is missing as a root and survives a cycle", () => {
    const threads = feedbackThreads([row("a", "b", 1), row("b", "a", 2), row("c", "zzz", 3)]);
    expect(threads.map((node) => node.id)).toEqual(["c"]);
  });
});

describe("countrySuggestions", () => {
  it("puts names that start with the text first, at most eight", () => {
    expect(countrySuggestions("ita")[0]).toBe("Italy");
    expect(countrySuggestions("an").length).toBe(8);
    expect(countrySuggestions("  ")).toEqual([]);
  });
});

describe("profile look", () => {
  it("gives a stable cover colour and a type", () => {
    expect(profileColor("acme")).toBe(profileColor("acme"));
    expect(profileColor("acme")).toBeGreaterThanOrEqual(0);
    expect(profileColor("acme")).toBeLessThan(8);
    // Daniel, 2026-12-08: Network Pro (paid) reads "Business", free reads "Website".
    expect(profileType({ pro: true })).toBe("business");
    expect(profileType({ pro: false })).toBe("website");
  });

  it("marks only badge and purchase dofollow links, never while forced nofollow", () => {
    const now = new Date("2026-12-05T00:00:00Z");
    expect(linkSpotlight({ source: "badge", until: "2026-12-20T00:00:00Z" }, false, now)).toBe("badge");
    expect(linkSpotlight({ source: "purchase", until: null }, false, now)).toBe("paid");
    expect(linkSpotlight({ source: "plan", until: null }, false, now)).toBeNull();
    expect(linkSpotlight({ source: "purchase", until: null }, true, now)).toBeNull();
    expect(linkSpotlight({ source: "badge", until: "2026-12-01T00:00:00Z" }, false, now)).toBeNull();
  });
});

describe("Explore RepGet plans (/network/pro)", () => {
  it("leads to Billing, on the profile's website when it has one (Daniel, 2026-12-08)", () => {
    expect(proBillingHref("11111111-1111-4111-8111-111111111111")).toBe("/billing?site=11111111-1111-4111-8111-111111111111");
    expect(proBillingHref(null)).toBe("/billing");
  });
});
