import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { looksLikeDesignCode } from "@/components/html-block-editor";
import { prepareForDelivery } from "@/lib/articles/delivery";
import { sanitizeHtml } from "@/lib/articles/sanitize";

import { filterBlockStyle } from "./html-block";
import { colorsToHex, convertToHtmlBlock, parseStylesheet } from "./html-block-convert";

const block = (inner: string, style = "") => `<div data-repget-block="html"${style ? ` style="${style}"` : ""}>${inner}</div>`;

describe("filterBlockStyle", () => {
  it("keeps the listed properties and normalises them", () => {
    expect(filterBlockStyle("color: #07142a ; padding:12px 19px;font-family:Inter, 'Segoe UI', sans-serif")).toBe(
      "color:#07142a;padding:12px 19px;font-family:Inter, 'Segoe UI', sans-serif",
    );
    expect(filterBlockStyle("background:linear-gradient(115deg, #e6f3f9, #eef5ff 56%);font:750 clamp(25px, 4.1cqi, 40px)/1.08 Inter")).toBe(
      "background:linear-gradient(115deg, #e6f3f9, #eef5ff 56%);font:750 clamp(25px, 4.1cqi, 40px)/1.08 Inter",
    );
  });

  it("drops what loads, runs, escapes its box or is unknown", () => {
    expect(
      filterBlockStyle(
        "background:url(https://evil.example/x.png);background-image:image-set('x.png' 1x);width:expression(alert(1));color:red\\;x;position:fixed;top:0;z-index:9;transform:translate(9px);behavior:url(x.htc);color:var(--x);content:'x';cursor:pointer",
      ),
    ).toBe("");
    expect(filterBlockStyle("position:relative;color:red!important")).toBe("position:relative;color:red");
  });

  it("keeps the block's own box in place and clips what is inside it", () => {
    expect(filterBlockStyle("margin:-400px 0 0;overflow:visible;padding:8px", { root: true })).toBe("padding:8px;overflow:hidden");
    expect(filterBlockStyle("", { root: true })).toBe("overflow:hidden");
    expect(filterBlockStyle("margin:-4px")).toBe("margin:-4px");
  });
});

describe("the sanitiser and an HTML block", () => {
  it("keeps the block's layout and inline styles", () => {
    const html = block('<aside lang="ro" aria-label="Offer" style="max-width:1040px;margin:28px auto"><div style="display:grid;border-radius:17px"><span style="color:#cbd8eb">x.example</span><p style="margin:0">Text</p><a href="https://x.example/contact/" style="background:#ff6600"><span>Ask</span><span aria-hidden="true">→</span></a></div></aside>');
    const out = sanitizeHtml(html);
    const $ = cheerio.load(out, null, false);
    expect($('[data-repget-block="html"]').attr("style")).toBe("overflow:hidden");
    expect($("aside").attr("style")).toBe("max-width:1040px;margin:28px auto");
    expect($("aside").attr("lang")).toBe("ro");
    expect($("aside > div").attr("style")).toBe("display:grid;border-radius:17px");
    expect($("a").attr("target")).toBe("_blank");
    expect($('span[aria-hidden="true"]').text()).toBe("→");
    // Stable: a second save changes nothing.
    expect(sanitizeHtml(out)).toBe(out);
  });

  it("changes nothing outside a block: boxes unwrapped, no styles, no classes", () => {
    expect(sanitizeHtml('<div style="color:red" class="x"><p style="color:red" class="y">Hi <span style="font-size:40px">there</span></p></div><aside><p>z</p></aside>')).toBe("<p>Hi there</p><p>z</p>");
    expect(sanitizeHtml('<h2 id="a" style="color:red">T</h2><img src="https://x.example/a.png" style="width:1px">')).toBe('<h2 id="a">T</h2><img src="https://x.example/a.png" />');
    // The marker on anything but a <div> is not a block.
    expect(sanitizeHtml('<p data-repget-block="html" style="color:red">x</p>')).toBe("<p>x</p>");
  });

  it("keeps scripts, handlers, sheets and unsafe addresses out of a block", () => {
    const out = sanitizeHtml(
      block('<style>body{display:none}</style><script>alert(1)</script><img src="x" onerror="alert(1)"><img src="data:image/png;base64,AAAA"><a href="javascript:alert(1)" onclick="x()">a</a><iframe src="https://x.example"></iframe><svg><div data-repget-block="html">in svg</div></svg><p>after</p>'),
    );
    expect(out).not.toMatch(/<style|<script|onerror|onclick|javascript:|<iframe|data:image|alert|display:none|in svg/);
    expect(out).toContain("<p>after</p>");
  });

  it("turns a block's headings into paragraphs, so they stay out of the contents list", () => {
    expect(sanitizeHtml(block('<h2 style="font-size:32px">Title</h2>'))).toBe(block('<p style="font-size:32px">Title</p>', "overflow:hidden"));
  });

  it("unwraps a table or code in a block, and does not nest blocks", () => {
    const out = sanitizeHtml(block('<table><tr><td>cell</td></tr></table><code>c</code><div data-repget-block="html" style="color:red">inner</div>'));
    expect(out).toBe(block('cellc<div style="color:red">inner</div>', "overflow:hidden"));
  });

  it("ends the block where its <div> closes", () => {
    const out = sanitizeHtml(`${block('<div style="color:red"><p>in</p></div>')}<div style="color:blue"><p>out</p></div>`);
    expect(out).toBe(`${block('<div style="color:red"><p>in</p></div>', "overflow:hidden")}<p>out</p>`);
  });

  it("is not opened by a marker the parser skipped", () => {
    expect(sanitizeHtml('<svg><div data-repget-block="html"></div></svg><p style="color:red">x</p><div>y</div>')).toBe("<p>x</p>y");
  });
});

