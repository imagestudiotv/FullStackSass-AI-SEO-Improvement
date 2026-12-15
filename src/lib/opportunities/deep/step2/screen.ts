import * as cheerio from "cheerio";

/** What a visitor reads first on the homepage. Pure: from its HTML. */
export type FirstScreen = {
  headline: string | null;
  /** The words right after the headline. */
  under: string;
  /** Headline, the words around it and the buttons: about what fits on a screen. */
  first: string;
  /** Everything on the page, the menu included. */
  all: string;
};

const FIRST_WORDS = 90;
/** Never shown as the headline; its words still count as said, which keeps the rule quiet. */
const HIDDEN = "[hidden], [aria-hidden=true], [style*='display:none'], [style*='display: none']";
const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function firstScreen(html: string): FirstScreen {
  const $ = cheerio.load(html);
  $("script, style, noscript, template, svg").remove();
  $("[class*=skip-link], [class*=screen-reader], [class*=sr-only], [class*=cookie], [id*=cookie], [class*=consent], [id*=consent], dialog, [role=dialog]")
    .not("html, body")
    .remove();
  $("body *").append(" ");
  // The words of the pictures count too: a hero is often a picture with its text in the alt.
  $("img[alt]").each((_, element) => void $(element).after(` ${$(element).attr("alt") ?? ""} `));
  const all = clean($("body").text());
  const body = $("body").clone();
  body.find("nav, [role=navigation], footer, [role=contentinfo]").remove();
  const heading = [...body.find("h1").toArray(), ...body.find("h2").toArray()].find((element) => clean($(element).text()).length > 1 && $(element).closest(HIDDEN).length === 0);
  const text = clean(body.text());
  const headline = heading ? clean($(heading).text()) : null;
  const at = headline ? Math.max(text.indexOf(headline), 0) : 0;
  const words = (part: string, count: number) => part.split(" ").slice(0, count).join(" ");
  // From a little before the headline (a line above it, a slider) to what fits under it.
  const before = words(text, FIRST_WORDS);
  const under = words(text.slice(at + (headline?.length ?? 0)).trim(), 30);
  return { headline, under, first: `${before} ${headline ?? ""} ${words(text.slice(at), FIRST_WORDS)}`, all };
}
