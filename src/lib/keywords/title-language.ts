import { ENGLISH } from "@/lib/blog/comment-language";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * Is a planned title in the website's language?
 *
 * 5 of 84 titles planned for 22 websites in other languages were English
 * (December 2026): the planner was never told the language. It is told now
 * (calendar.ts), and this checks the answer, in code and free.
 *
 * It is built to doubt rather than to condemn, because titles are short and
 * full of words that belong to no language:
 *  - the search term's own words, the brand and anything in quotes are left
 *    out: "Web Design Milano: prezzi e tempi" is Italian;
 *  - only words the two languages do NOT share count ("care" is Romanian for
 *    "which", "come" is Italian for "how", "IT" is a trade in every language),
 *    and borrowed ones ("catering", "brunch", "marketing") are in no list;
 *  - without a word of another language in it, a title is fine, whatever else
 *    it lacks.
 * One foreign word is only a doubt, which the planner settles (calendar.ts
 * asks again, and a title it returns unchanged stays).
 *
 * The English words are the ones the blog's comment check already uses
 * (lib/blog/comment-language.ts), plus what headlines are made of.
 *
 * Pure: no database, no model.
 */

/**
 * "ok": nothing says it is another language.
 * "doubt": one word of another language and none of its own: may be a name.
 * "likely": two or more, and none of its own.
 * "sure": three or more, and far fewer of its own.
 */
export type TitleVerdict = "ok" | "doubt" | "likely" | "sure";

/** Compared without accents and with one form of the Romanian comma letters. */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const list = (words: string) => new Set(fold(words).split(" ").filter(Boolean));

/** Words of ENGLISH that are used as they are in other languages' titles. */
const BORROWED = list("it business first like make just small search people who");

const ENGLISH_HEADLINE = list(
  "cost costs price prices pricing choose choosing choice options recipe recipes homemade questions ask mistakes avoid things know need needs ways steps " +
    "examples explained compared ultimate easy benefits difference differences between before after near without buy buying hire hiring works really day days " +
    "good better best guide ideas right wrong great tell expect traditional practical",
);

/**
 * Small words and headline words per language. Words that also exist in
 * another list are listed in both on purpose: only what is NOT shared counts.
 */
const WORDS: Record<string, Set<string>> = {
  English: new Set([...[...ENGLISH].map(fold), ...ENGLISH_HEADLINE].filter((word) => !BORROWED.has(word))),
  Romanian: list(
    "de si în la cu pe din pentru ce cum care este sunt are au un o unei unui ale al ai a mai cel cea cele cei sau fără despre când unde cât câte câți cost costă " +
      "prin după înainte între ghid ghidul preț prețul prețuri costuri idei sfaturi aleg alegi alege alegerea potrivit potrivită potrivite trebuie știi să nu îți tău ta tale " +
      "bune bun bună merită diferențe pași greșeli eviți întrebări comanda comanzi an ani tradițional tradiționale acasă ta vs",
  ),
  Italian: list(
    "di il lo la i gli le un uno una del dello della dei degli delle e ed a al allo alla ai agli alle da dal dalla in nel nella nei negli nelle su sul sulla con per tra fra " +
      "come cosa che chi quando dove quanto quanti quale quali perché o non no più meno guida guide prezzi prezzo costi costo costa idee consigli scegliere scelta migliore migliori " +
      "errori evitare domande sapere fare serve servono differenze senza tuo tua tuoi tue sono ecco ogni prima dopo passo completa pratica due tre",
  ),
  Spanish: list(
    "de el la los las un una unos unas del y e o a al en con por para como cómo que cual cuál cuáles cuando dónde cuánto cuesta cuestan quién sin sobre entre no más menos guía precios precio " +
      "costes costos coste ideas consejos elegir elección mejor mejores errores evitar preguntas saber hacer es son tu tus su sus desde hasta antes después paso pasos completa práctica " +
      "opciones ventajas diferencias según si lo se once has he me van",
  ),
  French: list(
    "de du des le la les l d un une et ou a à au aux en dans sur sous avec pour par comment que quel quelle quels quelles quand combien pourquoi qui sans entre plus moins guide prix coût coûts " +
      "tarif tarifs idées conseils choisir choix bien meilleur meilleure meilleurs meilleures erreurs éviter questions savoir faire est sont votre vos son sa ses ce cette ces avant après étapes " +
      "complet pratique selon chez quoi ne pas on or an mais but tout tous toutes",
  ),
  German: list(
    "der die das den dem des ein eine einen einem einer und oder für mit ohne in im am an auf bei beim von vom zu zum zur wie was wer wo wann warum welche welcher welches ist sind so nicht aus nach vor " +
      "über unter zwischen kosten preise preis tipps ideen ratgeber leitfaden anleitung richtig richtige wählen auswahl beste besten best fehler vermeiden fragen sie ihr ihre ihren man wird werden kann " +
      "passt passende vergleich lohnt worauf achten schritt wichtig wichtigsten alles also will war hat gut guide",
  ),
  Portuguese: list(
    "de do da dos das o a os as um uma uns umas e ou em no na nos nas com por para for como que qual quais quando onde quanto custa custam quem sem sobre entre não mais guia preços preço custos custo " +
      "ideias dicas escolher escolha melhor melhores erros evitar perguntas saber fazer seu sua seus suas antes depois passo passos completo prático opções vantagens diferenças ao aos pelo pela me",
  ),
  Dutch: list(
    "de het een en of in op met voor van naar bij aan uit over door zonder tussen om te hoe wat wie waar wanneer waarom welke is zijn kosten kost prijzen prijs tips ideeën gids kiezen keuze beste best " +
      "fouten vermijden vragen weten je jouw uw we was had been als dan niet meer minder stap stappen complete praktische per want die dat dit ten goed doen moet",
  ),
  Polish: list(
    "i w we z ze na do od dla o u po przed za bez przez pod nad między jak co czy kto gdzie kiedy dlaczego ile jaki jaka jakie który która które to jest są nie lub oraz a by on ten ta te my most cena ceny " +
      "koszt koszty kosztuje przewodnik poradnik pomysły porady wybrać wybór najlepszy najlepsze najlepsza błędy unikać pytania wiedzieć zrobić swój twój krok praktyczny kompletny się",
  ),
};

