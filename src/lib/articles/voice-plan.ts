import { normalizeLanguage } from "@/lib/websites/languages";
import type { VoicePlan } from "./guard-types";

/**
 * One grammatical person for the whole article, decided once in code
 * (lib/articles/article-guard.ts): the writer, both corrections and the
 * banner all read the same plan. Before, the first-person setting asked for
 * "I recommend" while the "Our perspective" section said "we", in one text.
 *
 * Pure: no database, no model.
 */

type Persons = { i: number; we: number };

/**
 * Words and forms that can only be a first person, per article language
 * (lib/websites/languages.ts). Conservative: a form that is also another
 * person or an everyday word is left out or needs its own pattern, because a
 * wrong count holds a good article. Examples left out: Romanian "noi" (also
 * "new"), Italian "consiglio" (also "advice") and "sono" (also "they are"),
 * Spanish "gramos", Polish "mamy" (also "mums").
 */
type Markers = { i: string; we: string; iPatterns?: RegExp[]; wePatterns?: RegExp[] };

const MARKERS: Record<string, Markers> = {
  English: {
    i: "my myself",
    we: "we our ours ourselves us",
    // "I recommend", "I'm"; not "Type I diabetes" or "World War I was".
    iPatterns: [/(?<![\p{L}\p{N}])(?<!(?:War|Type|Part|Phase|Class|Stage|Level|Chapter|Grade|Category|Volume|Section|Act)\s)I(?:['’](?:m|ve|d|ll)(?!\p{L})|\s+(?=\p{Ll}))/gu],
  },
  Spanish: {
    i: "yo mis me conmigo recomiendo aconsejo prefiero ofrezco sugiero opino",
    we: "nosotros nosotras nos nuestro nuestra nuestros nuestras somos estamos tenemos ofrecemos recomendamos aconsejamos sugerimos podemos hacemos trabajamos preparamos entregamos creemos contamos ayudamos elaboramos",
    // "mi empresa", not the "mi" of "para mi" typed without its accent.
    iPatterns: [/(?<!\p{L})(?<!(?:de|a|para|por)\s)mi\s+(?=\p{L})/giu],
  },
  French: {
    i: "je mon mes",
    we: "nous notre nos nôtre nôtres",
    // Not "le jour J".
    iPatterns: [/(?<![\p{L}\p{N}])[jJ]['’](?=\p{L})/gu],
  },
  Italian: {
    i: "io mio mia miei mie mi ho preferisco suggerisco raccomando",
    we: "noi nostro nostra nostri nostre",
    wePatterns: [/(?<!\p{L})(?!(?:ri|s|in|e|re|pro|ac)?chiamo(?!\p{L})|priamo(?!\p{L}))\p{L}+iamo(?!\p{L})/giu],
  },
  German: {
    i: "ich mich mir mein meine meiner meinem meinen meines",
    we: "wir uns unser unsere unserer unserem unseren unseres unsre",
  },
  Portuguese: {
    i: "eu meu meus minha minhas comigo recomendo sugiro prefiro aconselho ofereço",
    we: "nosso nossa nossos nossas conosco connosco somos estamos temos oferecemos recomendamos sugerimos aconselhamos podemos fazemos trabalhamos preparamos entregamos acreditamos ajudamos",
    // "nós" the pronoun, not "dois nós" (two knots).
    wePatterns: [/(?<!\p{L})nós\s+(?=\p{L}+mos(?!\p{L}))/giu],
  },
  Dutch: {
    i: "ik mijn mijzelf",
    we: "wij we onze",
    // "ons" the pronoun, not "twee ons" (200 grams).
    wePatterns: [/(?<!\p{L})(?<!(?:\p{N}|een|één|twee|drie|vier|vijf|zes|half|halve|anderhalf|paar|per)\s)ons(?!\p{L})/giu],
  },
  Polish: {
    i: "ja mnie mną mój moja moje mojego mojej mojemu moim moich polecam zalecam radzę uważam wolę myślę sądzę jestem proponuję oferuję",
    we: "my nas nam nami nasz nasza nasze naszego naszej naszemu naszym naszych naszymi naszą jesteśmy możemy polecamy zalecamy doradzamy",
    wePatterns: [/(?<!\p{L})\p{L}{2,}ujemy(?!\p{L})/giu],
  },
  Romanian: {
    i: "eu meu mea îmi recomand sugerez ofer prefer lucrez livrez",
    we: "nostru noastră noastra noștri noştri nostri noastre ne suntem avem putem oferim facem folosim recomandam livram pregatim credem",
    wePatterns: [
      // "recomandăm", "livrăm", "pregătim": the ending belongs to "we" alone.
      /(?<!\p{L})\p{L}{3,}ăm(?!\p{L})/giu,
      /(?<!\p{L})(?:pregătim|găsim|gătim)(?!\p{L})/giu,
      // "la noi", not "produse noi".
      /(?<!\p{L})(?:la|de|cu|pe|pentru|lângă|prin)\s+noi(?!\p{L})/giu,
    ],
  },
};

type Compiled = { i: ReadonlySet<string>; we: ReadonlySet<string>; iPatterns: RegExp[]; wePatterns: RegExp[] };
const COMPILED = new Map<string, Compiled>(
  Object.entries(MARKERS).map(([language, markers]) => [language, {
    i: new Set(markers.i.split(" ")), we: new Set(markers.we.split(" ")),
    iPatterns: markers.iPatterns ?? [], wePatterns: markers.wePatterns ?? [],
  }]),
);

/** "Romanian" for "Romanian", "ro" or "ro-RO"; null for a language without a list. */
function listFor(language: string | null): Compiled | null {
  const name = normalizeLanguage(language) ?? normalizeLanguage((language ?? "").split(/[-_]/)[0] ?? null);
  return name ? (COMPILED.get(name) ?? null) : null;
}

/** Someone else's words: quotations in any of the nine languages' marks, and quoted HTML. */
const QUOTED = /<(blockquote|q)\b[^>]*>[\s\S]*?<\/\1>|"[^"\n]{1,600}"|[“„”][^“”„"\n]{1,600}[“”"]|«[^«»\n]{1,600}»|»[^«»\n]{1,600}«|‚[^‚‘’\n]{1,600}[‘’]/giu;
/** "Near me" as people type it into a search: the reader's, not the writer's. */
const NEAR_ME = /in meiner nähe|cerca de m[ií](?!\p{L})|vicino a me(?!\p{L})/giu;
/** A question is usually the reader's ("How do I choose...?"), so it says nothing about who writes. */
const QUESTION = /[^.!?…\n]*\?/gu;

/**
 * How often the text speaks as "I" and as "we". Only forms that are certain
 * in this language count; quoted text and questions do not. An unknown
 * language counts nothing.
 */
export function personsIn(text: string, language: string | null): Persons {
  const list = listFor(language);
  if (!list || !text) return { i: 0, we: 0 };
  const own = text
    .normalize("NFC")
    .replace(QUOTED, " ")
    // A block's end ends its sentence; any other tag is only a space.
    .replace(/<\/(?:p|li|h[1-6]|td|th|div)\s*>|<br\s*\/?>/giu, "\n")
    .replace(/<\/?[a-z][^<>]*>/giu, " ")
    .replace(QUESTION, " ")
    .replace(NEAR_ME, " ");
  const count: Persons = { i: 0, we: 0 };
  for (const match of own.matchAll(/\p{L}+/gu)) {
    const word = match[0];
    // "US", "EU", "MI": an abbreviation, not a pronoun.
    if (word.length > 1 && word.length <= 3 && word === word.toUpperCase()) continue;
    // "Google My Business": a product's name.
    if (word === "My" && /\p{Lu}\p{Ll}+\s$/u.test(own.slice(0, match.index))) continue;
    const lower = word.toLowerCase();
    if (list.i.has(lower)) count.i += 1;
    else if (list.we.has(lower)) count.we += 1;
  }
  for (const pattern of list.iPatterns) count.i += [...own.matchAll(pattern)].length;
  for (const pattern of list.wePatterns) count.we += [...own.matchAll(pattern)].filter((match) => !list.we.has(match[0].trim().toLowerCase())).length;
  return count;
}

/** A name that says more than one person: a legal form, or a word for a team. */
const COMPANY_NAME =
  /(?<![\p{L}\p{N}])(?:s\.?\s?r\.?\s?l|s\.?\s?p\.?\s?a|gmbh|ag|ug|kg|ltd|limited|llc|llp|inc|plc|corp|s\.?a\.?s|s\.?l\.?u?|b\.?v|n\.?v|lda|ltda|sp\.?\s?z\.?\s?o\.?\s?o|company|group|team|agency|partners|associates|brothers|sons|gruppo|agenzia|fratelli|grupo|agencia|equipo|hermanos|groupe|agence|équipe|frères|gruppe|agentur|gebrüder|agência|equipa|equipe|irmãos|groep|bureau|grupa|agencja|zespół|grup|agenție|agentie|echipa|frații)(?![\p{L}\p{N}])/iu;

/** Which person a text clearly speaks in, or null when it is unclear or mixed. */
function clearPerson(texts: string[], language: string | null): "i" | "we" | null {
  const total = texts.reduce<Persons>((sum, text) => {
    const found = personsIn(text, language);
    return { i: sum.i + found.i, we: sum.we + found.we };
  }, { i: 0, we: 0 });
  if (total.we >= 2 && total.we >= total.i) return "we";
  if (total.i >= 2 && total.we === 0) return "i";
  return null;
}

/**
 * The article's one person.
 *  - The owner's setting first. Off: no first person. On: first person, "we"
 *    unless the business's own texts speak as one person and nothing in its
 *    name says company or team.
 *  - No setting (null): what the site's own posts clearly use, else neutral.
 */
export function voicePlanFor(input: {
  authorPerspective: boolean | null;
  examples: { text: string }[];
  language: string | null;
  /** The business's name: "Example SRL" never speaks as "I". */
  brandName?: string | null;
  /** How the business describes itself: "I am a wedding photographer...". */
  about?: (string | null)[];
}): VoicePlan {
  if (input.authorPerspective === false) return { person: "neutral", basis: "setting" };
  const own = [...input.examples.map((example) => example.text), ...(input.about ?? []).filter((text): text is string => Boolean(text))];
  const person = clearPerson(own, input.language);
  const company = Boolean(input.brandName && COMPANY_NAME.test(input.brandName));
  if (input.authorPerspective === true) return { person: person === "i" && !company ? "i" : "we", basis: "setting" };
  if (person) return { person: person === "i" && company ? "we" : person, basis: "site_examples" };
  return { person: "neutral", basis: "default" };
}

const EVERYWHERE = "in the introduction, every heading, the body, tables, the FAQ answers, any section about the business's view, and every call to action";

/** The one instruction about person for every prompt that writes or edits the article or its banner. */
export function voiceRule(voice: VoicePlan): string {
  const questions = "Only a question asked in the reader's voice may use the reader's own \"I\".";
  switch (voice.person) {
    case "i":
      return `Voice: the whole text speaks as one person, the one behind this business, in the first person singular ("I", "my"), ${EVERYWHERE}. Never "we" or "our" for the business. Use it for recommendations and for what the brief says about the business, never for invented experiences, clients or results. ${questions}`;
    case "we":
      return `Voice: the whole text speaks as the business, in the first person plural ("we", "our"), ${EVERYWHERE}. Never "I" or "my". Use it for recommendations and for what the brief says about the business, never for invented experiences, clients or results. ${questions}`;
    default:
      return `Voice: no first person, neither singular nor plural ("I", "my", "we", "our"), ${EVERYWHERE}. Where the text speaks about this business, use its name or a neutral wording, never "our". Give advice directly to the reader. ${questions}`;
  }
}
