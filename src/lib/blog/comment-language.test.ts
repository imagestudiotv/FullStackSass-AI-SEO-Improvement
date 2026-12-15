import { describe, expect, it } from "vitest";

import { languageSignals, looksEnglish } from "./comment-language";

/**
 * The team's comments must be English (live test, 15 Dec: two posts showed
 * them in Spanish, French, Romanian and German). The check is a word count;
 * these are the kinds of comment the team writes.
 */

const ENGLISH = [
  "Putting the answer in the first two lines is the part most of our own drafts get wrong.",
  "Would a short answer this direct work for a service page too, or only for articles like this one?",
  "Keeping the answer under 400 characters is the step I would start with on our own studio pages.",
  "The point about Google AI Overviews quoting the first paragraph is what we see on client sites too.",
  "I would start with the FAQ section: it is the cheapest change and the one search engines pick up first.",
  // A foreign name or word inside English is still English.
  "We built the Café Lumière site this way, and the menu page is still the one people find first.",
];

const OTHER = {
  es: "Lo que más me llama la atención es poner la respuesta en las dos primeras líneas, algo que muchas webs olvidan.",
  fr: "Ce que je retiens surtout, c'est de mettre la réponse dans les deux premières lignes de la page.",
  it: "Mettere la risposta nelle prime righe è la parte che anche noi dimentichiamo più spesso nelle bozze.",
  de: "Die Antwort in die ersten zwei Zeilen zu setzen ist genau das, was wir bei Kunden am häufigsten sehen.",
  ro: "Partea cu răspunsul pus în primele rânduri este cea pe care o uităm cel mai des în ciornele noastre.",
};

describe("looksEnglish", () => {
  it.each(ENGLISH)("passes an English comment: %s", (text) => {
    expect(looksEnglish(text)).toBe(true);
  });

  it.each(Object.entries(OTHER))("refuses a comment in %s", (_locale, text) => {
    expect(looksEnglish(text)).toBe(false);
  });

  it("refuses text with no English words at all", () => {
    expect(looksEnglish("SEO, GEO, AI: 2026.")).toBe(false);
  });

  it("does not let a word the languages share decide (a, in, an, will, come, per, plus)", () => {
    expect(languageSignals("a in an will come per plus")).toEqual({ english: 0, foreign: 0, accents: 0 });
  });

  it("counts curly apostrophes like straight ones", () => {
    expect(languageSignals("C’est la réponse").foreign).toBeGreaterThanOrEqual(2);
  });
});
