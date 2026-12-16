import type { SearchIntent } from "./score";
import type { BusinessScope } from "./topic-fit";

/**
 * Made-up businesses for the tests of the first articles' subjects
 * (first-topics.test.ts, inngest/functions/research-keywords.first-topic.test.ts).
 * None of them exists; the figures have the shape of real provider data.
 */
type Row = { term: string; volume: number | null; difficulty: number | null; cpc: number | null; intent: SearchIntent | null };
const row = (term: string, volume: number | null, difficulty: number | null, intent: SearchIntent | null, cpc: number | null = null): Row => ({ term, volume, difficulty, intent, cpc });

const scope = (fields: Partial<BusinessScope>): BusinessScope => ({
  brandName: null, industry: null, description: null, audience: null, services: [], market: null, places: [], competitors: [], ...fields,
});

/**
 * A caterer in Cluj. The provider measured 4 of its terms: two dishes it does
 * not sell, one ingredient and a supermarket search.
 */
export const CATERER = {
  scope: scope({
    brandName: "Masa Verde Exemplu",
    industry: "Catering și magazin de delicatese",
    description: "Pregătim platouri și meniuri pentru evenimente în Cluj-Napoca, cu livrare la domiciliu.",
    services: ["Catering pentru nunți și botezuri", "Platouri festive", "Meniuri pentru firme"],
    market: { country: "Romania", area: null, language: "Romanian", servesWidely: false },
  }),
  rows: [
    row("plăcintă", 14800, 10, "informational"),
    row("ciorbă de burtă", 12100, 34, "informational"),
    row("smântână", 5400, 28, "informational"),
    row("supermarket non stop", 2900, 62, "transactional"),
    row("catering cluj", 390, null, "commercial", 1.4),
    row("catering nuntă cluj", 110, null, "commercial", 1.1),
    row("platouri festive", 880, null, "commercial", 0.6),
    row("meniu botez", 720, null, "commercial", 0.4),
    row("catering firme cluj", 70, null, "commercial", 1.8),
    row("catering bucurești", 1300, null, "commercial", 1.6),
    row("rețete aperitive", 6600, null, "informational"),
    row("ce se mănâncă la botez", 480, null, "informational"),
    ...Array.from({ length: 60 }, (_, i) => row(`rețetă tradițională ${i + 1}`, 900 - i * 10, null, "informational")),
  ],
};

/** A web agency in Italy whose profile RepGet stored in English: its words match none of the keywords. */
export const WEB_AGENCY = {
  scope: scope({
    brandName: "Brightframe Studio",
    industry: "Web agency",
    description: "We build websites and online shops for small companies in Verona.",
    services: ["Website development", "E-commerce", "Search engine optimisation"],
    market: { country: "Italy", area: "Verona", language: "Italian", servesWidely: false },
  }),
  rows: [
    row("html", 49500, 18, "informational"),
    row("cos'è un dominio", 3600, null, "informational"),
    row("realizzazione siti web verona", 320, null, "commercial", 4.2),
    row("creazione sito e-commerce", 1600, null, "commercial", 5.5),
    row("web agency milano", 2400, null, "commercial", 6.1),
    row("quanto costa un sito web", 1900, null, "commercial", 3.1),
    row("font gratis", 8100, null, "transactional", 0.2),
    ...Array.from({ length: 40 }, (_, i) => row(`tutorial css parte ${i + 1}`, 700 - i * 10, null, "informational")),
  ],
};

/** An English-language tea shop in Germany. */
export const TEA_SHOP = {
  scope: scope({
    brandName: "Leaf & Example",
    industry: "Tea shop",
    description: "An English tea shop in Berlin, with loose leaf tea, tastings and gift boxes.",
    services: ["Loose leaf tea", "Tea tastings", "Tea gift boxes"],
    market: { country: "Germany", area: "Berlin", language: "English", servesWidely: false },
  }),
  rows: [
    row("caffeine", 22200, 12, "informational"),
    row("tea tasting berlin", 90, null, "commercial", 1.2),
    row("tea shop berlin", 480, null, "commercial", 1.1),
    row("loose leaf tea", 5400, null, "commercial", 0.9),
    row("tea shop munich", 390, null, "commercial", 1.0),
    row("tea gift box", 1900, null, "transactional", 1.3),
    row("history of porcelain", 2900, null, "informational"),
    ...Array.from({ length: 30 }, (_, i) => row(`herb meaning ${i + 1}`, 600 - i * 10, null, "informational")),
  ],
};

/** An English site in a market the provider measures well: every difficulty known. */
export const MEASURED = {
  scope: scope({
    brandName: "Example Dental",
    industry: "Dental clinic",
    description: "A dental clinic in Dublin.",
    services: ["Teeth whitening", "Dental implants", "Invisalign"],
    market: { country: "Ireland", area: "Dublin", language: "English", servesWidely: false },
  }),
  rows: [
    row("teeth whitening dublin", 1300, 14, "commercial", 3.5),
    row("dental implants dublin cost", 480, 11, "commercial", 6.2),
    row("invisalign dublin", 880, 19, "commercial", 5.1),
    row("what is a molar", 4400, 22, "informational"),
    row("dental implants", 12100, 71, "commercial", 7.4),
    row("emergency dentist dublin", 720, 9, "transactional", 4.4),
    row("teeth", 33100, 83, "informational"),
    row("wisdom tooth pain", 5400, 38, "informational"),
  ],
};