describe("parseStylesheet", () => {
  it("reads the outer rules and counts the at-rule ones it skips", () => {
    const { rules, skipped } = parseStylesheet(`
      /* a } comment */ .a, .b > p { color: red; content: "}" }
      @container card (min-width: 610px) { .a { display: grid } .b { gap: 1px } }
      @import url(x.css); .c { margin: 0 }
    `);
    expect(rules.map((rule) => rule.selectors)).toEqual([[".a", ".b > p"], [".c"]]);
    expect(rules[0].declarations).toEqual(["color: red", 'content: "}"']);
    expect(skipped).toBe(2);
  });
});

describe("colorsToHex", () => {
  it("writes rgb() and rgba() as hex, which WordPress keeps", () => {
    expect(colorsToHex("1px solid rgb(7 20 42 / 18%)")).toBe("1px solid #07142a2e");
    expect(colorsToHex("rgba(255, 102, 0, 0.5) rgb(0,0,0)")).toBe("#ff660080 #000000");
  });
});

// A made-up banner, styled the way designers write one: a sheet, classes, variables.
const BANNER = `<!doctype html><html><head><title>Preview</title><style>
html { background: #fff } body { margin: 0; padding: 40px }
.offer { --ink: #07142a; --accent: #ff6600; container-type: inline-size; max-width: 1040px; margin: 28px auto; color: var(--ink) }
.offer * { box-sizing: border-box }
.offer .card { display: grid; border-radius: 17px; background: #fff }
.offer .title { margin: 0; font: 750 clamp(25px, 4cqi, 40px)/1.1 Inter, "Segoe UI", sans-serif }
.offer .title::after { content: ""; display: block; height: 4px; background: cyan }
.offer .card::before { content: ""; position: absolute; width: 470px; border: 1px solid #42def3 }
.offer *::before { box-sizing: border-box }
.offer a.action { background: var(--accent); color: var(--ink, black); text-decoration: none; border-left: 1px solid rgb(7 20 42 / 18%) }
.offer a.action:hover { background: #ff8532 }
.title { color: red; margin: 9px }
@container (min-width: 610px) { .offer .card { grid-template-columns: 35% 1fr } }
</style></head><body><main>
<aside class="offer" lang="en" aria-label="Offer"><div class="card">
  <span class="logo"><img src="data:image/webp;base64,UklGRg==" alt="Logo"></span>
  <h2 class="title" style="letter-spacing:-.04em">What would a site cost?</h2>
  <a class="action" href="https://studio.example/contact/"><span>Ask for a quote</span></a>
</div></aside>
<div class="tools"><button type="button">Copy the code</button><span role="status"></span></div>
<textarea>&lt;style&gt;...</textarea>
<script>document.body.dataset.x = 1</script>
</main></body></html>`;

