import { describe, expect, it } from "vitest";

import { intentFromWords, wordIntents } from "./intent-words";

/*
  Realistic keywords in the five languages, by what the person searching
  wants (lib/keywords/intent-words.ts). The QA site of 2026-11-29 had all ten
  labelled "Commercial".
*/
describe("intentFromWords", () => {
  it.each([
    // English
    ["how to choose a wedding photographer", "English", "informational"],
    ["why is my photo blurry", "English", "informational"],
    ["what is direct response marketing", "English", "informational"],
    ["marketing portfolio examples", "English", "informational"],
    ["product photography ideas", "English", "informational"],
    ["best marketing consultants", "English", "commercial"],
    ["canon vs nikon", "English", "commercial"],
    ["wedding photographer prices", "English", "commercial"],
    ["how much does a wedding photographer cost", "English", "commercial"],
    ["seo agency reviews", "English", "commercial"],
    ["book a photo studio", "English", "transactional"],
    ["hire marketing consultant", "English", "transactional"],
    ["photo studio rental", "English", "transactional"],
    ["photographer near me", "English", "transactional"],
    // Italian
    ["come scegliere un fotografo per matrimonio", "Italian", "informational"],
    ["perché le foto sono sfocate", "Italian", "informational"],
    ["idee servizio fotografico", "Italian", "informational"],
    ["migliori fotografi milano", "Italian", "commercial"],
    ["prezzi servizio fotografico matrimonio", "Italian", "commercial"],
    ["quanto costa un fotografo", "Italian", "commercial"],
    ["prenota studio fotografico", "Italian", "transactional"],
    ["noleggio studio fotografico milano", "Italian", "transactional"],
    ["preventivo video aziendale", "Italian", "transactional"],
    // Spanish
    ["cómo hacer fotos de producto", "Spanish", "informational"],
    ["qué es el marketing de contenidos", "Spanish", "informational"],
    ["mejores fotógrafos de bodas", "Spanish", "commercial"],
    ["precio sesión de fotos", "Spanish", "commercial"],
    ["reservar estudio de fotografía", "Spanish", "transactional"],
    ["alquiler estudio fotográfico madrid", "Spanish", "transactional"],
    // French
    ["comment choisir son photographe", "French", "informational"],
    ["pourquoi faire un shooting photo", "French", "informational"],
    ["meilleur photographe mariage paris", "French", "commercial"],
    ["prix shooting photo", "French", "commercial"],
    ["réserver un studio photo", "French", "transactional"],
    ["location studio photo", "French", "transactional"],
    // German
    ["wie finde ich einen hochzeitsfotografen", "German", "informational"],
    ["was ist content marketing", "German", "informational"],
    ["beste fotografen berlin", "German", "commercial"],
    ["fotoshooting kosten", "German", "commercial"],
    ["fotostudio mieten", "German", "transactional"],
    ["fotograf buchen", "German", "transactional"],
  ])("%s (%s) -> %s", (keyword, language, intent) => {
    expect(intentFromWords(keyword, language)).toBe(intent);
  });

  it.each([
    // Nothing in the words says it: the model decides.
    ["marketing consultants", "English"],
    ["direct response marketing", "English"],
    ["studio fotografico", "Italian"],
    ["fotógrafo de bodas", "Spanish"],
    ["photographe mariage", "French"],
    ["hochzeitsfotograf", "German"],
    // "location" is a place in English, a rental only in French.
    ["location photography", "English"],
    // "come" is Italian for "how", not an English word to read.
    ["come together photo", "English"],
  ])("%s (%s) -> no label from the words", (keyword, language) => {
    expect(intentFromWords(keyword, language)).toBeNull();
  });

  it("reads English keywords on a site in another language", () => {
    expect(intentFromWords("how to light a product photo", "Italian")).toBe("informational");
    expect(intentFromWords("best photo studio", "German")).toBe("commercial");
  });

  it("returns only the keywords it could label", () => {
    expect([...wordIntents(["best seo company", "seo company", "how to do seo"], "English")]).toEqual([
      ["best seo company", "commercial"],
      ["how to do seo", "informational"],
    ]);
  });
});
