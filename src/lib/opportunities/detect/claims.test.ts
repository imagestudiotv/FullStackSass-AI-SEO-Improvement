import { describe, expect, it } from "vitest";

import { readPage } from "../deep/page";
import type { DeepSite } from "../deep/rules";
import { homepageWords, readHomepage } from "./homepage";
import { detectFindings, homepageLacksQuestions, type SiteSnapshot } from "./rules";
import { mentionsBooking, mentionsQuestions, mentionsReviews } from "./words";

/** What the live test of 15 Dec 2026 got wrong on customers' websites, rebuilt as small made-up pages. */

const URL_ = "https://example.test/";
const FILL = `<p>${"We help people every day with care and attention to detail. ".repeat(15)}</p>`;
const page = (body: string) => `<!doctype html><html lang="ro"><head><meta name="viewport" content="width=device-width"></head><body>${FILL}${body}</body></html>`;

function kinds(html: string, overrides: Partial<SiteSnapshot> = {}): string[] {
  return detectFindings({ ...base(html), ...overrides }).map((finding) => finding.kind);
}

const deep = (...bodies: string[]) => ({ pages: [page(""), ...bodies.map(page)].map((html, index) => readPage(html, index === 0 ? URL_ : `${URL_}p${index}`)), complete: true }) as DeepSite;

describe("words with accents", () => {
  it("are found at the start and the end of a word, with and without the accents", () => {
    for (const text of ["Întrebări frecvente", "INTREBARI FRECVENTE", "| întrebări frecvente |", "Häufige Fragen", "Questions fréquentes"]) expect(mentionsQuestions(text), text).toBe(true);
    for (const text of ["Témoignages", "Reseñas", "Experiențe ale clienților noștri", "Ce spun pacienții", "Păreri"]) expect(mentionsReviews(text), text).toBe(true);
    for (const text of ["Programează", "Rezervă acum", "Réserver"]) expect(mentionsBooking(text), text).toBe(true);
    expect(mentionsReviews("We review your deck and preview the result")).toBe(false);
  });
});

describe("reviews on the homepage", () => {
  it("are seen when a small line, not the heading, names them (live test, 15 Dec)", () => {
    const html = page("<section><div><span>Testimoniale</span><h2>Povești adevărate</h2></div><p>Acum pot să alerg din nou fără durere!</p><p>A. M.</p></section>");
    expect(readHomepage(html, URL_).testimonials).toBe(true);
    expect(kinds(html)).not.toContain("no_testimonials");
  });

  it("are not seen in a link to another page, the menu, or an ordinary sentence", () => {
    for (const body of ['<nav><ul><li>Testimoniale</li></ul></nav><footer><p>Recenzii</p></footer><p><a href="/t">Testimoniale</a></p>', "<p>We review every deck before we give a price, and the reviews by our builders take two days at most.</p>"]) {
      expect(kinds(page(body)), body).toContain("no_testimonials");
    }
  });
});

describe("a way to get in touch", () => {
  const none = page("<h1>Transport</h1>");
  it("is missing only when there is none at all", () => {
    expect(kinds(none)).toContain("no_contact");
    for (const way of [
      '<footer><a href="mailto:contact@example.test">contact@example.test</a></footer>',
      '<footer>Contact: <a href="/cdn-cgi/l/email-protection#1a2b"><span data-cfemail="1a2b">[email&#160;protected]</span></a></footer>',
      "<footer>Contact: contact@example.test</footer>",
      '<footer><a href="/contact">Contact</a></footer>',
      '<footer><a href="/contact-us/">Write to us</a></footer>',
    ]) {
      expect(kinds(page(way)), way).not.toContain("no_contact");
    }
  });

  it("a contact page the homepage does not link to is still worth a word, with the page named", () => {
    const [finding] = detectFindings({ ...base(none), coverage: { read: 12, complete: true, knownUrls: [`${URL_}contact`] } }).filter((item) => item.kind === "no_contact");
    expect(finding.evidence).toMatchObject({ contactPageNotLinkedFromHomepage: `${URL_}contact`, phoneWrittenWithoutLink: false });
  });
});

describe("questions and answers", () => {
  it("on any main page read are enough (live test, 15 Dec)", () => {
    const html = page("<h1>Villas</h1>");
    expect(homepageLacksQuestions(html, URL_)).toBe(true);
    expect(kinds(html)).toContain("no_faq");
    expect(kinds(html, { deep: deep("<h1>About</h1>") })).toContain("no_faq");
    expect(kinds(html, { deep: deep("<h1>About</h1>", "<h2>FAQs</h2><h3>Are there villas for sale?</h3>") })).not.toContain("no_faq");
    expect(kinds(html, { deep: deep("<h3>Întrebări frecvente</h3><p>Da.</p>") })).not.toContain("no_faq");
  });

  it("says how many pages were read, and needs no other page when the homepage has them", () => {
    const [finding] = detectFindings({ ...base(page("<h1>Villas</h1>")), deep: deep("<p>a</p>", "<p>b</p>") }).filter((item) => item.kind === "no_faq");
    expect(finding.evidence).toMatchObject({ otherPagesRead: 2 });
    expect(homepageLacksQuestions(page("<h2>Întrebări frecvente</h2>"), URL_)).toBe(false);
    expect(homepageLacksQuestions(null, URL_)).toBe(false);
  });
});

describe("the homepage's words for the AI step", () => {
  it("keep the menu and the footer, no code, and the end of a long page", () => {
    const words = homepageWords(`<html><body><header><a>Home</a><a>About</a></header><script>var secret=1</script><p>${"word ".repeat(4000)}</p><footer><b>Contact</b><i>contact@example.test</i></footer></body></html>`);
    expect(words.startsWith("Home About word")).toBe(true);
    expect(words.endsWith("Contact contact@example.test")).toBe(true);
    expect(words).not.toContain("secret");
    expect(words.length).toBeLessThan(8600);
  });
});

function base(html: string): SiteSnapshot {
  return {
    homepageUrl: URL_,
    homepageHtml: html,
    website: { industry: null, description: null, country: null, language: "ro", siteLanguages: [], services: [], blogUrl: null },
    pages: [],
    posts: [],
    sitemap: [],
    coverage: { read: 12, complete: true, knownUrls: [] },
    pageSpeed: null,
    mobileRender: null,
    now: new Date("2026-12-15T00:00:00Z"),
  };
}
