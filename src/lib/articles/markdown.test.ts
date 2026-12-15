import { describe, expect, it } from "vitest";

import { htmlToMarkdown, markdownImage, markdownText } from "./markdown";

describe("htmlToMarkdown", () => {
  it("writes headings, paragraphs, emphasis and links", () => {
    expect(
      htmlToMarkdown('<h2 id="a"><strong>Why it matters</strong></h2><p>A <strong>bold </strong>word, an <em>italic</em> one and <a href="https://example.com/a_(b)">a link</a>.</p><h3>Next</h3><p>One<br>two</p>'),
    ).toBe("## Why it matters\n\nA **bold** word, an *italic* one and [a link](https://example.com/a_%28b%29).\n\n### Next\n\nOne  \ntwo");
  });

  it("writes nested and numbered lists", () => {
    expect(htmlToMarkdown("<ul><li>One<ul><li>Inner</li></ul></li><li><p>Two</p></li></ul><ol><li>First</li><li>Second<ul><li>Deep</li></ul></li></ol>")).toBe(
      "- One\n  - Inner\n- Two\n\n1. First\n2. Second\n   - Deep",
    );
  });

  it("separates the paragraphs of a list item", () => {
    expect(htmlToMarkdown("<ul><li><p>One</p><p>More</p></li><li>Two</li></ul>")).toBe("- One\n\n  More\n\n- Two");
  });

  it("writes a table with its header, and escapes the column mark", () => {
    expect(htmlToMarkdown("<table><thead><tr><th>Plan</th><th>Price</th></tr></thead><tbody><tr><td>A | B</td><td><strong>10</strong><br>a month</td></tr><tr><td>C</td></tr></tbody></table>")).toBe(
      "| Plan | Price |\n| --- | --- |\n| A \\| B | **10** a month |\n| C |  |",
    );
  });

  it("writes quotes, rules, pictures and code", () => {
    expect(htmlToMarkdown('<blockquote><p>Said</p><p>Twice</p></blockquote><hr><p><img src="https://cdn.example.com/a b.png" alt="A [b]"></p><p>Use <code>a`b</code></p><pre><code>x = 1\n  y</code></pre>')).toBe(
      "> Said\n>\n> Twice\n\n---\n\n![A \\[b\\]](https://cdn.example.com/a%20b.png)\n\nUse ``a`b``\n\n```\nx = 1\n  y\n```",
    );
  });

  it("escapes text that would become formatting, and leaves ordinary text alone", () => {
    expect(htmlToMarkdown("<p>5 * 3, snake_case, _x_, 1 &lt; 2 and [a]</p><p># no heading</p><p>2026. A year</p><p>- no list</p><p>AT&amp;T, well-known, €10 + VAT!</p>")).toBe(
      "5 \\* 3, snake_case, \\_x\\_, 1 \\< 2 and \\[a\\]\n\n\\# no heading\n\n2026\\. A year\n\n\\- no list\n\nAT&T, well-known, €10 + VAT!",
    );
  });

  it("keeps the words and links of RepGet's own blocks, without HTML", () => {
    const markdown = htmlToMarkdown('<p>Before</p><aside data-repget-block="banner" aria-label="Ad"><div style="color:#111111"><p><strong>Book a tour</strong></p><a href="https://example.com/book"><span>Book now</span></a></div></aside><p>After</p>');
    expect(markdown).toBe("Before\n\n**Book a tour**\n\n[Book now](https://example.com/book)\n\nAfter");
  });

  it("drops scripts and unsafe links", () => {
    const markdown = htmlToMarkdown('<p>Safe<script>alert(1)</script> <a href="javascript:alert(1)">word</a></p>');
    expect(markdown).toBe("Safe word");
  });
});

describe("markdownText and markdownImage", () => {
  it("keep a title on one line and refuse an address that is not http(s)", () => {
    expect(markdownText(" A *new*\n plan ")).toBe("A \\*new\\* plan");
    expect(markdownImage("data:image/png;base64,AA", "x")).toBe("");
    expect(markdownImage(null, null)).toBe("");
    expect(markdownImage("https://cdn.example.com/a.png", null)).toBe("![](https://cdn.example.com/a.png)");
  });
});
