import { describe, expect, it } from "vitest";

import { carriablePicture, keepPictures, picturesLost, readText, textOf } from "./fields";
import { csvCells, csvDelimiter, impressionsByPost, postAddress, readSearchConsoleCsv } from "./impressions";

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

  it("splits cells on the file's own delimiter, found in its header, keeping quoted ones whole", () => {
    expect(csvDelimiter("Top pages,Clicks,Impressions")).toBe(",");
    expect(csvDelimiter("Pagine principali;Clic;Impressioni")).toBe(";");
    expect(csvDelimiter("Top pages\tClicks\tImpressions")).toBe("\t");
    expect(csvDelimiter('"Pages; top",Clicks,Impressions')).toBe(",");
    expect(csvCells('a, "b, c" ,"say ""hi"""')).toEqual(["a", "b, c", 'say "hi"']);
    expect(csvCells("a;b,c;d", ";")).toEqual(["a", "b,c", "d"]);
  });

  it("reads a semicolon file whose counts use a comma for thousands, and a tab file", () => {
    expect(readSearchConsoleCsv("Pagine principali;Clic;Impressioni;CTR\nhttps://repget.com/blog/a;1,234;56,789;2,2%").rows).toEqual([{ url: "https://repget.com/blog/a", clicks: 1_234, impressions: 56_789 }]);
    expect(readSearchConsoleCsv("Top pages\tClicks\tImpressions\nhttps://repget.com/blog/a\t3\t1,200").rows).toEqual([{ url: "https://repget.com/blog/a", clicks: 3, impressions: 1_200 }]);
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
    // A malformed escape is that address unreadable, not an error.
    expect(postAddress("https://www.repget.com/blog/bad%E0%A4%A", HOSTS)).toBeNull();
    expect(postAddress("https://www.repget.com/blog/caf%C3%A9", HOSTS)).toEqual({ locale: "en", slug: "café" });
  });

  it("goes on past one malformed address in an upload", () => {
    const csv = "Top pages,Clicks,Impressions\nhttps://www.repget.com/blog/bad%E0%A4%A,1,10\nhttps://www.repget.com/blog/local-seo,2,20";
    const { rows } = readSearchConsoleCsv(csv);
    expect(Object.fromEntries(impressionsByPost(rows, [{ id: "p", slug: "local-seo", locale: "en" }], HOSTS))).toEqual({ p: { impressions: 20, clicks: 2 } });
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
  const next = "<p>Answer.</p><h2>A</h2><p>a</p><h2>B</h2><p>b</p><h2>C</h2><p>c</p><h2>How RepGet helps</h2><p>d</p>";

  it("carries the old text's pictures into the new text, spread out and never in the last section", () => {
    const old = '<p>a</p><img src="https://cdn.repget.com/one.png" alt="One" width="800" height="450"><p>b</p><img src="https://cdn.repget.com/two.png" alt="Two &amp; more">';
    expect(keepPictures(old, next)).toEqual({
      html: '<p>Answer.</p><h2>A</h2><p>a</p><h2>B</h2><p>b</p><img src="https://cdn.repget.com/one.png" alt="One" width="800" height="450"><h2>C</h2><p>c</p><img src="https://cdn.repget.com/two.png" alt="Two &amp; more"><h2>How RepGet helps</h2><p>d</p>',
      carried: ["https://cdn.repget.com/one.png", "https://cdn.repget.com/two.png"],
      missing: [],
    });
    // Nothing to carry, or a picture the new text already has: unchanged.
    expect(keepPictures("<p>no pictures</p>", next).html).toBe(next);
    const already = `${next}<img src="https://cdn.repget.com/one.png" alt="x">`;
    expect(keepPictures('<img src="https://cdn.repget.com/one.png" alt="One">', already)).toEqual({ html: already, carried: ["https://cdn.repget.com/one.png"], missing: [] });
  });

  it("carries every picture - more than three, http, relative and site paths, with their links - in their old order", () => {
    const old = [
      '<img src="https://cdn.repget.com/1.png" alt="1">',
      '<img src="http://www.repget.com/2.png" alt="2">',
      '<a href="https://www.repget.com/audit"><img src="/images/3.png" alt="3" title="Three"></a>',
      '<img src="images/4.png" alt="4">',
      '<img src="//cdn.repget.com/5.png" alt="5" width="auto">',
    ].join("<p>x</p>");
    const { html, carried, missing } = keepPictures(old, next);
    expect(carried).toEqual(["https://cdn.repget.com/1.png", "http://www.repget.com/2.png", "/images/3.png", "images/4.png", "//cdn.repget.com/5.png"]);
    expect(missing).toEqual([]);
    const order = [...html.matchAll(/src="([^"]+)"/g)].map((match) => match[1]);
    expect(order).toEqual(carried);
    expect(html).toContain('<a href="https://www.repget.com/audit"><img src="/images/3.png" alt="3" title="Three"></a>');
    // A size that is not a number is left out, as the sanitiser would.
    expect(html).toContain('<img src="//cdn.repget.com/5.png" alt="5">');
    // None in the last section.
    expect(html.slice(html.indexOf("How RepGet helps"))).not.toContain("<img");
  });

  it("names the pictures it cannot carry, and puts them at the end of a text with no sections", () => {
    const old = '<img src="data:image/png;base64,xx" alt="inline"><img src="javascript:alert(1)" alt="bad"><img alt="no address"><img src="https://cdn.repget.com/ok.png" alt="ok">';
    const kept = keepPictures(old, "<p>Only an opening.</p>");
    expect(kept.missing).toEqual(["inline", "javascript:alert(1)", "no address"]);
    expect(kept.html).toBe('<p>Only an opening.</p><img src="https://cdn.repget.com/ok.png" alt="ok">');
    expect(carriablePicture("ftp://x/y.png")).toBe(false);
    expect(carriablePicture("/a.png")).toBe(true);
  });

  it("finds carried pictures the cleaned text no longer has", () => {
    expect(picturesLost('<p>x</p><img src="/a.png">', ["/a.png", "/b.png"])).toEqual(["/b.png"]);
  });

  it("keeps the text fields, read back defensively", () => {
    const text = { description: "d", shortAnswer: null, tldr: ["t"], bodyHtml: "<p>b</p>", faqs: [{ question: "q?", answer: "<p>a</p>" }] };
    expect(textOf({ ...text, ...{ title: "not kept" } } as typeof text)).toEqual(text);
    expect(readText(JSON.parse(JSON.stringify(text)))).toEqual(text);
    expect(readText({ description: "d" })).toBeNull();
    expect(readText({ description: "d", bodyHtml: "<p>b</p>", tldr: [1, "x"], faqs: [{ question: "q" }] })).toEqual({ description: "d", shortAnswer: null, tldr: ["x"], bodyHtml: "<p>b</p>", faqs: [] });
  });
});
