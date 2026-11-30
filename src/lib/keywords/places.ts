/**
 * Places named in a keyword, for the free first pass of the topic check
 * (quality v2, REPORT.md Step 2.1): a topic naming a city or a country
 * outside the business's market is not planned. The live test of 2026-11-29
 * planned "renting a photo studio in New York" for a studio in Italy, and
 * kept keywords about US cities on the same site.
 *
 * Deliberately small and conservative. Only places a search names clearly:
 *  - no names that are also common words in one of the five languages
 *    ("Nice", "Como" = how, "Prato" = meadow, "Porto" = port, "Mosca" = fly,
 *    "Monaco" = monk, "Lima" = file, "Turkey", "China", "Jordan");
 *  - a name several countries share lists them all ("Venice": Italy and the
 *    US), and the keyword is outside the market only when none of them is
 *    the market;
 *  - a neighbouring country is never decided here ("fotografo lugano" may be
 *    a Como studio's real customer): the model's check sees those.
 * Everything else - other cities in the same country, games, celebrities -
 * is for the model (lib/keywords/topic-fit.ts).
 *
 * Import-free (types only): scripts/quality-clean-keywords.mjs imports it
 * directly.
 */

/** Countries: ISO code, then names in English, Spanish, French, Italian, German and the local language. */
const COUNTRIES: [string, string[]][] = [
  ["US", ["usa", "united states", "united states of america", "stati uniti", "estados unidos", "etats unis", "vereinigte staaten", "amerika"]],
  ["GB", ["uk", "united kingdom", "great britain", "britain", "england", "scotland", "wales", "regno unito", "inghilterra", "scozia", "reino unido", "inglaterra", "escocia", "royaume uni", "angleterre", "ecosse", "grossbritannien", "schottland", "vereinigtes konigreich"]],
  ["IE", ["ireland", "irlanda", "irlande", "irland"]],
  ["IT", ["italy", "italia", "italie", "italien"]],
  ["ES", ["spain", "espana", "spagna", "espagne", "spanien"]],
  ["FR", ["france", "francia", "frankreich"]],
  ["DE", ["germany", "germania", "alemania", "allemagne", "deutschland"]],
  ["PT", ["portugal", "portogallo"]],
  ["NL", ["netherlands", "holland", "olanda", "paesi bassi", "paises bajos", "holanda", "pays bas", "niederlande"]],
  ["BE", ["belgium", "belgio", "belgica", "belgique", "belgien"]],
  ["CH", ["switzerland", "svizzera", "suiza", "suisse", "schweiz"]],
  ["AT", ["austria", "autriche", "osterreich", "oesterreich"]],
  ["GR", ["greece", "grecia", "grece", "griechenland"]],
  ["RO", ["romania", "rumania", "roumanie", "rumanien"]],
  ["MD", ["moldova", "moldavia", "moldavie", "republica moldova"]],
  ["PL", ["poland", "polonia", "pologne", "polen"]],
  ["HR", ["croatia", "croazia", "croacia", "croatie", "kroatien"]],
  ["UA", ["ukraine", "ucraina", "ucrania"]],
  ["TR", ["turkiye", "turchia", "turquia", "turquie", "turkei"]],
  ["CA", ["canada", "kanada"]],
  ["MX", ["mexico", "messico", "mexique", "mexiko"]],
  ["BR", ["brazil", "brasil", "brasile", "bresil", "brasilien"]],
  ["AR", ["argentina", "argentine", "argentinien"]],
  ["CO", ["colombia", "colombie", "kolumbien"]],
  ["AU", ["australia", "australie", "australien"]],
  ["IN", ["india", "inde", "indien"]],
  ["JP", ["japan", "giappone", "japon"]],
  ["AE", ["uae", "united arab emirates", "emirati arabi", "emiratos arabes", "emirats arabes unis"]],
  ["MA", ["morocco", "marocco", "marruecos", "maroc", "marokko"]],
  ["EG", ["egypt", "egitto", "egipto", "egypte", "agypten"]],
  ["ZA", ["south africa", "sudafrica", "afrique du sud", "sudafrika"]],
  ["TH", ["thailand", "thailandia", "tailandia", "thailande"]],
];

