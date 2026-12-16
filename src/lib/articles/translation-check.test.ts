import { describe, expect, it } from "vitest";

import { checkTranslatedBody, checkTranslatedFields, type TranslationContext } from "./translation-check";

const context = (from: string, to: string): TranslationContext => ({ from, to, siteHosts: new Set(["shop.example"]), names: ["Brightframe Studio"] });
const codes = (from: string, to: string, source: string, target: string) =>
  checkTranslatedBody(`<p>${source}</p>`, `<p>${target}</p>`, context(from, to)).map((problem) => `${problem.severity}:${problem.code}`);

describe("a translated text next to its original", () => {
  it.each([
    ["Italian", "The package costs €1,900.50 for 6 guests.", "Il pacchetto costa 1.900,50 € per 6 ospiti."],
    ["Spanish", "We open at 3 pm on December 20, 2026.", "Abrimos a las 15:00 el 20 de diciembre de 2026."],
    ["German", "Delivery within 14 days, from €20.", "Lieferung innerhalb von 2 Wochen, ab 20 €."],
    ["Romanian", "The platter for six costs from 180 lei, for 20,000 visitors on 12/20/2026.", "Platoul pentru șase costă de la 180 lei, pentru 20.000 de vizitatori pe 20.12.2026."],
    ["French", "Save 10-20% between May 5-7, up to 1,200 m².", "Économisez de 10 à 20 % du 5 au 7 mai, jusqu'à 1 200 m²."],
    ["Italian", "In the 1990s it cost £20 and 2,000 clients came.", "Negli anni '90 costava 20 sterline e vennero 2000 clienti."],
    ["Spanish", "A market worth $2 billion.", "Un mercado de 2 mil millones de dólares."],
    ["German", "Don't forget: it is not included.", "Denken Sie daran: Es ist nicht enthalten."],
  ])("has nothing to report when %s only writes it its own way: %s", (to, source, target) => {
    expect(codes("English", to, source, target)).toEqual([]);
  });

  it.each([
    ["wrong:amount_changed", "It costs €180.", "Costa 108 €."],
    ["wrong:currency_changed", "It costs €100.", "Costa 100 $."],
    ["wrong:amount_changed", "It costs €100.", "Costa 110 $."],
    ["wrong:percent_changed", "Save 20%.", "Risparmi il 30%."],
    ["wrong:date_changed", "On December 20.", "Il 21 dicembre."],
    ["wrong:date_changed", "On December 20.", "Il 20 novembre."],
    ["wrong:quantity_changed", "For 8 people.", "Per 6 persone."],
    ["wrong:unit_changed", "A 5 km walk.", "Una passeggiata di 5 miglia."],
    ["wrong:number_changed", "We open in 2026.", "Apriamo nel 2025."],
    ["doubt:value_missing", "It costs €45 for the day.", "Costa poco per la giornata."],
    ["doubt:value_added", "It has the steps you need.", "Ha i 45 passaggi che ti servono."],
    ["doubt:from_lost", "From €180 per platter.", "180 € a vassoio."],
    ["doubt:name_changed", "Brightframe Studio works here.", "Lo Studio Cornice lavora qui."],
    ["doubt:negation_lost", "Delivery is not part of the price.", "La consegna fa parte del prezzo."],
    ["doubt:untranslated", "We film weddings on the lake for you.", "We film weddings on the lake for you."],
    ["doubt:text_missing", "We film weddings on the lake.", ""],
  ])("reports %s: %s", (code, source, target) => {
    expect(codes("English", "Italian", source, target)).toEqual([code]);
  });

  it("compares each block with its own, and says where", () => {
    const source = '<h2>Prices</h2><ul><li>Small: €20</li><li>Large: €30, see <a href="/large">the page</a></li></ul><p>Call us.</p>';
    const same = '<h2>Prezzi</h2><ul><li>Piccolo: 20 €</li><li>Grande: 30 €, vedi <a href="https://www.shop.example/large/">la pagina</a></li></ul><p>Chiamaci.</p>';
    expect(checkTranslatedBody(source, same, context("English", "Italian"))).toEqual([]);
    const swapped = '<h2>Prezzi</h2><ul><li>Piccolo: 30 €</li><li>Grande: 20 €</li></ul><p>Chiamaci, vedi <a href="/large">la pagina</a>.</p>';
    expect(checkTranslatedBody(source, swapped, context("English", "Italian")).map((problem) => [problem.code, problem.excerpt])).toEqual([
      ["amount_changed", "Piccolo: 30 €"],
      ["amount_changed", "Grande: 20 €"],
      ["link_moved", "Grande: 20 €"],
      ["link_moved", "Chiamaci, vedi la pagina."],
    ]);
  });

  it("lets the search description say less, never something else", () => {
    const fields = (title: string, metaDescription: string) => ({ title, metaDescription, imageAlt: null });
    const source = fields("Platters for 8 people", "Platters from €180, delivered in 24 hours.");
    const check = (title: string, meta: string) => checkTranslatedFields(source, fields(title, meta), context("English", "Italian")).map((problem) => [problem.field, problem.code]);
    expect(check("Vassoi per 8 persone", "Vassoi da 180 €.")).toEqual([]);
    expect(check("Vassoi per 6 persone", "Vassoi da 150 €, in 24 ore.")).toEqual([["title", "quantity_changed"], ["meta", "amount_changed"]]);
  });
});
