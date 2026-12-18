import type { Locale } from "@/lib/i18n/config";

/**
 * What the article page says while a scheduled article waits for its batch
 * ("Half-price daily articles", lib/articles/batch-rules.ts). Formal address.
 */
export type Dec19BatchCopy = {
  /** In place of the writing step. */
  title: string;
  body: string;
};

export const DEC19_BATCH: Record<Locale, Dec19BatchCopy> = {
  en: { title: "Scheduled article", body: "It can take a few hours to finish." },
  es: { title: "Artículo programado", body: "Puede tardar unas horas en terminarse." },
  fr: { title: "Article programmé", body: "Sa rédaction peut prendre quelques heures." },
  it: { title: "Articolo programmato", body: "Possono servire alcune ore per completarlo." },
  de: { title: "Geplanter Artikel", body: "Die Fertigstellung kann einige Stunden dauern." },
  ro: { title: "Articol programat", body: "Finalizarea poate dura câteva ore." },
};