/** Cities and US states, with every country that has one by that name. */
const CITIES: [string[], string[]][] = [
  // United States: the cities and states the live test found, and the largest others.
  [["new york", "new york city", "nyc", "nueva york", "brooklyn"], ["US"]],
  [["los angeles", "beverly hills", "santa monica", "long beach"], ["US"]],
  [["chicago", "houston", "philadelphia", "san antonio", "san diego", "dallas", "austin", "jacksonville", "fort worth", "indianapolis", "seattle", "denver", "washington dc", "nashville", "detroit", "oklahoma city", "las vegas", "louisville", "baltimore", "milwaukee", "albuquerque", "tucson", "fresno", "sacramento", "atlanta", "miami", "orlando", "tampa", "new orleans", "minneapolis", "cleveland", "pittsburgh", "st louis", "saint louis", "cincinnati", "honolulu", "salt lake city", "san francisco", "oakland", "raleigh", "kansas city", "omaha", "charlotte nc", "portland oregon"], ["US"]],
  [["california", "texas", "florida", "new jersey", "ohio", "michigan", "illinois", "pennsylvania", "arizona", "nevada", "colorado", "oregon", "utah", "massachusetts", "north carolina", "south carolina", "tennessee", "kentucky", "alabama", "louisiana", "minnesota", "wisconsin", "missouri", "maryland", "connecticut", "hawaii", "alaska", "new mexico", "west virginia", "washington state"], ["US"]],
  [["georgia"], ["US", "GE"]],
  [["san jose"], ["US", "CR"]],
  [["richmond"], ["US", "GB"]],
  [["birmingham", "manchester"], ["GB", "US"]],
  [["dublin"], ["IE", "US"]],
  // United Kingdom and Ireland.
  [["london", "londra", "londres", "liverpool", "leeds", "glasgow", "edinburgh", "edimburgo", "bristol", "sheffield", "newcastle", "cardiff", "belfast"], ["GB"]],
  [["galway", "limerick ireland"], ["IE"]],
  // Italy. "Florence", "Venice", "Naples" and "Rome" have namesakes in the US.
  [["milano", "milan", "torino", "turin", "genova", "palermo", "bari", "catania", "verona", "padova", "padua", "trieste", "brescia", "bergamo", "pisa", "siena", "rimini", "perugia", "cagliari", "monza", "sorrento", "amalfi", "taormina", "firenze", "venezia", "napoli", "toscana", "tuscany", "sicilia", "sicily", "sardegna", "sardinia", "lombardia", "lombardy", "puglia", "apulia", "lago di como", "lake como", "costiera amalfitana", "amalfi coast"], ["IT"]],
  [["rome", "florence", "venice", "naples"], ["IT", "US"]],
  // Spain.
  [["madrid", "barcelona", "barcellona", "barcelone", "sevilla", "seville", "siviglia", "malaga", "bilbao", "zaragoza", "saragozza", "ibiza", "mallorca", "majorca", "maiorca", "tenerife", "gran canaria", "marbella", "granada", "alicante", "andalucia", "andalusia", "cataluna", "catalonia"], ["ES"]],
  [["valencia"], ["ES", "VE"]],
  // France (not "Nice"; not "Bordeaux" or "Provence", which are a wine and herbs as often as places).
  [["paris", "parigi", "lyon", "lione", "marseille", "marsiglia", "marsella", "toulouse", "lille", "nantes", "strasbourg", "strasburgo", "estrasburgo", "montpellier", "cannes", "normandie", "normandy", "normandia", "bretagne", "cote d'azur", "costa azzurra"], ["FR"]],
  [["vienne"], ["AT", "FR"]],
  // Germany.
  [["berlin", "berlino", "munchen", "muenchen", "munich", "monaco di baviera", "hamburg", "amburgo", "hamburgo", "hambourg", "koln", "koeln", "frankfurt", "francoforte", "francfort", "frankfurt am main", "stuttgart", "stoccarda", "dusseldorf", "duesseldorf", "leipzig", "lipsia", "dresden", "dresda", "nurnberg", "nuremberg", "norimberga", "bayern", "bavaria", "baviera", "baviere"], ["DE"]],
  // The rest of Europe.
  [["lisbon", "lisboa", "lisbona", "lisbonne", "oporto", "algarve"], ["PT"]],
  [["amsterdam", "rotterdam", "the hague", "den haag", "utrecht"], ["NL"]],
  [["bruxelles", "bruselas", "brussel", "bruxelas", "antwerp", "anversa", "amberes", "anvers", "antwerpen", "bruges", "brugge"], ["BE"]],
  [["zurich", "zurigo", "geneva", "geneve", "ginevra", "ginebra", "genf", "basel", "basilea", "lugano", "lausanne", "losanna", "berne", "berna"], ["CH"]],
  [["vienna", "wien", "viena", "salzburg", "salisburgo", "salzburgo", "innsbruck"], ["AT"]],
  [["athens", "atene", "atenas", "athenes", "athen", "santorini", "mykonos", "kreta"], ["GR"]],
  [["bucharest", "bucuresti", "bucarest", "bukarest", "cluj", "cluj napoca", "timisoara", "iasi", "brasov"], ["RO"]],
  [["chisinau", "kishinev"], ["MD"]],
  [["warsaw", "warszawa", "varsavia", "varsovia", "varsovie", "warschau", "krakow", "cracovia", "cracovie", "krakau"], ["PL"]],
  [["prague", "praha", "praga", "prag"], ["CZ"]],
  [["budapest"], ["HU"]],
  [["dubrovnik", "split croatia", "zagreb", "zagabria"], ["HR"]],
  [["kyiv", "kiev", "kiew", "odesa", "odessa", "lviv", "kharkiv"], ["UA"]],
  [["istanbul", "estambul", "cappadocia", "antalya"], ["TR"]],
  [["moscow", "moscu", "moscou", "moskau", "saint petersburg", "san pietroburgo"], ["RU"]],
  [["copenhagen", "copenaghen", "copenhague", "kopenhagen"], ["DK"]],
  [["stockholm", "stoccolma", "estocolmo"], ["SE"]],
  [["oslo"], ["NO"]],
  [["helsinki"], ["FI"]],
  // Elsewhere.
  [["toronto", "montreal", "vancouver", "ottawa", "calgary", "quebec"], ["CA"]],
  [["mexico city", "ciudad de mexico", "citta del messico", "guadalajara", "monterrey", "cancun", "tulum", "playa del carmen"], ["MX"]],
  [["buenos aires", "cordoba argentina"], ["AR"]],
  [["sao paulo", "san paolo", "rio de janeiro"], ["BR"]],
  [["bogota", "medellin", "cartagena colombia", "cali colombia"], ["CO"]],
  [["sydney", "melbourne", "brisbane", "perth australia", "gold coast"], ["AU"]],
  [["mumbai", "new delhi", "delhi", "bangalore", "bengaluru", "goa"], ["IN"]],
  [["tokyo", "tokio", "osaka", "kyoto"], ["JP"]],
  [["beijing", "pechino", "shanghai", "hong kong"], ["CN"]],
  [["singapore", "singapur", "singapour"], ["SG"]],
  [["bangkok", "phuket"], ["TH"]],
  [["bali"], ["ID"]],
  [["dubai", "abu dhabi"], ["AE"]],
  [["marrakech", "marrakesh", "marrakesch", "casablanca"], ["MA"]],
  [["cairo", "il cairo", "el cairo", "le caire", "kairo", "sharm el sheikh"], ["EG"]],
  [["cape town", "citta del capo", "ciudad del cabo", "johannesburg"], ["ZA"]],
];

