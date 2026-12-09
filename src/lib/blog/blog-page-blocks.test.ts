import { describe, expect, it } from "vitest";

import { authorJsonLd } from "@/lib/blog/authors";
import { NEWS_PUBLICATION_NAME, newsSitemapXml } from "@/lib/blog/news-sitemap";
import { cleanTldr } from "@/lib/blog/post-fields";
import { TLDR_LIMITS, tldrPoints } from "@/lib/blog/tldr";
import { toolBannerVariant } from "@/lib/blog/tool-banner";
import { BLOG_CONTACT, BLOG_CONTACT_COPY, TEAM_BADGE_COPY, TOOL_BANNER_COPY } from "@/lib/i18n/blog-page-blocks";
import { LOCALES } from "@/lib/i18n/config";

/**
 * The 2026-12-02 blog blocks' rules: which banner a post shows, the TL;DR's
 * tidying, the contact box's one constant, the Google News sitemap and the
 * byline's structured data.
 */

describe("the tool banner's version", () => {
  it.each([
    ["AI Citations vs Backlinks: What Counts for Visibility", "ai-citations-vs-backlinks"],
    ["Web Scraping AI Tool: Should You Block It or Let It In?", "web-scraping-ai-tool"],
    ["How to Rank on ChatGPT: A Small Business Guide", "rank-on-chatgpt"],
    ["GPTBot and ClaudeBot: Should Your robots.txt Block Them?", "gptbot-claudebot"],
    ["What Is llms.txt and Does Your Site Need One?", "llms-txt"],
    ["Google AI Overviews: How Small Businesses Get Cited", "ai-overviews"],
    ["Visibilidad en la búsqueda con IA para pequeñas empresas", "visibilidad-busqueda-ia"],
    ["Comment être cité par les assistants IA", "assistants-ia"],
    ["KI-Suche: So wird Ihr Unternehmen genannt", "ki-suche"],
    ["Perplexity für lokale Unternehmen", "perplexity-lokal"],
  ])("AI search: %s -> the RepGet Network", (title, slug) => {
    expect(toolBannerVariant({ title, slug })).toBe("network");
  });

  it.each([
    ["Local SEO for Plumbers: How to Get Found by Nearby Customers", "local-seo-for-plumbers"],
    ["Affiliate Welcome Email Template", "affiliate-welcome-email-template"],
    ["Backlink Quality Checklist: 12 Signs of a Good Link", "backlink-quality-checklist"],
    ["AI SEO Tools Compared for Small Businesses", "ai-seo-tools"],
    ["Geo-targeting for multi-location shops", "geo-targeting"],
    ["Guida alla SEO locale per ristoranti", "seo-locale-ristoranti"],
  ])("everything else: %s -> the website audit", (title, slug) => {
    expect(toolBannerVariant({ title, slug })).toBe("audit");
  });

  it("reads the keywords too, and is the same every time", () => {
    const post = { title: "Get Your Business Recommended", primaryKeyword: "AI search visibility", secondaryKeywords: [] };
    expect(toolBannerVariant(post)).toBe("network");
    expect(toolBannerVariant(post)).toBe(toolBannerVariant(post));
  });

  it("has its words in every language, with the checked claims", () => {
    for (const locale of LOCALES) {
      for (const variant of ["network", "audit"] as const) {
        const copy = TOOL_BANNER_COPY[locale][variant];
        for (const text of Object.values(copy)) expect(text.trim(), `${locale} ${variant}`).not.toBe("");
      }
    }
    // The Network: free to join, and nothing about the crawler tool any more.
    expect(TOOL_BANNER_COPY.en.network.note).toBe("Free · No subscription");
    for (const locale of LOCALES) {
      expect(JSON.stringify(TOOL_BANNER_COPY[locale].network)).not.toMatch(/robots\.txt|crawler|rastreador/i);
    }
    expect(TOOL_BANNER_COPY.en.audit.note).toBe("Free · No signup");
  });
});

