import { describe, expect, it } from "vitest";

import { keepPictures, readText, textOf } from "./fields";
import { csvCells, impressionsByPost, postAddress, readSearchConsoleCsv } from "./impressions";

/** Which posts Google shows, from Search Console's rows or a pasted export (Daniel, 2026-12-12), and what a rewrite keeps. */

const HOSTS = new Set(["www.repget.com", "repget.com"]);

describe("a Search Console export", () => {
  it("is read by its column names, with quoted cells and counts in any format", () => {
    const csv = ['﻿Top pages,Clicks,Impressions,CTR,Position', 'https://www.repget.com/blog/local-seo,"1,204","34,500",3.5%,8.2', "https://www.repget.com/it/blog/seo-locale,3,1.200,0.3%,12"].join("\r\n");
    expect(readSearchConsoleCsv(csv)).toEqual({
      rows: [
        { url: "https://www.repget.com/blog/local-seo", clicks: 1_204, impressions: 34_500 },
        { url: "https://www.repget.com/it/blog/seo-locale", clicks: 3, impressions: 1_200 },
      ],
      problem: null,
    });
  });

  it("is read in another language, or in Search Console's own column order", () => {
    expect(readSearchConsoleCsv("Pagine principali;Clic;Impressioni\nhttps://repget.com/blog/a;2;40").rows).toEqual([{ url: "https://repget.com/blog/a", clicks: 2, impressions: 40 }]);
    expect(readSearchConsoleCsv("a,b,c\nhttps://repget.com/blog/a,5,90").rows).toEqual([{ url: "https://repget.com/blog/a", clicks: 5, impressions: 90 }]);
  });

  it("says what is wrong with something else", () => {
    expect(readSearchConsoleCsv("").problem).toContain("a header line, then one line per page");
    expect(readSearchConsoleCsv("Top queries,Clicks,Impressions\nlocal seo,4,90").problem).toContain("not Queries");
  });

  it("splits cells on commas, semicolons and tabs, keeping quoted ones whole", () => {
    expect(csvCells('a, "b, c" ,"say ""hi"""\td;e')).toEqual(["a", "b, c", 'say "hi"', "d", "e"]);
  });
});

describe("matching pages to posts", () => {
  it("reads a post's language and slug from its address, and nothing else", () => {
    expect(postAddress("https://www.repget.com/blog/Local-SEO?utm=x#faq", HOSTS)).toEqual({ locale: "en", slug: "local-seo" });
    expect(postAddress("https://repget.com/it/blog/seo-locale", HOSTS)).toEqual({ locale: "it", slug: "seo-locale" });
    expect(postAddress("https://www.repget.com/blog", HOSTS)).toBeNull();
    expect(postAddress("https://www.repget.com/blog/category/guides", HOSTS)).toBeNull();
    expect(postAddress("https://www.repget.com/pricing", HOSTS)).toBeNull();
    expect(postAddress("https://other.example/blog/local-seo", HOSTS)).toBeNull();
    expect(postAddress("not a url", HOSTS)).toBeNull();
  });

  it("adds up a post's rows (with and without www) by language, and leaves out other pages", () => {
    const posts = [
      { id: "p-en", slug: "local-seo", locale: "en" },
      { id: "p-it", slug: "local-seo", locale: "it" },
    ];
    const totals = impressionsByPost(
      [
        { url: "https://www.repget.com/blog/local-seo", clicks: 3, impressions: 100 },
        { url: "https://repget.com/blog/local-seo?x=1", clicks: 1, impressions: 20 },
        { url: "https://www.repget.com/it/blog/local-seo", clicks: 0, impressions: 7 },
        { url: "https://www.repget.com/blog/unknown", clicks: 9, impressions: 900 },
      ],
      posts,
      HOSTS,
    );
    expect(Object.fromEntries(totals)).toEqual({ "p-en": { impressions: 120, clicks: 4 }, "p-it": { impressions: 7, clicks: 0 } });
  });
});

describe("what a rewrite keeps", () => {
  it("carries the old text's pictures into the new text, spread out and never in the last section", () => {
    const old = '<p>a</p><img src="https://cdn.repget.com/one.png" alt="One" width="800" height="450"><p>b</p><img src="https://cdn.repget.com/two.png" alt="Two &amp; more"><img src="data:image/png;base64,xx" alt="inline">';
    const next = "<p>Answer.</p><h2>A</h2><p>a</p><h2>B</h2><p>b</p><h2>C</h2><p>c</p><h2>How RepGet helps</h2><p>d</p>";
    const kept = keepPictures(old, next);
    expect(kept).toBe(
      '<p>Answer.</p><h2>A</h2><p>a</p><h2>B</h2><p>b</p><img src="https://cdn.repget.com/one.png" alt="One" width="800" height="450"><h2>C</h2><p>c</p><img src="https://cdn.repget.com/two.png" alt="Two &amp; more"><h2>How RepGet helps</h2><p>d</p>',
    );
    // Nothing to carry, or a picture the new text already has: unchanged.
    expect(keepPictures("<p>no pictures</p>", next)).toBe(next);
    const already = `${next}<img src="https://cdn.repget.com/one.png" alt="x">`;
    expect(keepPictures('<img src="https://cdn.repget.com/one.png" alt="One">', already)).toBe(already);
  });

  it("keeps the text fields, read back defensively", () => {
    const text = { description: "d", shortAnswer: null, tldr: ["t"], bodyHtml: "<p>b</p>", faqs: [{ question: "q?", answer: "<p>a</p>" }] };
    expect(textOf({ ...text, ...{ title: "not kept" } } as typeof text)).toEqual(text);
    expect(readText(JSON.parse(JSON.stringify(text)))).toEqual(text);
    expect(readText({ description: "d" })).toBeNull();
    expect(readText({ description: "d", bodyHtml: "<p>b</p>", tldr: [1, "x"], faqs: [{ question: "q" }] })).toEqual({ description: "d", shortAnswer: null, tldr: ["x"], bodyHtml: "<p>b</p>", faqs: [] });
  });
});