/** Countries whose places are never decided here for a business in the key: close enough that customers cross. */
const NEIGHBOURS: Record<string, string[]> = {
  IT: ["CH", "FR", "AT", "SI", "SM", "VA", "MT", "HR"],
  ES: ["PT", "FR", "AD", "GI"],
  FR: ["BE", "CH", "DE", "IT", "ES", "LU", "MC", "AD"],
  DE: ["AT", "CH", "NL", "BE", "LU", "FR", "DK", "PL", "CZ"],
  GB: ["IE"],
  IE: ["GB"],
  US: ["CA", "MX"],
  CA: ["US"],
  MX: ["US"],
  PT: ["ES"],
  AT: ["DE", "CH", "IT", "CZ", "SK", "HU", "SI"],
  CH: ["DE", "FR", "IT", "AT", "LI"],
  NL: ["BE", "DE"],
  BE: ["NL", "FR", "DE", "LU"],
  RO: ["MD", "HU", "BG", "UA", "RS"],
  MD: ["RO", "UA"],
};

/** Lowercase, accents and punctuation off, single spaces: how names and keywords are compared. */
export function foldPlace(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’ʼ`´]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Entry = { name: string; countries: string[] };

/** Every name, longest first: "new mexico" is found before "mexico", "new york city" before "new york". */
const ENTRIES: Entry[] = [
  ...COUNTRIES.flatMap(([code, names]) => names.map((name) => ({ name: foldPlace(name), countries: [code] }))),
  ...CITIES.flatMap(([names, codes]) => names.map((name) => ({ name: foldPlace(name), countries: codes }))),
].sort((a, b) => b.name.length - a.name.length);

const BY_COUNTRY_NAME = new Map<string, string>(
  COUNTRIES.flatMap(([code, names]) => names.map((name) => [foldPlace(name), code] as [string, string])),
);

/**
 * The ISO code of a country as a profile stores it: "Italy", "Italia", "IT",
 * "United States", "USA". Null when it is not one this list knows.
 */
export function countryCode(country: string | null | undefined): string | null {
  const folded = foldPlace(country ?? "");
  if (!folded) return null;
  if (/^[a-z]{2}$/.test(folded)) return folded === "uk" ? "GB" : folded.toUpperCase();
  return BY_COUNTRY_NAME.get(folded) ?? null;
}

/** The places a keyword names, each with the countries that have a place by that name. */
export function placesIn(term: string): Entry[] {
  let text = ` ${foldPlace(term)} `;
  const found: Entry[] = [];
  for (const entry of ENTRIES) {
    const needle = ` ${entry.name} `;
    if (!text.includes(needle)) continue;
    found.push(entry);
    // Taken: "new mexico" is not "mexico" as well.
    text = text.split(needle).join("  ");
  }
  return found;
}

/** Where a business sells, as far as this check needs it (lib/quality/facts.ts BusinessMarket). */
export type MarketForPlaces = { country: string | null; servesWidely?: boolean };

/**
 * Words that turn a place into a style or a dish: "new york cheesecake",
 * "pizza chicago style", "cucina giapponese stile tokyo". Such a keyword is
 * left to the model.
 */
const STYLE_WORDS = new Set([
  "style", "styled", "stile", "estilo", "styl", "recipe", "recipes", "ricetta", "ricette", "receta", "recetas", "recette", "recettes", "rezept", "rezepte",
  "cheesecake", "pizza", "bagel", "bagels", "strip", "cocktail", "salami", "sauce", "salsa",
]);

/**
 * The place that puts a keyword outside the market, or null.
 *
 * Null - nothing decided here - when the market's country is unknown, when
 * the business serves customers far beyond its area, when the place names a
 * style or a dish, or when every place named is in the market, a neighbouring
 * country, or shares its name with a place in the market.
 */
export function placeOutsideMarket(term: string, market: MarketForPlaces | null): { place: string; countries: string[] } | null {
  if (!market || market.servesWidely) return null;
  const home = countryCode(market.country);
  if (!home) return null;
  if (foldPlace(term).split(" ").some((word) => STYLE_WORDS.has(word))) return null;
  const near = new Set([home, ...(NEIGHBOURS[home] ?? [])]);
  for (const entry of placesIn(term)) {
    if (entry.countries.some((code) => near.has(code))) continue;
    return { place: entry.name, countries: entry.countries };
  }
  return null;
}
