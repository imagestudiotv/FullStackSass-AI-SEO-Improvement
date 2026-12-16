import { describe, expect, it } from "vitest";

import { personsIn, voicePlanFor } from "./voice-plan";

describe("personsIn", () => {
  it.each([
    ["English", "I recommend the small platter.", "We recommend our small platter.", "Type I diabetes. The US menu. “We love it,” says a guest. How do I choose?"],
    ["Spanish", "Yo recomiendo mi bandeja.", "Nosotros ofrecemos nuestra bandeja.", "Cada tramo pesa 200 gramos. ¿Cuál es mi bandeja?"],
    ["French", "J'ai préparé mes plats, je conseille le petit.", "Nous préparons nos plats.", "Le jour J, le service est prêt. « Nous adorons », dit un client."],
    ["Italian", "Io preferisco il mio vassoio.", "Noi offriamo il nostro vassoio, lo consigliamo.", "Un richiamo e un consiglio. I vassoi sono freschi."],
    ["German", "Ich empfehle meine Platte.", "Wir empfehlen unsere Platte.", "Die Platte reicht für sechs Personen. „Wir lieben sie“, sagt ein Gast."],
    ["Portuguese", "Eu recomendo a minha travessa.", "Nós oferecemos a nossa travessa.", "Faça dois nós na fita."],
    ["Dutch", "Ik raad mijn schotel aan.", "Wij raden onze schotel aan.", "Neem twee ons vlees per persoon."],
    ["Polish", "Polecam moje półmiski.", "Polecamy nasze półmiski, przygotowujemy je rano.", "Typowe problemy i systemy."],
    ["Romanian", "Recomand platoul meu.", "Vă recomandăm platourile noastre.", "Produse noi pentru 6 persoane. „Noi am fost mulțumiți”, spune un client."],
  ])("%s: tells I, we and neither apart", (language, i, we, neither) => {
    expect(personsIn(i, language)).toEqual({ i: expect.any(Number), we: 0 });
    expect(personsIn(i, language).i).toBeGreaterThan(0);
    expect(personsIn(we, language)).toEqual({ i: 0, we: expect.any(Number) });
    expect(personsIn(we, language).we).toBeGreaterThan(0);
    expect(personsIn(neither, language)).toEqual({ i: 0, we: 0 });
  });

  it("counts nothing in a language it has no words for", () => {
    expect(personsIn("We recommend our platter.", "Swedish")).toEqual({ i: 0, we: 0 });
    expect(personsIn("We recommend our platter.", null)).toEqual({ i: 0, we: 0 });
  });
});

describe("voicePlanFor", () => {
  const single = [{ text: "I photograph weddings. My work is calm, and I deliver it in a month." }];
  const team = [{ text: "We photograph weddings. Our work is calm." }];
  it.each([
    ["off is neutral, whatever the posts do", { authorPerspective: false, examples: team }, { person: "neutral", basis: "setting" }],
    ["on, posts by one person", { authorPerspective: true, examples: single, brandName: "Ana Demo" }, { person: "i", basis: "setting" }],
    ["on, a company's name outweighs one person's posts", { authorPerspective: true, examples: single, brandName: "Platouri Demo SRL" }, { person: "we", basis: "setting" }],
    ["on, nothing known", { authorPerspective: true, examples: [], brandName: "Brightframe Studio" }, { person: "we", basis: "setting" }],
    ["on, mixed posts", { authorPerspective: true, examples: [...single, ...team] }, { person: "we", basis: "setting" }],
    ["no setting, the site's own posts decide", { authorPerspective: null, examples: team }, { person: "we", basis: "site_examples" }],
    ["no setting and no posts", { authorPerspective: null, examples: [] }, { person: "neutral", basis: "default" }],
  ])("%s", (_name, input, plan) => {
    expect(voicePlanFor({ language: "English", ...input })).toEqual(plan);
  });
});