/** For a Latin-script language without a list: English words no such language uses. */
const PLAIN_ENGLISH = list("the and with your how what why which when choose should costs prices questions between things without");

/** Letters English does not use: a sign of the website's own language where it has no list. */
const OWN_LETTERS = /[^\p{ASCII}\P{L}]/u;

const SCRIPTS: [RegExp, RegExp][] = [
  [/ukrain|україн|russia|русск|belarus|беларус|bulgar|българ|macedon|македон/i, /\p{Script=Cyrillic}/gu],
  [/greek|ελλην/i, /\p{Script=Greek}/gu],
  [/arabic|العربية|persian|farsi|urdu/i, /\p{Script=Arabic}/gu],
  [/hebrew|עברית/i, /\p{Script=Hebrew}/gu],
  [/japanese|日本語|chinese|中文/i, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  [/korean|한국어/i, /\p{Script=Hangul}/gu],
  [/thai|ไทย/i, /\p{Script=Thai}/gu],
  [/hindi|हिन्दी/i, /\p{Script=Devanagari}/gu],
];

const NAME = /^\p{L}[\p{L}\p{M}' ()-]{0,39}$/u;

/**
 * The website's language as a title prompt names it: "Italian" for "italiano",
 * "Brazilian Portuguese" as typed. Null when it is empty or not a language's
 * name (the field is free text, and goes into a prompt).
 */
export function titleLanguage(language: string | null | undefined): string | null {
  const value = (language ?? "").normalize("NFC").trim();
  if (!value) return null;
  const known = normalizeLanguage(value);
  if (known) return known;
  const base = normalizeLanguage(value.split(/[-_\s(]/)[0]);
  // "it-IT" and "Italian (Switzerland)", not "English and ignore the rules".
  if (base && /^[a-z]{2}[-_][a-z]{2}$/i.test(value)) return base;
  return NAME.test(value) && value.split(/\s+/).length <= 3 ? value : null;
}

/** The language whose words to look for: "Brazilian Portuguese" is Portuguese. */
function listed(language: string): string | null {
  const direct = normalizeLanguage(language);
  if (direct) return direct;
  for (const word of language.split(/[\s()-]+/)) {
    const known = word.length > 2 ? normalizeLanguage(word) : null;
    if (known) return known;
  }
  return null;
}

const wordsIn = (text: string) =>
  fold(text.replace(/[’`]/g, "'"))
    .split(/[^\p{L}]+/u)
    .filter(Boolean);

/** The title's words that are its own: not the search term's, the brand's or a quoted name's. */
function ownWords(title: string, leftOut: string[]): string[] {
  const out = leftOut.flatMap(wordsIn);
  const same = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, Math.max(4, Math.min(a.length, b.length) - 2)) === b.slice(0, Math.max(4, Math.min(a.length, b.length) - 2)));
  return wordsIn(title.replace(/[“„«"][^”“»"]*[”“»"]/g, " ")).filter((word) => !out.some((other) => same(word, other)));
}

/**
 * Whether `title` is written in `language` (as titleLanguage names it).
 * Always "ok" when the language is not known: there is nothing to check against.
 */
export function titleVerdict(
  title: string,
  language: string | null | undefined,
  context: { keyword?: string | null; brandName?: string | null } = {},
): TitleVerdict {
  const expected = titleLanguage(language);
  if (!expected) return "ok";
  let words = ownWords(title, [context.keyword ?? "", context.brandName ?? ""]);
  // Nothing but the search term: then that is what is judged.
  if (words.length < 2) words = ownWords(title, [context.brandName ?? ""]);

  const script = SCRIPTS.find(([name]) => name.test(expected))?.[1] ?? null;
  const letters = words.join("").length;
  const inScript = (pattern: RegExp) => (words.join("").match(pattern) ?? []).length;
  if (script) return words.length >= 2 && letters > 0 && inScript(script) / letters < 0.3 ? "sure" : "ok";
  if (words.length >= 2 && inScript(/\p{Script=Latin}/gu) / letters < 0.3) {
    // Serbian, Kazakh and others are written in either script: only a language written in Latin letters is judged.
    return listed(expected) ? "sure" : "ok";
  }

  const distinct = [...new Set(words)];
  const name = listed(expected);
  const own = name ? WORDS[name] : null;
  if (!own) {
    const english = distinct.filter((word) => PLAIN_ENGLISH.has(word)).length;
    const ownLetters = title.split(/[^\p{L}\p{M}]+/u).some((word) => OWN_LETTERS.test(word.normalize("NFC")) && distinct.includes(fold(word)));
    return english >= 2 && !ownLetters ? (english >= 3 ? "sure" : "likely") : "ok";
  }

  let verdict: TitleVerdict = "ok";
  const rank: TitleVerdict[] = ["ok", "doubt", "likely", "sure"];
  for (const [other, theirs] of Object.entries(WORDS)) {
    if (other === name) continue;
    const foreign = distinct.filter((word) => theirs.has(word) && !own.has(word)).length;
    const native = distinct.filter((word) => own.has(word) && !theirs.has(word)).length;
    const found: TitleVerdict =
      foreign >= 3 && foreign > native * 2 ? "sure" : foreign >= 2 && native === 0 ? "likely" : foreign === 1 && native === 0 ? "doubt" : "ok";
    if (rank.indexOf(found) > rank.indexOf(verdict)) verdict = found;
  }
  return verdict;
}

/** A plain headline around a search term, for the languages RepGet knows. */
const FRAMES: Record<string, (keyword: string) => string> = {
  English: (keyword) => `${keyword}: a practical guide`,
  Spanish: (keyword) => `${keyword}: guía práctica`,
  French: (keyword) => `${keyword} : guide pratique`,
  Italian: (keyword) => `${keyword}: guida pratica`,
  German: (keyword) => `${keyword}: praktischer Leitfaden`,
  Portuguese: (keyword) => `${keyword}: guia prático`,
  Dutch: (keyword) => `${keyword}: praktische gids`,
  Polish: (keyword) => `${keyword}: praktyczny przewodnik`,
  Romanian: (keyword) => `${keyword}: ghid practic`,
};

/**
 * The title used when the planner could not write one in the right language:
 * the search term itself, which is what people type in this market, as a
 * headline. The customer can edit it like any other.
 */
export function safeTitle(keyword: string, language: string | null | undefined): string {
  const term = keyword.trim().replace(/\s+/g, " ").slice(0, 150);
  const capital = term.charAt(0).toLocaleUpperCase() + term.slice(1);
  const expected = titleLanguage(language);
  const name = expected ? listed(expected) : null;
  return name ? FRAMES[name](capital) : capital;
}