describe("the TL;DR", () => {
  it("is tidied: one point a line, markers and blank lines dropped", () => {
    expect(tldrPoints("- First point.\n\n* Second   point.\n3. Third point.\n• Fourth\n  ")).toEqual(["First point.", "Second point.", "Third point.", "Fourth"]);
    expect(tldrPoints(["  A ", "", "B"])).toEqual(["A", "B"]);
    expect(tldrPoints(undefined)).toEqual([]);
  });

  it("is refused, not cut, past its limits", () => {
    expect(cleanTldr(["One.", "Two."])).toEqual(["One.", "Two."]);
    expect(() => cleanTldr(Array.from({ length: TLDR_LIMITS.points + 1 }, (_, i) => `Point ${i}.`))).toThrow(`Up to ${TLDR_LIMITS.points}`);
    expect(() => cleanTldr(["x".repeat(TLDR_LIMITS.point + 1)])).toThrow("too long");
  });
});

describe("the contact box", () => {
  it("keeps the address and the reply time in one place, in every language", () => {
    expect(BLOG_CONTACT.email).toBe("support@repget.com");
    for (const locale of LOCALES) {
      expect(BLOG_CONTACT.replyTime[locale].trim()).not.toBe("");
      expect(Object.values(BLOG_CONTACT_COPY[locale]).every((text) => text.trim())).toBe(true);
      expect(TEAM_BADGE_COPY[locale].team.trim()).not.toBe("");
      expect(TEAM_BADGE_COPY[locale].partner.trim()).not.toBe("");
      // The founder's label (client, 2026-12-04): its own words in every language, never the team's.
      expect(TEAM_BADGE_COPY[locale].founder).toMatch(/RepGet/);
      expect(TEAM_BADGE_COPY[locale].founder).not.toBe(TEAM_BADGE_COPY[locale].team);
    }
    expect(TEAM_BADGE_COPY.en.founder).toBe("RepGet Founder");
    expect(BLOG_CONTACT.replyTime.en).toBe("We usually reply within a few hours on business days.");
  });
});

describe("the Google News sitemap", () => {
  it("lists each post with its publication, language, time and title, escaped", () => {
    const xml = newsSitemapXml("https://www.repget.com/", [
      { slug: "a-post", locale: "en", title: "Rank & cite: <the> \"basics\"", publishedAt: new Date("2026-12-02T08:30:00Z") },
      { slug: "un-articolo", locale: "it", title: "Un articolo", publishedAt: new Date("2026-12-01T10:00:00Z") },
    ]);
    expect(xml).toContain('xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"');
    expect(xml).toContain("<loc>https://www.repget.com/blog/a-post</loc>");
    expect(xml).toContain("<loc>https://www.repget.com/it/blog/un-articolo</loc>");
    expect(xml).toContain(`<news:name>${NEWS_PUBLICATION_NAME}</news:name>`);
    expect(xml).toContain("<news:language>it</news:language>");
    expect(xml).toContain("<news:publication_date>2026-12-02T08:30:00.000Z</news:publication_date>");
    expect(xml).toContain("<news:title>Rank &amp; cite: &lt;the&gt; &quot;basics&quot;</news:title>");
  });

  it("is a valid empty list on a day without posts", () => {
    expect(newsSitemapXml("https://www.repget.com", [])).toMatch(/<urlset[^>]*>\n<\/urlset>/);
  });
});

describe("the byline's structured data", () => {
  it("names a listed person as a Person with their author page, portrait and own links; anyone else as before", () => {
    const at = { site: "https://www.repget.com", locale: "de" as const };
    expect(authorJsonLd("Dumitru Culiuc", at)).toEqual({
      "@type": "Person",
      name: "Dumitru Culiuc",
      url: "https://www.repget.com/de/blog/author/dumitru-culiuc",
      image: "https://www.repget.com/images/authors/dumitru-culiuc.webp",
      sameAs: ["https://dumitruculiuc.com/", "https://www.linkedin.com/in/imagestudio", "https://www.instagram.com/dumitruculiuc/"],
    });
    expect(authorJsonLd(" Someone Else ", at)).toEqual({ "@type": "Organization", name: "Someone Else" });
  });
});