describe("convertToHtmlBlock", () => {
  const { html, droppedRules } = convertToHtmlBlock(BANNER);
  const $ = cheerio.load(html, null, false);

  it("puts each rule's declarations on its elements, variables resolved", () => {
    expect($('[data-repget-block="html"]').length).toBe(1);
    // .offer * styles what is inside the aside, not the aside.
    expect($("aside").attr("style")).toBe("container-type:inline-size;max-width:1040px;margin:28px auto;color:#07142a");
    expect($("aside > div").attr("style")).toBe("box-sizing:border-box;display:grid;border-radius:17px;background:#fff");
    expect($("a").attr("style")).toBe("box-sizing:border-box;background:#ff6600;color:#07142a;text-decoration:none;border-left:1px solid #07142a2e");
  });

  it("orders by specificity, the element's own style last, and makes the heading a paragraph", () => {
    const title = $("p").filter((_, el) => $(el).text() === "What would a site cost?");
    // .title comes later but is less specific than .offer .title: its margin loses, its colour (not set there) stays.
    expect(title.attr("style")).toBe("box-sizing:border-box;color:red;margin:0;font:750 clamp(25px, 4cqi, 40px)/1.1 Inter, \"Segoe UI\", sans-serif;letter-spacing:-.04em");
  });

  it("leaves out the page, its furniture and what only a sheet can do, and says how many rules", () => {
    expect(html).not.toMatch(/Copy the code|<textarea|<script|<style|<button|class=|dataset|padding:40px|#ff8532|470px|35%/);
    // :hover, the absolutely placed ::before and the @container rule.
    expect(droppedRules).toBe(3);
    // An embedded picture has no address the sanitiser keeps; it is not left broken.
    expect($("img").length).toBe(0);
    expect($("span[role]").length).toBe(0);
  });

  it("makes a ::after decoration a real element in its place", () => {
    expect(html).toContain('What would a site cost?<span aria-hidden="true" style="display:block;height:4px;background:cyan"></span></p>');
  });

  it("gives what a save keeps, and an edit of a block stays one block", () => {
    expect(sanitizeHtml(html)).toBe(html);
    expect(convertToHtmlBlock(html).html).toBe(html);
  });

  it("gives nothing for code with nothing to show", () => {
    expect(convertToHtmlBlock("<style>.a{color:red}</style><div class='a'></div><script>x</script>").html).toBe("");
  });
});

describe("delivery", () => {
  it("keeps a block picture's own size, and still sizes the article's pictures", () => {
    const body = `<p>Intro</p><img src="https://x.example/a.png">${block('<img src="https://x.example/logo.webp" style="display:block;width:168px">')}`;
    const $ = cheerio.load(prepareForDelivery(body, { poweredBy: false }), null, false);
    expect($('img[src$="a.png"]').attr("style")).toBe("max-width:100%;height:auto");
    expect($('img[src$="logo.webp"]').attr("style")).toBe("display:block;width:168px");
  });
});

describe("looksLikeDesignCode", () => {
  it("opens the block dialog for a page or styled markup, not for words or plain tags", () => {
    expect(looksLikeDesignCode(BANNER)).toBe(true);
    expect(looksLikeDesignCode('<style>.a{}</style><aside class="a">x</aside>')).toBe(true);
    expect(looksLikeDesignCode('<div class="x"><p>x</p></div>')).toBe(true);
    expect(looksLikeDesignCode("Use the <style> tag for CSS.")).toBe(false);
    expect(looksLikeDesignCode("<p>Just a paragraph</p>")).toBe(false);
    expect(looksLikeDesignCode("plain words")).toBe(false);
  });
});
