import { describe, expect, it } from "vitest";

import { parseAmounts, sameMoney } from "./money";

describe("amounts of money in a text", () => {
  it.each([
    ["180 lei", ["180 LEI"]],
    ["180,00 RON", ["180 RON"]],
    ["Platou pentru 6 persoane, de la 180 lei", ["from 180 LEI"]],
    ["€1.900", ["1900 EUR"]],
    ["1,900 EUR", ["1900 EUR"]],
    ["1.234,56 €", ["1234.56 EUR"]],
    ["$25", ["25 $"]],
    ["180-250 lei", ["180 LEI", "250 LEI"]],
    ["de la 180 la 250 de lei", ["from 180 LEI", "250 LEI"]],
    ["Fr. 20", ["20 CHF"]],
    ["180,- zł", ["180 PLN"]],
    ["1\u00a0900\u00a0€", ["1900 EUR"]],
    // Weights, years, telephone numbers, percentages, dates and lengths are not prices.
    ["2,5 kg, din 2024, tel. 0722 123 456, 10% reducere, 6 persoane", []],
    ["Fr. 20.12.2026", []],
    ["UEFA Euro 2024, 20 pounds of flour, 6 ft", []],
  ])("%s", (text, expected) => {
    expect(parseAmounts(text).map((amount) => `${amount.from ? "from " : ""}${amount.value} ${amount.currency}`)).toEqual(expected);
  });

  it("knows which signs stand for the same currency", () => {
    const [lei, ron, eur, dollar, cad, usd] = ["180 lei", "180 RON", "180 €", "$180", "180 CAD", "180 USD"].map((text) => parseAmounts(text)[0]);
    expect([sameMoney(lei, ron), sameMoney(lei, eur), sameMoney(dollar, cad), sameMoney(cad, usd)]).toEqual([true, false, true, false]);
  });
});
