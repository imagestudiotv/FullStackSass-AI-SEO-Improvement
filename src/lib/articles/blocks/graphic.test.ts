import { writeFile } from "node:fs/promises";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { barLengths, graphicAlt, groundGraphic, magnitude, numbersIn, type GraphicCandidate } from "./graphic";
import { GRAPHIC_HEIGHT, GRAPHIC_WIDTH, renderGraphicPng } from "./graphic-image";
import { blockPalette } from "./look";

// A made-up car service's facts sheet, in sheet order.
const facts = [
  "Airport transfers cost from $83 to $1,670 depending on the vehicle.",
  "An extra stop is charged $25.",
  "A child or booster seat costs $20.",
  "The Pearson Airport fee of $17.25 is added to airport pickups.",
  "Booking: choose your vehicle, confirm the pickup time, then pay online.",
  "Family-run since 2004.",
];

const rates: GraphicCandidate = {
  title: "Airport transfer rates and fees",
  kind: "bars",
  items: [
    { label: "Transfer rate", value: "$83 – $1,670", fact: 0 },
    { label: "Extra stop", value: "$25", fact: 1 },
    { label: "Child or booster seat", value: "$20", fact: 2 },
    { label: "Pearson Airport fee", value: "$17.25", fact: 3 },
  ],
};

describe("the graphic only shows the facts' own numbers", () => {
  it("keeps values written in their facts, dash and spacing aside", () => {
    const spec = groundGraphic(rates, facts);
    expect(spec?.items.map((item) => item.value)).toEqual(["$83 – $1,670", "$25", "$20", "$17.25"]);
    // Every number shown is in the facts.
    const shown = [spec!.title, ...spec!.items.flatMap((item) => [item.label, item.value ?? ""])].flatMap(numbersIn);
    const known = new Set(facts.flatMap(numbersIn));
    expect(shown.every((n) => known.has(n))).toBe(true);
  });

  it.each([
    ["a changed price", { ...rates, items: rates.items.map((item, i) => (i === 1 ? { ...item, value: "$26" } : item)) }],
    ["a value from another fact", { ...rates, items: rates.items.map((item, i) => (i === 1 ? { ...item, value: "$20" } : item)) }],
    ["a number in a label", { ...rates, items: rates.items.map((item, i) => (i === 2 ? { ...item, label: "Seat for 2 children" } : item)) }],
    ["a number in the title", { ...rates, title: "Our 2027 airport rates" }],
    ["a number that is part of a fact's number", { ...rates, items: rates.items.map((item, i) => (i === 3 ? { ...item, value: "$17" } : item)) }],
    ["a fact that does not exist", { ...rates, items: rates.items.map((item, i) => (i === 0 ? { ...item, fact: 9 } : item)) }],
    ["a bar without a number", { ...rates, items: rates.items.map((item, i) => (i === 0 ? { ...item, value: null } : item)) }],
    ["too few rows", { ...rates, items: rates.items.slice(0, 1) }],
    ["an unknown kind", { ...rates, kind: "pie" }],
  ])("drops the whole graphic for %s", (_case, candidate) => {
    expect(groundGraphic(candidate as GraphicCandidate, facts)).toBeNull();
  });

  it("gives no graphic without facts or without a choice", () => {
    expect(groundGraphic(rates, [])).toBeNull();
    expect(groundGraphic(null, facts)).toBeNull();
  });

  it("keeps steps that say what their fact says, and drops invented ones", () => {
    const steps: GraphicCandidate = {
      title: "How booking works",
      kind: "steps",
      items: [
        { label: "Choose your vehicle", value: null, fact: 4 },
        { label: "Confirm the pickup time", value: null, fact: 4 },
        { label: "Pay online", value: null, fact: 4 },
      ],
    };
    expect(groundGraphic(steps, facts)?.items).toHaveLength(3);
    const invented = { ...steps, items: [...steps.items.slice(0, 2), { label: "Receive a complimentary champagne bottle", value: null, fact: 4 }] };
    expect(groundGraphic(invented, facts)).toBeNull();
  });

  it("sizes bars only when the values share a unit", () => {
    expect(magnitude("$83 – $1,670")).toBe(1670);
    expect(magnitude("€1.900")).toBe(1900);
    expect(magnitude("17,25 €")).toBe(17.25);
    const spec = groundGraphic(rates, facts)!;
    expect(barLengths(spec.items)[0]).toBe(1);
    expect(barLengths(spec.items)[3]).toBeCloseTo(17.25 / 1670);
    expect(barLengths([{ label: "Price", value: "$25" }, { label: "Time", value: "45 minutes" }])).toEqual([1, 1]);
  });

  it("describes every row in the alt text", () => {
    expect(graphicAlt(groundGraphic(rates, facts)!)).toBe(
      "Airport transfer rates and fees. Transfer rate: $83 – $1,670; Extra stop: $25; Child or booster seat: $20; Pearson Airport fee: $17.25",
    );
  });
});

describe("the graphic picture", () => {
  it("renders a 1280 x 720 PNG with and without a header picture and a logo", async () => {
    const spec = groundGraphic(rates, facts)!;
    const header = await sharp({ create: { width: GRAPHIC_WIDTH, height: 250, channels: 3, background: "#6b5b45" } }).jpeg().toBuffer();
    const logo = await sharp({ create: { width: 160, height: 48, channels: 4, background: "#111111" } }).png().toBuffer();
    const plain = await renderGraphicPng(spec, { palette: blockPalette(null), header: null, logo: null });
    const branded = await renderGraphicPng(spec, { palette: blockPalette("#c2a477"), header, logo: { data: logo, width: 160, height: 48 } });
    for (const png of [plain, branded]) {
      const meta = await sharp(png).metadata();
      expect(meta.format).toBe("png");
      expect([meta.width, meta.height]).toEqual([GRAPHIC_WIDTH, GRAPHIC_HEIGHT]);
      // Typeset text and shapes, not a blank canvas; well under the 8 MB upload limit.
      expect(png.length).toBeGreaterThan(15_000);
      expect(png.length).toBeLessThan(1_500_000);
    }
    // The brand colour is drawn: the top-left of the plain header is the neutral accent.
    const { data } = await sharp(plain).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([0x47, 0x55, 0x69]);
    if (process.env.GRAPHIC_PREVIEW_DIR) {
      await writeFile(`${process.env.GRAPHIC_PREVIEW_DIR}/graphic-plain.png`, plain);
      await writeFile(`${process.env.GRAPHIC_PREVIEW_DIR}/graphic-branded.png`, branded);
    }
  });
});
