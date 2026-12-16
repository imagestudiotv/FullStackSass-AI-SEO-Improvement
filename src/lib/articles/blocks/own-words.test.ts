import { describe, expect, it } from "vitest";

import { figuresFrom, ownWordsProblem, type OwnWords } from "./own-words";

/** A made-up business: what a text may say about it (own-words.ts). */
const own = (statements: string[], language = "English"): OwnWords => ({ offers: [], statements, seller: null, voice: null, language });

describe("figures are the source's own", () => {
  it.each([
    ["Films from €1,900", "Full-day films from €1,900", true],
    ["Films: €1,900", "Full-day films from €1,900", false],
    ["$83 – $1,670", "Transfers cost from $83 to $1,670", true],
    ["$1,670", "Transfers cost from $83 to $1,670", false],
    ["85 lei/kg", "Platou mixt, 85 lei/kg", true],
    ["85 lei", "Platou mixt, 85 lei/kg", false],
    ["Für 6 Personen, ab 180 €", "Platte für 6 Personen, ab 180 €", true],
    ["180 € for 6 kg", "180 € for 6 people", false],
    ["20% off", "20 % off in June", true],
    ["20 years", "20 % off", false],
    ["180 lei", "180 €", false],
  ])("%s from: %s", (text, source, expected) => {
    expect(figuresFrom(text, source)).toBe(expected);
  });
});

describe("a claim needs one own sentence that makes it", () => {
  it.each([
    ["Free delivery for every order", ["A free first call.", "Delivery costs 20 lei."], "English", "claim"],
    ["Free delivery in the city", ["Free delivery in the city."], "English", null],
    ["Delivery to your door", ["We do not offer delivery."], "English", "claim"],
    ["A discount on every film", ["A discount of 10% for returning clients."], "English", "claim"],
    ["Envío gratis hoy", ["Platos para fiestas"], "Spanish", "claim"],
    ["Offre limitée, livraison offerte", ["Plateaux pour fêtes"], "French", "claim"],
    ["Spedizione in giornata", ["Vassoi per feste"], "Italian", "claim"],
    ["Gratislieferung nur heute", ["Platten für Feiern"], "German", "claim"],
    ["Últimas vagas para o Natal", ["Travessas para festas"], "Portuguese", "claim"],
    ["Gratis bezorging met Kerst", ["Schalen voor feesten"], "Dutch", "claim"],
    ["Darmowa dostawa na Święta", ["Półmiski na przyjęcia"], "Polish", "claim"],
    ["Livrăm doar azi, stoc limitat", ["Platouri pentru petreceri"], "Romanian", "claim"],
    ["Platouri pentru petreceri", ["Platouri pentru petreceri"], "Romanian", null],
  ])("%s", (text, statements, language, problem) => {
    expect(ownWordsProblem(text, own(statements, language))).toBe(problem);
  });
});
