import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * The footer banner's contact strip (banner-html.ts), in the nine languages
 * articles are written in. No "we" or "I", and no "tu" where an article may
 * say "Lei", so it fits one in any voice; no opening hours or promise: only
 * the number is the business's.
 */
export type BannerStripWords = { question: string; call: (name: string) => string };

const WORDS: Record<string, BannerStripWords> = {
  English: { question: "Do you have a question?", call: (name) => `Call ${name}` },
  Spanish: { question: "¿Alguna pregunta?", call: (name) => `Teléfono de ${name}` },
  French: { question: "Vous avez une question ?", call: (name) => `Appelez ${name}` },
  Italian: { question: "Domande?", call: (name) => `Telefono di ${name}` },
  German: { question: "Haben Sie eine Frage?", call: (name) => `${name} anrufen` },
  Portuguese: { question: "Tem alguma dúvida?", call: (name) => `Ligue para ${name}` },
  Dutch: { question: "Heeft u een vraag?", call: (name) => `Bel ${name}` },
  Polish: { question: "Pytania?", call: (name) => `Telefon: ${name}` },
  Romanian: { question: "Aveți o întrebare?", call: (name) => `Sunați la ${name}` },
};

/** The words in the article's language ("Romanian", "ro", "ro-RO"); English for any other. */
export function bannerStripWords(language: string | null | undefined): BannerStripWords {
  const name = normalizeLanguage(language ?? null) ?? normalizeLanguage((language ?? "").split(/[-_]/)[0] ?? null);
  return WORDS[name ?? "English"] ?? WORDS.English!;
}
